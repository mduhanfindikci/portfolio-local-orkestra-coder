use crate::types::{CheckpointRecord, WorkspaceFileEntry};
use chrono::Utc;
use std::env;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use uuid::Uuid;

const IGNORED_DIRS: &[&str] = &[
    ".git",
    "node_modules",
    "target",
    "dist",
    ".next",
    "desktop-build",
    "build",
    ".DS_Store",
];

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

    let forbidden_exact: &[&str] = &[
        "/",
        "/System",
        "/Library",
        "/etc",
        "/private",
        "/private/etc",
        "/usr",
        "/bin",
        "/sbin",
        "/var",
        "/private/var",
    ];
    let canon_str = canonical.to_string_lossy();
    for bad in forbidden_exact {
        if canon_str == *bad {
            return Err(format!(
                "System directory '{canon_str}' cannot be used as a workspace."
            ));
        }
    }

    if let Ok(home) = env::var("HOME") {
        if let Ok(canon_home) = fs::canonicalize(&home) {
            for secret in [".ssh", ".gnupg", ".aws", ".kube", "Library/Keychains"] {
                let forbidden_secret = canon_home.join(secret);
                if canonical == forbidden_secret || canonical.starts_with(&forbidden_secret) {
                    return Err(format!(
                        "Sensitive directory '{}' cannot be used as a workspace.",
                        forbidden_secret.display()
                    ));
                }
            }
        }
    }

    Ok(canonical)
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
                if s == ".git" {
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

    // Final check in case target exists as symlink or directory
    if let Ok(meta) = fs::symlink_metadata(&final_path) {
        if meta.file_type().is_symlink() {
            return Err("Target file is a symlink; refusing to read or write.".to_string());
        }
        if meta.is_dir() {
            return Err("Target path is a directory, not a file.".to_string());
        }
    }

    Ok(final_path)
}

/// Atomically writes `bytes` to `target` using a same-directory temporary file,
/// preserving existing file permissions and flushing with `sync_all()` before `rename()`.
pub fn atomic_write_bytes(target: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = target
        .parent()
        .ok_or_else(|| "Target file has no parent directory.".to_string())?;
    fs::create_dir_all(parent).map_err(|e| format!("Failed to create parent directory: {e}"))?;

    let existing_perms = fs::symlink_metadata(target)
        .ok()
        .filter(|m| !m.file_type().is_symlink() && m.is_file())
        .map(|m| m.permissions());

    let tmp_name = format!(".plm-tmp-{}", Uuid::new_v4());
    let tmp_path = parent.join(tmp_name);

    let write_result = (|| -> Result<(), String> {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp_path)
            .map_err(|e| format!("Failed to create temp file: {e}"))?;
        file.write_all(bytes)
            .map_err(|e| format!("Failed to write temp file (disk full or I/O error): {e}"))?;
        file.sync_all()
            .map_err(|e| format!("Failed to flush file to disk: {e}"))?;
        drop(file);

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
    max_entries: usize,
) -> Result<Vec<WorkspaceFileEntry>, String> {
    let canonical_root = validate_workspace_root(root)?;
    let mut out = Vec::new();
    walk_dir(
        &canonical_root,
        &canonical_root,
        0,
        3,
        max_entries,
        &mut out,
    );
    out.sort_by(|a, b| {
        a.is_dir
            .cmp(&b.is_dir)
            .reverse()
            .then(a.rel_path.cmp(&b.rel_path))
    });
    Ok(out)
}

fn walk_dir(
    root: &Path,
    current: &Path,
    depth: usize,
    max_depth: usize,
    max_entries: usize,
    out: &mut Vec<WorkspaceFileEntry>,
) {
    if depth > max_depth || out.len() >= max_entries {
        return;
    }
    let Ok(entries) = fs::read_dir(current) else {
        return;
    };

    for entry in entries.flatten() {
        if out.len() >= max_entries {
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
            .strip_prefix(root)
            .unwrap_or(&path)
            .to_string_lossy()
            .to_string();

        let is_dir = meta.is_dir();
        out.push(WorkspaceFileEntry {
            rel_path: rel,
            is_dir,
            size_bytes: if is_dir { 0 } else { meta.len() },
        });
        if is_dir {
            walk_dir(root, &path, depth + 1, max_depth, max_entries, out);
        }
    }
}

pub fn read_workspace_file(workspace: &str, rel_path: &str) -> Result<String, String> {
    let full = safe_join(workspace, rel_path)?;
    let meta = fs::symlink_metadata(&full).map_err(|e| format!("Could not stat file: {e}"))?;
    if meta.file_type().is_symlink() {
        return Err("Refusing to read symlink.".to_string());
    }
    if meta.len() as usize > MAX_READ_BYTES {
        return Err(format!(
            "File exceeds safe preview limit ({} KB).",
            MAX_READ_BYTES / 1024
        ));
    }
    let content = fs::read_to_string(&full).map_err(|e| format!("Could not read file: {e}"))?;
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

    let existed_before = match fs::symlink_metadata(&target) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return Err("Refusing to overwrite symlink.".to_string());
            }
            true
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => false,
        Err(e) => return Err(format!("Cannot inspect target path: {e}")),
    };

    let backup_file = cp_dir.join(format!("{id}.bak"));
    let mut backup_sha256: Option<String> = None;

    if existed_before {
        let prev = fs::read(&target).map_err(|e| format!("Backup read failed: {e}"))?;
        backup_sha256 = Some(sha256_hex(&prev));
        atomic_write_bytes(&backup_file, &prev)
            .map_err(|e| format!("Backup write failed (target untouched): {e}"))?;
    }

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
    if records.len() > MAX_CHECKPOINTS {
        for evicted in records.drain(MAX_CHECKPOINTS..) {
            let old_bak = cp_dir.join(format!("{}.bak", evicted.id));
            let _ = fs::remove_file(old_bak);
        }
    }

    // Persist index atomically; surface errors clearly rather than swallowing them.
    save_index_in(data_dir, &records)?;

    Ok(record)
}

pub fn undo_checkpoint(checkpoint_id: &str) -> Result<String, String> {
    let data_dir = app_data_dir()?;
    undo_checkpoint_in(&data_dir, checkpoint_id)
}

pub fn undo_checkpoint_in(data_dir: &Path, checkpoint_id: &str) -> Result<String, String> {
    let _guard = lock_checkpoints();
    let cp_dir = checkpoints_dir_in(data_dir)?;
    let mut records = list_checkpoints_in(data_dir);
    let Some(pos) = records.iter().position(|r| r.id == checkpoint_id) else {
        return Err(format!("Checkpoint not found: {checkpoint_id}"));
    };

    let rec = records[pos].clone();
    let canonical_root = validate_workspace_root(&rec.workspace_path)?;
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
