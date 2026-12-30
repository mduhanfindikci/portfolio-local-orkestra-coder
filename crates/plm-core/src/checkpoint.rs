use crate::types::{BatchApplyItem, CheckpointRecord, FileDiffPreview, WorkspaceFileEntry};
use chrono::Utc;
use std::collections::{HashSet, VecDeque};
use std::env;
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
#[cfg(unix)]
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::{Component, Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use uuid::Uuid;

const MAX_DIFF_LINES: usize = 5_000;
const MAX_LCS_CELLS: usize = 400_000;

const IGNORED_DIRS: &[&str] = &[
    ".git",
    "node_modules",
    "target",
    "dist",
    ".next",
    "desktop-build",
    "build",
    ".DS_Store",
    "Library",
    "Temp",
    "Obj",
    "Logs",
    "UserSettings",
    "__pycache__",
    ".venv",
    "DerivedData",
];
const MAX_WALK_DIRS: usize = 2_000;

const MAX_CHECKPOINTS: usize = 30;
const MAX_READ_BYTES: usize = 512 * 1024;
const MAX_WRITE_BYTES: usize = 4 * 1024 * 1024;

static CHECKPOINT_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn lock_checkpoints() -> std::sync::MutexGuard<'static, ()> {
    CHECKPOINT_LOCK
        .get_or_init(|| Mutex::new(()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub fn app_data_dir() -> Result<PathBuf, String> {
    let home = env::var("HOME").map_err(|_| "HOME environment variable is not set".to_string())?;
    let base = PathBuf::from(&home)
        .join("Library")
        .join("Application Support");
    let current = base.join("PortfolioLocalOrkestraCoder");
    let legacy = base.join("PortfolioLocalManager");

    if !current.exists() && legacy.exists() {
        fs::create_dir_all(&current)
            .map_err(|e| format!("Failed to create app data directory: {e}"))?;
        let legacy_sessions = legacy.join("sessions.json");
        if legacy_sessions.exists() {
            let _ = fs::copy(&legacy_sessions, current.join("sessions.json"));
        }
    } else {
        fs::create_dir_all(&current)
            .map_err(|e| format!("Failed to create app data directory: {e}"))?;
    }
    Ok(current)
}

fn checkpoints_dir_in(data_dir: &Path) -> Result<PathBuf, String> {
    let dir = data_dir.join("checkpoints");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create checkpoints directory: {e}"))?;
    Ok(dir)
}

fn index_path_in(data_dir: &Path) -> Result<PathBuf, String> {
    Ok(checkpoints_dir_in(data_dir)?.join("index.json"))
}

/// Pure-Rust SHA-256 hex digest (FIPS 180-4) with zero extra crate dependency.
pub fn sha256_hex(data: &[u8]) -> String {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
        0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
        0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
        0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
        0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
        0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
        0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
        0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];

    let bit_len = (data.len() as u64) * 8;
    let mut msg = Vec::with_capacity(data.len() + 72);
    msg.extend_from_slice(data);
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in msg.as_chunks::<64>().0 {
        let mut w = [0u32; 64];
        for (i, word) in chunk.as_chunks::<4>().0.iter().enumerate() {
            w[i] = u32::from_be_bytes(*word);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }

        let vals = [a, b, c, d, e, f, g, hh];
        for i in 0..8 {
            h[i] = h[i].wrapping_add(vals[i]);
        }
    }

    let mut hex = String::with_capacity(64);
    for word in h {
        hex.push_str(&format!("{word:08x}"));
    }
    hex
}

/// Validates and canonicalizes a workspace root, blocking OS system dirs and sensitive dot-folders.
pub fn validate_workspace_root(workspace: &str) -> Result<PathBuf, String> {
    let trimmed = workspace.trim();
    if trimmed.is_empty() {
        return Err("Workspace path cannot be empty.".to_string());
    }
    if trimmed.contains('\0') {
        return Err("Workspace path contains null byte.".to_string());
    }
    let raw = Path::new(trimmed);
    if !raw.exists() {
        return Err(format!("Workspace directory does not exist: {trimmed}"));
    }
    let meta = fs::metadata(raw).map_err(|e| format!("Cannot inspect workspace: {e}"))?;
    if !meta.is_dir() {
        return Err(format!("Workspace path is not a directory: {trimmed}"));
    }

    let canonical =
        fs::canonicalize(raw).map_err(|e| format!("Failed to canonicalize workspace path: {e}"))?;

    let forbidden_exact: &[&str] = &["/", "/private", "/var", "/private/var"];
    let canon_str = canonical.to_string_lossy();
    for bad in forbidden_exact {
        if canon_str == *bad {
            return Err(format!(
                "System directory '{canon_str}' cannot be used as a workspace."
            ));
        }
    }

    let forbidden_subtrees: &[&str] = &[
        "/System",
        "/Library",
        "/etc",
        "/private/etc",
        "/usr",
        "/bin",
        "/sbin",
    ];
    for bad in forbidden_subtrees {
        let bad_path = Path::new(bad);
        if canonical == bad_path || canonical.starts_with(bad_path) {
            return Err(format!(
                "System directory '{}' cannot be used as a workspace.",
                canonical.display()
            ));
        }
    }

    if let Ok(home) = env::var("HOME") {
        if let Ok(canon_home) = fs::canonicalize(&home) {
            if canonical == canon_home {
                return Err(
                    "Home directory cannot be used directly as a workspace; choose a project subfolder."
                        .to_string(),
                );
            }
            for secret in [
                ".ssh",
                ".gnupg",
                ".aws",
                ".kube",
                "Library/Keychains",
                "Library/Application Support/PortfolioLocalOrkestraCoder",
                "Library/Application Support/PortfolioLocalManager",
            ] {
                let forbidden_secret = canon_home.join(secret);
                if canonical == forbidden_secret || canonical.starts_with(&forbidden_secret) {
                    return Err(format!(
                        "Sensitive directory '{}' cannot be used as a workspace.",
                        forbidden_secret.display()
                    ));
                }
                if let Ok(canon_secret) = fs::canonicalize(&forbidden_secret) {
                    if canonical == canon_secret || canonical.starts_with(&canon_secret) {
                        return Err(format!(
                            "Sensitive directory '{}' cannot be used as a workspace.",
                            canon_secret.display()
                        ));
                    }
                }
            }
        }
    }

    Ok(canonical)
}

/// Safely opens an existing regular file without following symlinks and without blocking on FIFOs,
/// reading at most `max_bytes`. Returns `Ok(None)` strictly on `ErrorKind::NotFound`.
pub fn read_regular_nofollow_bounded(
    path: &Path,
    max_bytes: usize,
) -> Result<Option<Vec<u8>>, String> {
    let mut opts = OpenOptions::new();
    opts.read(true);
    #[cfg(target_os = "macos")]
    opts.custom_flags(0x0100 | 0x0004); // O_NOFOLLOW | O_NONBLOCK on Darwin
    #[cfg(all(target_os = "linux", target_arch = "aarch64"))]
    opts.custom_flags(0x10000 | 0x0800); // O_NOFOLLOW | O_NONBLOCK on Linux aarch64
    #[cfg(all(target_os = "linux", target_arch = "x86_64"))]
    opts.custom_flags(0x20000 | 0x0800); // O_NOFOLLOW | O_NONBLOCK on Linux x86_64

    let file = match opts.open(path) {
        Ok(f) => f,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(format!("Cannot open file safely: {e}")),
    };

    let meta = file
        .metadata()
        .map_err(|e| format!("Cannot inspect open file: {e}"))?;
    if !meta.is_file() {
        return Err(
            "Refusing to read non-regular file (FIFO, socket, device, or directory).".to_string(),
        );
    }

    let mut buf = Vec::new();
    file.take((max_bytes as u64).saturating_add(1))
        .read_to_end(&mut buf)
        .map_err(|e| format!("Failed to read file: {e}"))?;
    if buf.len() > max_bytes {
        return Err(format!(
            "File exceeds safe read limit ({} KB).",
            max_bytes / 1024
        ));
    }
    Ok(Some(buf))
}

/// Resolves `rel_path` strictly inside `canonical_workspace`, blocking traversal and ALL symlinks.
pub fn safe_join(workspace: &str, rel_path: &str) -> Result<PathBuf, String> {
    let canonical_root = validate_workspace_root(workspace)?;
    safe_join_canonical(&canonical_root, rel_path)
}

pub fn safe_join_canonical(canonical_root: &Path, rel_path: &str) -> Result<PathBuf, String> {
    if rel_path.is_empty() {
        return Err("Relative file path cannot be empty.".to_string());
    }
    if rel_path.contains('\0') || rel_path.contains('\\') {
        return Err("File path contains forbidden characters.".to_string());
    }

    let mut clean_components = Vec::new();
    for comp in Path::new(rel_path).components() {
        match comp {
            Component::Normal(part) => {
                let s = part.to_string_lossy();
                if s.eq_ignore_ascii_case(".git") {
                    return Err("Modifying .git internals is not allowed.".to_string());
                }
                clean_components.push(part.to_os_string());
            }
            Component::CurDir => {}
            Component::ParentDir => {
                return Err("Path traversal ('..') is not allowed.".to_string());
            }
            Component::RootDir | Component::Prefix(_) => {
                return Err("Absolute paths are not allowed; provide a relative path.".to_string());
            }
        }
    }

    if clean_components.is_empty() {
        return Err("File path resolves to workspace root.".to_string());
    }

    // Walk component-by-component: reject any existing symlink along the path,
    // and confirm the deepest existing ancestor canonicalizes inside canonical_root.
    let mut current = canonical_root.to_path_buf();
    let mut deepest_existing = canonical_root.to_path_buf();

    for part in &clean_components {
        current.push(part);
        match fs::symlink_metadata(&current) {
            Ok(meta) => {
                if meta.file_type().is_symlink() {
                    return Err(format!(
                        "Symlink access is blocked for security: {}",
                        current.display()
                    ));
                }
                let canon_cur = fs::canonicalize(&current)
                    .map_err(|e| format!("Failed to resolve path component: {e}"))?;
                if !canon_cur.starts_with(canonical_root) {
                    return Err("Resolved path escapes authorized workspace.".to_string());
                }
                deepest_existing = canon_cur;
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                // Non-existent tail segments are allowed (to be created under verified ancestor).
                break;
            }
            Err(e) => {
                return Err(format!("Cannot inspect path component: {e}"));
            }
        }
    }

    if !deepest_existing.starts_with(canonical_root) {
        return Err("Ancestor escapes authorized workspace.".to_string());
    }

    let mut final_path = canonical_root.to_path_buf();
    for part in &clean_components {
        final_path.push(part);
    }

    // Final check in case target exists as symlink, directory, or special file (FIFO/socket/device)
    if let Ok(meta) = fs::symlink_metadata(&final_path) {
        if meta.file_type().is_symlink() {
            return Err("Target file is a symlink; refusing to read or write.".to_string());
        }
        if meta.is_dir() {
            return Err("Target path is a directory, not a file.".to_string());
        }
        if !meta.is_file() {
            return Err(
                "Target path is not a regular file (FIFO, socket, or device blocked).".to_string(),
            );
        }
    }

    Ok(final_path)
}

/// Resolves an existing relative subdirectory strictly inside `canonical_root`, blocking
/// traversal, `.git`, and all symlinks along every path component.
pub fn safe_join_dir_canonical(canonical_root: &Path, rel_dir: &str) -> Result<PathBuf, String> {
    let trimmed = rel_dir.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return Err("Relative directory path cannot be empty.".to_string());
    }
    if trimmed.contains('\0') || trimmed.contains('\\') {
        return Err("Directory path contains forbidden characters.".to_string());
    }

    let mut clean_components = Vec::new();
    for comp in Path::new(trimmed).components() {
        match comp {
            Component::Normal(part) => {
                let s = part.to_string_lossy();
                if s.eq_ignore_ascii_case(".git") {
                    return Err("Accessing .git internals is not allowed.".to_string());
                }
                clean_components.push(part.to_os_string());
            }
            Component::CurDir => {}
            Component::ParentDir => {
                return Err("Path traversal ('..') is not allowed.".to_string());
            }
            Component::RootDir | Component::Prefix(_) => {
                return Err("Absolute paths are not allowed; provide a relative path.".to_string());
            }
        }
    }

    if clean_components.is_empty() {
        return Err("Directory path resolves to workspace root.".to_string());
    }

    let mut current = canonical_root.to_path_buf();
    for part in &clean_components {
        current.push(part);
        let meta = fs::symlink_metadata(&current)
            .map_err(|e| format!("Directory component not accessible: {e}"))?;
        if meta.file_type().is_symlink() {
            return Err(format!(
                "Symlink access is blocked for security: {}",
                current.display()
            ));
        }
        if !meta.is_dir() {
            return Err(format!(
                "Path component is not a directory: {}",
                current.display()
            ));
        }
        let canon_cur = fs::canonicalize(&current)
            .map_err(|e| format!("Failed to resolve directory component: {e}"))?;
        if !canon_cur.starts_with(canonical_root) {
            return Err("Resolved directory escapes authorized workspace.".to_string());
        }
    }

    Ok(current)
}

/// Atomically writes `bytes` to `target` using a same-directory temporary file,
/// preserving existing file permissions and flushing with `sync_all()` before `rename()`.
pub fn atomic_write_bytes(target: &Path, bytes: &[u8]) -> Result<(), String> {
    atomic_write_bytes_mode(target, bytes, None)
}

/// Atomically writes `bytes` to `target`, optionally enforcing an explicit Unix file mode
/// (e.g. `Some(0o600)` for secret-bearing config files).
pub fn atomic_write_bytes_mode(
    target: &Path,
    bytes: &[u8],
    unix_mode: Option<u32>,
) -> Result<(), String> {
    let parent = target
        .parent()
        .ok_or_else(|| "Target file has no parent directory.".to_string())?;
    fs::create_dir_all(parent).map_err(|e| format!("Failed to create parent directory: {e}"))?;

    let existing_perms = if unix_mode.is_none() {
        fs::symlink_metadata(target)
            .ok()
            .filter(|m| !m.file_type().is_symlink() && m.is_file())
            .map(|m| m.permissions())
    } else {
        None
    };

    let tmp_name = format!(".plm-tmp-{}", Uuid::new_v4());
    let tmp_path = parent.join(tmp_name);

    let write_result = (|| -> Result<(), String> {
        let mut opts = OpenOptions::new();
        opts.write(true).create_new(true);
        #[cfg(unix)]
        if let Some(mode) = unix_mode {
            opts.mode(mode);
        }
        let mut file = opts
            .open(&tmp_path)
            .map_err(|e| format!("Failed to create temp file: {e}"))?;
        file.write_all(bytes)
            .map_err(|e| format!("Failed to write temp file (disk full or I/O error): {e}"))?;
        file.sync_all()
            .map_err(|e| format!("Failed to flush file to disk: {e}"))?;
        drop(file);

        #[cfg(unix)]
        if let Some(mode) = unix_mode {
            fs::set_permissions(&tmp_path, fs::Permissions::from_mode(mode))
                .map_err(|e| format!("Failed to apply file permissions: {e}"))?;
        }
        #[cfg(not(unix))]
        let _ = unix_mode;

        if let Some(perms) = existing_perms {
            fs::set_permissions(&tmp_path, perms)
                .map_err(|e| format!("Failed to preserve file permissions: {e}"))?;
        }

        fs::rename(&tmp_path, target)
            .map_err(|e| format!("Failed to atomically commit file: {e}"))?;
        Ok(())
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&tmp_path);
    }

    write_result
}

pub fn list_workspace_files(
    root: &str,
    max_files: usize,
) -> Result<Vec<WorkspaceFileEntry>, String> {
    let canonical_root = validate_workspace_root(root)?;
    let mut out = walk_bfs(&canonical_root, &canonical_root, 6, max_files);
    out.sort_by(|a, b| {
        a.is_dir
            .cmp(&b.is_dir)
            .reverse()
            .then(a.rel_path.cmp(&b.rel_path))
    });
    Ok(out)
}

/// Walks a validated relative subfolder directly via BFS, returning `rel_path` entries relative
/// to the workspace root so early alphabetical folders elsewhere in the repo never starve it.
pub fn list_workspace_subdir_files(
    root: &str,
    rel_dir: &str,
    max_files: usize,
) -> Result<Vec<WorkspaceFileEntry>, String> {
    let canonical_root = validate_workspace_root(root)?;
    let sub_root = safe_join_dir_canonical(&canonical_root, rel_dir)?;
    let mut out = walk_bfs(&canonical_root, &sub_root, 6, max_files);
    out.sort_by(|a, b| {
        a.is_dir
            .cmp(&b.is_dir)
            .reverse()
            .then(a.rel_path.cmp(&b.rel_path))
    });
    Ok(out)
}

/// Breadth-first workspace walker with deterministic per-directory ordering so root manifests
/// and top-level directories are always discovered before deep subtrees exhaust `max_files`.
fn walk_bfs(
    workspace_root: &Path,
    start_dir: &Path,
    max_depth: usize,
    max_files: usize,
) -> Vec<WorkspaceFileEntry> {
    let mut out = Vec::new();
    let mut files_found = 0usize;
    let mut dirs_visited = 0usize;
    let mut queue: VecDeque<(PathBuf, usize)> = VecDeque::new();
    queue.push_back((start_dir.to_path_buf(), 0));

    while let Some((current, depth)) = queue.pop_front() {
        if depth > max_depth || files_found >= max_files || dirs_visited >= MAX_WALK_DIRS {
            break;
        }
        let Ok(entries) = fs::read_dir(&current) else {
            continue;
        };

        let mut sorted: Vec<_> = entries.flatten().collect();
        sorted.sort_by_key(|e| e.file_name());

        let mut subdirs = Vec::new();
        for entry in sorted {
            if files_found >= max_files || dirs_visited >= MAX_WALK_DIRS {
                break;
            }
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            if IGNORED_DIRS.contains(&name.as_str()) || name.starts_with('.') {
                continue;
            }
            // Use symlink_metadata so symlinks are never traversed outside workspace or into cycles.
            let Ok(meta) = fs::symlink_metadata(&path) else {
                continue;
            };
            if meta.file_type().is_symlink() {
                continue;
            }
            let rel = path
                .strip_prefix(workspace_root)
                .unwrap_or(&path)
                .to_string_lossy()
                .to_string();

            if meta.is_dir() {
                dirs_visited += 1;
                out.push(WorkspaceFileEntry {
                    rel_path: rel,
                    is_dir: true,
                    size_bytes: 0,
                });
                if depth < max_depth {
                    subdirs.push((path, depth + 1));
                }
            } else if meta.is_file() {
                files_found += 1;
                out.push(WorkspaceFileEntry {
                    rel_path: rel,
                    is_dir: false,
                    size_bytes: meta.len(),
                });
            }
        }

        for sub in subdirs {
            queue.push_back(sub);
        }
    }

    out
}

pub fn read_workspace_file(workspace: &str, rel_path: &str) -> Result<String, String> {
    let full = safe_join(workspace, rel_path)?;
    let bytes = read_regular_nofollow_bounded(&full, MAX_READ_BYTES)?
        .ok_or_else(|| format!("File does not exist: {rel_path}"))?;
    let content = String::from_utf8(bytes)
        .map_err(|_| "File is binary or non-UTF-8; cannot read as text.".to_string())?;
    Ok(content.chars().take(60_000).collect())
}

pub fn list_checkpoints() -> Vec<CheckpointRecord> {
    let Ok(dir) = app_data_dir() else {
        return vec![];
    };
    list_checkpoints_in(&dir)
}

pub fn list_checkpoints_in(data_dir: &Path) -> Vec<CheckpointRecord> {
    let Ok(path) = index_path_in(data_dir) else {
        return vec![];
    };
    let Ok(raw) = fs::read_to_string(&path) else {
        return vec![];
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn list_checkpoints_for_workspace(workspace: &str) -> Result<Vec<CheckpointRecord>, String> {
    let dir = app_data_dir()?;
    list_checkpoints_for_workspace_in(&dir, workspace)
}

pub fn list_checkpoints_for_workspace_in(
    data_dir: &Path,
    workspace: &str,
) -> Result<Vec<CheckpointRecord>, String> {
    let canon_ws = validate_workspace_root(workspace)?;
    let records = list_checkpoints_in(data_dir);
    Ok(records
        .into_iter()
        .filter(|r| {
            fs::canonicalize(&r.workspace_path)
                .map(|c| c == canon_ws)
                .unwrap_or(false)
        })
        .collect())
}

fn save_index_in(data_dir: &Path, records: &[CheckpointRecord]) -> Result<(), String> {
    let path = index_path_in(data_dir)?;
    let json = serde_json::to_string_pretty(records)
        .map_err(|e| format!("Failed to serialize checkpoint index: {e}"))?;
    atomic_write_bytes(&path, json.as_bytes())
}

pub fn apply_file_with_checkpoint(
    workspace: &str,
    rel_path: &str,
    new_content: &str,
    label: &str,
) -> Result<CheckpointRecord, String> {
    let data_dir = app_data_dir()?;
    apply_file_with_checkpoint_in(&data_dir, workspace, rel_path, new_content, label)
}

pub fn apply_file_with_checkpoint_in(
    data_dir: &Path,
    workspace: &str,
    rel_path: &str,
    new_content: &str,
    label: &str,
) -> Result<CheckpointRecord, String> {
    if new_content.len() > MAX_WRITE_BYTES {
        return Err(format!(
            "Content exceeds maximum allowed file size ({} MB).",
            MAX_WRITE_BYTES / (1024 * 1024)
        ));
    }

    let _guard = lock_checkpoints();
    let canonical_root = validate_workspace_root(workspace)?;
    let target = safe_join_canonical(&canonical_root, rel_path)?;
    let cp_dir = checkpoints_dir_in(data_dir)?;
    let id = format!("cp-{}", &Uuid::new_v4().to_string()[..8]);

    let backup_file = cp_dir.join(format!("{id}.bak"));
    let mut backup_sha256: Option<String> = None;

    let existed_before = match read_regular_nofollow_bounded(&target, MAX_WRITE_BYTES)
        .map_err(|e| format!("Backup read failed: {e}"))?
    {
        Some(prev) => {
            backup_sha256 = Some(sha256_hex(&prev));
            atomic_write_bytes(&backup_file, &prev)
                .map_err(|e| format!("Backup write failed (target untouched): {e}"))?;
            true
        }
        None => false,
    };

    // Re-validate immediately before atomic write to narrow TOCTOU window.
    let target_rechecked = safe_join_canonical(&canonical_root, rel_path)?;
    if let Err(err) = atomic_write_bytes(&target_rechecked, new_content.as_bytes()) {
        if existed_before {
            let _ = fs::remove_file(&backup_file);
        }
        return Err(err);
    }

    let record = CheckpointRecord {
        id: id.clone(),
        created_at: Utc::now().format("%H:%M:%S").to_string(),
        file_path: rel_path.to_string(),
        workspace_path: canonical_root.to_string_lossy().to_string(),
        existed_before,
        backup_sha256,
        batch_id: None,
        label: label.to_string(),
    };

    let mut records = list_checkpoints_in(data_dir);
    records.insert(0, record.clone());
    let mut evicted_ids: Vec<String> = Vec::new();
    if records.len() > MAX_CHECKPOINTS {
        for evicted in records.drain(MAX_CHECKPOINTS..) {
            evicted_ids.push(evicted.id);
        }
    }

    // Persist index atomically BEFORE unlinking evicted backups so disk failure never orphans state.
    save_index_in(data_dir, &records)?;
    for old_id in evicted_ids {
        let old_bak = cp_dir.join(format!("{old_id}.bak"));
        let _ = fs::remove_file(old_bak);
    }

    Ok(record)
}

pub fn undo_checkpoint(checkpoint_id: &str) -> Result<String, String> {
    let data_dir = app_data_dir()?;
    undo_checkpoint_in(&data_dir, checkpoint_id)
}

pub fn undo_checkpoint_in(data_dir: &Path, checkpoint_id: &str) -> Result<String, String> {
    undo_checkpoint_impl(data_dir, None, checkpoint_id)
}

pub fn undo_checkpoint_for_workspace(
    workspace: &str,
    checkpoint_id: &str,
) -> Result<String, String> {
    let data_dir = app_data_dir()?;
    undo_checkpoint_for_workspace_in(&data_dir, workspace, checkpoint_id)
}

pub fn undo_checkpoint_for_workspace_in(
    data_dir: &Path,
    workspace: &str,
    checkpoint_id: &str,
) -> Result<String, String> {
    let canon_ws = validate_workspace_root(workspace)?;
    undo_checkpoint_impl(data_dir, Some(&canon_ws), checkpoint_id)
}

fn undo_checkpoint_impl(
    data_dir: &Path,
    expected_workspace: Option<&Path>,
    checkpoint_id: &str,
) -> Result<String, String> {
    let _guard = lock_checkpoints();
    let cp_dir = checkpoints_dir_in(data_dir)?;
    let mut records = list_checkpoints_in(data_dir);
    let Some(pos) = records.iter().position(|r| r.id == checkpoint_id) else {
        return Err(format!("Checkpoint not found: {checkpoint_id}"));
    };

    let rec = records[pos].clone();
    let canonical_root = validate_workspace_root(&rec.workspace_path)?;
    if let Some(expected) = expected_workspace {
        if canonical_root != expected {
            return Err(format!(
                "Workspace mismatch: checkpoint '{checkpoint_id}' belongs to '{}', not the active authorized workspace '{}'.",
                canonical_root.display(),
                expected.display()
            ));
        }
    }
    let target = safe_join_canonical(&canonical_root, &rec.file_path)?;
    let backup_file = cp_dir.join(format!("{}.bak", rec.id));

    if rec.existed_before {
        let prev = fs::read(&backup_file)
            .map_err(|e| format!("Backup file is missing or unreadable: {e}"))?;
        if let Some(expected_hash) = &rec.backup_sha256 {
            let actual_hash = sha256_hex(&prev);
            if &actual_hash != expected_hash {
                return Err(format!(
                    "Backup integrity check failed (expected {expected_hash}, got {actual_hash}); aborting rollback to prevent corruption."
                ));
            }
        }
        atomic_write_bytes(&target, &prev)
            .map_err(|e| format!("Atomic restore write failed: {e}"))?;
    } else if let Ok(meta) = fs::symlink_metadata(&target) {
        if meta.file_type().is_symlink() {
            return Err("Refusing to remove symlink during rollback.".to_string());
        }
        fs::remove_file(&target)
            .map_err(|e| format!("Could not remove created file during rollback: {e}"))?;
    }

    records.remove(pos);
    // Commit index update BEFORE removing backup so a failed index write never orphans state.
    save_index_in(data_dir, &records)?;
    if rec.existed_before {
        let _ = fs::remove_file(&backup_file);
    }

    Ok(rec.file_path)
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum DiffOp<'a> {
    Context(&'a str),
    Remove(&'a str),
    Add(&'a str),
}

/// Computes a bounded pure-Rust line-level unified diff between `old` and `new`.
pub fn compute_unified_diff(
    old: &str,
    new: &str,
    rel_path: &str,
    existed_before: bool,
) -> FileDiffPreview {
    let all_old: Vec<&str> = old.lines().collect();
    let all_new: Vec<&str> = new.lines().collect();
    let total_lines = all_old.len() + all_new.len();
    let truncated = total_lines > MAX_DIFF_LINES;

    let old_slice: &[&str] = if truncated {
        &all_old[..all_old.len().min(MAX_DIFF_LINES / 2)]
    } else {
        &all_old
    };
    let new_slice: &[&str] = if truncated {
        &all_new[..all_new.len().min(MAX_DIFF_LINES / 2)]
    } else {
        &all_new
    };

    // Trim matching prefix & suffix lines to keep LCS compact on real edits.
    let mut prefix = 0usize;
    while prefix < old_slice.len()
        && prefix < new_slice.len()
        && old_slice[prefix] == new_slice[prefix]
    {
        prefix += 1;
    }

    let mut suffix = 0usize;
    while suffix + prefix < old_slice.len()
        && suffix + prefix < new_slice.len()
        && old_slice[old_slice.len() - 1 - suffix] == new_slice[new_slice.len() - 1 - suffix]
    {
        suffix += 1;
    }

    let mid_old = &old_slice[prefix..old_slice.len() - suffix];
    let mid_new = &new_slice[prefix..new_slice.len() - suffix];

    let mut ops: Vec<DiffOp<'_>> = Vec::with_capacity(old_slice.len() + new_slice.len());
    for line in &old_slice[..prefix] {
        ops.push(DiffOp::Context(line));
    }

    let mut added_lines = 0usize;
    let mut removed_lines = 0usize;

    if mid_old.len().saturating_mul(mid_new.len()) <= MAX_LCS_CELLS {
        let m = mid_old.len();
        let n = mid_new.len();
        let mut dp = vec![0u32; (m + 1) * (n + 1)];
        let stride = n + 1;
        for i in (0..m).rev() {
            for j in (0..n).rev() {
                if mid_old[i] == mid_new[j] {
                    dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1;
                } else {
                    dp[i * stride + j] = dp[(i + 1) * stride + j].max(dp[i * stride + (j + 1)]);
                }
            }
        }
        let mut i = 0usize;
        let mut j = 0usize;
        while i < m && j < n {
            if mid_old[i] == mid_new[j] {
                ops.push(DiffOp::Context(mid_old[i]));
                i += 1;
                j += 1;
            } else if dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)] {
                ops.push(DiffOp::Remove(mid_old[i]));
                removed_lines += 1;
                i += 1;
            } else {
                ops.push(DiffOp::Add(mid_new[j]));
                added_lines += 1;
                j += 1;
            }
        }
        while i < m {
            ops.push(DiffOp::Remove(mid_old[i]));
            removed_lines += 1;
            i += 1;
        }
        while j < n {
            ops.push(DiffOp::Add(mid_new[j]));
            added_lines += 1;
            j += 1;
        }
    } else {
        for line in mid_old {
            ops.push(DiffOp::Remove(line));
            removed_lines += 1;
        }
        for line in mid_new {
            ops.push(DiffOp::Add(line));
            added_lines += 1;
        }
    }

    for line in &old_slice[old_slice.len() - suffix..] {
        ops.push(DiffOp::Context(line));
    }

    // Format compact unified diff keeping up to 3 context lines around changes.
    let mut out = String::new();
    let old_label = if existed_before {
        format!("a/{rel_path}")
    } else {
        "/dev/null".to_string()
    };
    out.push_str(&format!("--- {old_label}\n+++ b/{rel_path}\n"));

    let changed_indices: Vec<usize> = ops
        .iter()
        .enumerate()
        .filter_map(|(idx, op)| match op {
            DiffOp::Context(_) => None,
            DiffOp::Remove(_) | DiffOp::Add(_) => Some(idx),
        })
        .collect();

    if changed_indices.is_empty() {
        out.push_str("(No changes)\n");
    } else {
        let mut ranges: Vec<(usize, usize)> = Vec::new();
        for idx in changed_indices {
            let start = idx.saturating_sub(3);
            let end = (idx + 4).min(ops.len());
            if let Some(last) = ranges.last_mut() {
                if start <= last.1 {
                    last.1 = last.1.max(end);
                    continue;
                }
            }
            ranges.push((start, end));
        }
        for (start, end) in ranges {
            let old_before = ops[..start]
                .iter()
                .filter(|op| matches!(op, DiffOp::Context(_) | DiffOp::Remove(_)))
                .count();
            let new_before = ops[..start]
                .iter()
                .filter(|op| matches!(op, DiffOp::Context(_) | DiffOp::Add(_)))
                .count();
            let old_count = ops[start..end]
                .iter()
                .filter(|op| matches!(op, DiffOp::Context(_) | DiffOp::Remove(_)))
                .count();
            let new_count = ops[start..end]
                .iter()
                .filter(|op| matches!(op, DiffOp::Context(_) | DiffOp::Add(_)))
                .count();
            let old_start = if old_count == 0 {
                old_before
            } else {
                old_before + 1
            };
            let new_start = if new_count == 0 {
                new_before
            } else {
                new_before + 1
            };
            out.push_str(&format!(
                "@@ -{old_start},{old_count} +{new_start},{new_count} @@\n"
            ));
            for op in &ops[start..end] {
                match op {
                    DiffOp::Context(l) => {
                        out.push(' ');
                        out.push_str(l);
                        out.push('\n');
                    }
                    DiffOp::Remove(l) => {
                        out.push('-');
                        out.push_str(l);
                        out.push('\n');
                    }
                    DiffOp::Add(l) => {
                        out.push('+');
                        out.push_str(l);
                        out.push('\n');
                    }
                }
            }
        }
    }

    if truncated {
        out.push_str("... (diff truncated at 5000-line safety cap)\n");
    }

    FileDiffPreview {
        rel_path: rel_path.to_string(),
        existed_before,
        added_lines,
        removed_lines,
        truncated,
        unified_diff: out,
    }
}

/// Computes a unified diff preview for a proposed edit against the current workspace file.
/// Opens existing files with `O_NOFOLLOW` + bounded `take()` reads to close stat-then-read TOCTOU
/// and caps `new_content` at `MAX_WRITE_BYTES` before line allocation.
pub fn preview_workspace_diff(
    workspace: &str,
    rel_path: &str,
    new_content: &str,
) -> Result<FileDiffPreview, String> {
    if new_content.len() > MAX_WRITE_BYTES {
        return Err(format!(
            "Proposed file content exceeds safe diff/write limit ({} MB).",
            MAX_WRITE_BYTES / (1024 * 1024)
        ));
    }
    let canonical_root = validate_workspace_root(workspace)?;
    let target = safe_join_canonical(&canonical_root, rel_path)?;
    match read_regular_nofollow_bounded(&target, MAX_READ_BYTES)? {
        Some(buf) => {
            let prev = String::from_utf8(buf).map_err(|_| {
                "Existing file is binary/non-UTF-8; cannot preview text diff.".to_string()
            })?;
            Ok(compute_unified_diff(&prev, new_content, rel_path, true))
        }
        None => Ok(compute_unified_diff("", new_content, rel_path, false)),
    }
}

pub fn apply_batch_with_checkpoints(
    workspace: &str,
    items: &[BatchApplyItem],
    label: &str,
    existing_batch_id: Option<&str>,
) -> Result<(String, Vec<CheckpointRecord>), String> {
    let data_dir = app_data_dir()?;
    apply_batch_with_checkpoints_in(&data_dir, workspace, items, label, existing_batch_id)
}

/// Atomically pre-validates and applies multiple files under a shared `batch_id`.
/// If any path fails validation, zero files are modified. If a write fails mid-batch,
/// all earlier writes in the call are rolled back immediately.
pub fn apply_batch_with_checkpoints_in(
    data_dir: &Path,
    workspace: &str,
    items: &[BatchApplyItem],
    label: &str,
    existing_batch_id: Option<&str>,
) -> Result<(String, Vec<CheckpointRecord>), String> {
    if items.is_empty() {
        return Err("Batch apply requires at least one file.".to_string());
    }

    let _guard = lock_checkpoints();
    let canonical_root = validate_workspace_root(workspace)?;
    let cp_dir = checkpoints_dir_in(data_dir)?;

    // Phase 1: Validate EVERY item and reject duplicate normalized paths before touching disk.
    let mut seen_targets: HashSet<PathBuf> = HashSet::with_capacity(items.len());
    for item in items {
        if item.content.len() > MAX_WRITE_BYTES {
            return Err(format!(
                "File '{}' exceeds maximum allowed size ({} MB).",
                item.rel_path,
                MAX_WRITE_BYTES / (1024 * 1024)
            ));
        }
        let target = safe_join_canonical(&canonical_root, &item.rel_path)?;
        if !seen_targets.insert(target.clone()) {
            return Err(format!(
                "Duplicate target path in batch: '{}'.",
                item.rel_path
            ));
        }
        if let Ok(meta) = fs::symlink_metadata(&target) {
            if meta.file_type().is_symlink() {
                return Err(format!("Refusing to overwrite symlink: {}", item.rel_path));
            }
        }
    }

    let batch_id = existing_batch_id
        .filter(|s| !s.trim().is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("batch-{}", &Uuid::new_v4().to_string()[..8]));

    let existing_records = list_checkpoints_in(data_dir);
    let existing_in_batch = existing_records
        .iter()
        .filter(|r| r.batch_id.as_deref() == Some(batch_id.as_str()))
        .count();
    if existing_in_batch + items.len() > MAX_CHECKPOINTS {
        return Err(format!(
            "Batch '{}' would exceed checkpoint capacity ({} > {MAX_CHECKPOINTS}); refusing to split rollback integrity.",
            batch_id,
            existing_in_batch + items.len()
        ));
    }

    let mut applied: Vec<(CheckpointRecord, PathBuf, PathBuf)> = Vec::with_capacity(items.len());

    // Phase 2: Backup + atomic write each file; roll back on any failure.
    for item in items {
        let id = format!("cp-{}", &Uuid::new_v4().to_string()[..8]);
        let target = match safe_join_canonical(&canonical_root, &item.rel_path) {
            Ok(t) => t,
            Err(e) => {
                rollback_in_flight(&applied);
                return Err(e);
            }
        };

        let backup_file = cp_dir.join(format!("{id}.bak"));
        let mut backup_sha256: Option<String> = None;

        let existed_before = match read_regular_nofollow_bounded(&target, MAX_WRITE_BYTES) {
            Ok(Some(prev)) => {
                backup_sha256 = Some(sha256_hex(&prev));
                if let Err(e) = atomic_write_bytes(&backup_file, &prev) {
                    rollback_in_flight(&applied);
                    return Err(format!("Backup write failed for '{}': {e}", item.rel_path));
                }
                true
            }
            Ok(None) => false,
            Err(e) => {
                rollback_in_flight(&applied);
                return Err(format!("Backup read failed for '{}': {e}", item.rel_path));
            }
        };

        if let Err(e) = atomic_write_bytes(&target, item.content.as_bytes()) {
            if existed_before {
                let _ = fs::remove_file(&backup_file);
            }
            rollback_in_flight(&applied);
            return Err(format!("Atomic write failed for '{}': {e}", item.rel_path));
        }

        let rec = CheckpointRecord {
            id,
            created_at: Utc::now().format("%H:%M:%S").to_string(),
            file_path: item.rel_path.clone(),
            workspace_path: canonical_root.to_string_lossy().to_string(),
            existed_before,
            backup_sha256,
            batch_id: Some(batch_id.clone()),
            label: label.to_string(),
        };
        applied.push((rec, target, backup_file));
    }

    let mut records = existing_records;
    let mut created_records = Vec::with_capacity(applied.len());
    // Insert in application order at front so newest entry sits at index 0 for reverse undo.
    for (rec, _, _) in &applied {
        records.insert(0, rec.clone());
        created_records.push(rec.clone());
    }

    // Evict oldest records ONLY outside the active batch (evicting whole older batches cleanly).
    let mut evicted_ids: Vec<String> = Vec::new();
    while records.len() > MAX_CHECKPOINTS {
        let Some(pos) = records
            .iter()
            .rposition(|r| r.batch_id.as_deref() != Some(batch_id.as_str()))
        else {
            break;
        };
        let victim = records.remove(pos);
        evicted_ids.push(victim.id);
        if let Some(old_bid) = victim.batch_id {
            let mut i = 0;
            while i < records.len() {
                if records[i].batch_id.as_deref() == Some(old_bid.as_str()) {
                    evicted_ids.push(records.remove(i).id);
                } else {
                    i += 1;
                }
            }
        }
    }

    if let Err(e) = save_index_in(data_dir, &records) {
        rollback_in_flight(&applied);
        return Err(e);
    }

    // Unlink evicted backups strictly AFTER index persistence succeeds.
    for old_id in evicted_ids {
        let old_bak = cp_dir.join(format!("{old_id}.bak"));
        let _ = fs::remove_file(old_bak);
    }

    Ok((batch_id, created_records))
}

fn rollback_in_flight(applied: &[(CheckpointRecord, PathBuf, PathBuf)]) {
    for (rec, target, backup_file) in applied.iter().rev() {
        if rec.existed_before {
            if let Ok(prev) = fs::read(backup_file) {
                let _ = atomic_write_bytes(target, &prev);
            }
            let _ = fs::remove_file(backup_file);
        } else {
            let _ = fs::remove_file(target);
        }
    }
}

pub fn undo_batch_checkpoints(batch_id: &str) -> Result<Vec<String>, String> {
    let data_dir = app_data_dir()?;
    undo_batch_checkpoints_in(&data_dir, batch_id)
}

/// Restores all checkpoints belonging to `batch_id` in reverse chronological order
/// after pre-verifying every backup file's SHA-256 integrity.
pub fn undo_batch_checkpoints_in(data_dir: &Path, batch_id: &str) -> Result<Vec<String>, String> {
    undo_batch_checkpoints_impl(data_dir, None, batch_id)
}

pub fn undo_batch_checkpoints_for_workspace(
    workspace: &str,
    batch_id: &str,
) -> Result<Vec<String>, String> {
    let data_dir = app_data_dir()?;
    undo_batch_checkpoints_for_workspace_in(&data_dir, workspace, batch_id)
}

pub fn undo_batch_checkpoints_for_workspace_in(
    data_dir: &Path,
    workspace: &str,
    batch_id: &str,
) -> Result<Vec<String>, String> {
    let canon_ws = validate_workspace_root(workspace)?;
    undo_batch_checkpoints_impl(data_dir, Some(&canon_ws), batch_id)
}

fn undo_batch_checkpoints_impl(
    data_dir: &Path,
    expected_workspace: Option<&Path>,
    batch_id: &str,
) -> Result<Vec<String>, String> {
    let _guard = lock_checkpoints();
    let cp_dir = checkpoints_dir_in(data_dir)?;
    let mut records = list_checkpoints_in(data_dir);

    let batch_records: Vec<CheckpointRecord> = records
        .iter()
        .filter(|r| r.batch_id.as_deref() == Some(batch_id))
        .cloned()
        .collect();

    if batch_records.is_empty() {
        return Err(format!("No checkpoints found for batch '{batch_id}'."));
    }

    // Phase 1: Pre-verify ALL targets (including active workspace authorization) and backup SHA-256 digests before touching disk.
    let mut verified_steps: Vec<(CheckpointRecord, PathBuf, Option<Vec<u8>>, PathBuf)> =
        Vec::with_capacity(batch_records.len());

    for rec in &batch_records {
        let canonical_root = validate_workspace_root(&rec.workspace_path)?;
        if let Some(expected) = expected_workspace {
            if canonical_root != expected {
                return Err(format!(
                    "Workspace mismatch: batch '{batch_id}' contains checkpoint '{}' belonging to '{}', not the active authorized workspace '{}'.",
                    rec.id,
                    canonical_root.display(),
                    expected.display()
                ));
            }
        }
        let target = safe_join_canonical(&canonical_root, &rec.file_path)?;
        let backup_file = cp_dir.join(format!("{}.bak", rec.id));
        let prev_bytes = if rec.existed_before {
            let prev = fs::read(&backup_file)
                .map_err(|e| format!("Backup missing for '{}': {e}", rec.file_path))?;
            if let Some(expected_hash) = &rec.backup_sha256 {
                let actual_hash = sha256_hex(&prev);
                if &actual_hash != expected_hash {
                    return Err(format!(
                        "Backup integrity check failed for '{}' (expected {expected_hash}, got {actual_hash}); aborting batch rollback.",
                        rec.file_path
                    ));
                }
            }
            Some(prev)
        } else {
            None
        };
        verified_steps.push((rec.clone(), target, prev_bytes, backup_file));
    }

    // Phase 2: Restore in newest-first order with pre-undo snapshots so mid-undo I/O failure reverts cleanly.
    let mut pre_undo_snapshots: Vec<(PathBuf, Option<Vec<u8>>)> = Vec::new();
    let mut restored_paths = Vec::with_capacity(verified_steps.len());

    let restore_res = (|| -> Result<(), String> {
        for (rec, target, prev_bytes, _) in &verified_steps {
            let snap = fs::read(target).ok();
            if let Some(bytes) = prev_bytes {
                atomic_write_bytes(target, bytes)
                    .map_err(|e| format!("Atomic restore failed for '{}': {e}", rec.file_path))?;
            } else if let Ok(meta) = fs::symlink_metadata(target) {
                if meta.file_type().is_symlink() {
                    return Err(format!(
                        "Refusing to remove symlink during batch rollback: {}",
                        rec.file_path
                    ));
                }
                fs::remove_file(target).map_err(|e| {
                    format!(
                        "Failed to remove created file '{}' during batch rollback: {e}",
                        rec.file_path
                    )
                })?;
            }
            pre_undo_snapshots.push((target.clone(), snap));
            restored_paths.push(rec.file_path.clone());
        }
        Ok(())
    })();

    if let Err(err) = restore_res {
        for (path, snap) in pre_undo_snapshots.iter().rev() {
            match snap {
                Some(bytes) => {
                    let _ = atomic_write_bytes(path, bytes);
                }
                None => {
                    let _ = fs::remove_file(path);
                }
            }
        }
        return Err(err);
    }

    records.retain(|r| r.batch_id.as_deref() != Some(batch_id));
    save_index_in(data_dir, &records)?;

    for (rec, _, _, backup_file) in &verified_steps {
        if rec.existed_before {
            let _ = fs::remove_file(backup_file);
        }
    }

    Ok(restored_paths)
}
