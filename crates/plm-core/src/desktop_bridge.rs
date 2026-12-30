use crate::checkpoint::{
    read_regular_nofollow_bounded, safe_join_canonical, validate_workspace_root,
};
use crate::discovery::enriched_path;
use crate::types::{GitStatusSummary, ProjectEnvironment};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;
use tokio::io::AsyncReadExt;

const MAX_GIT_CONFIG_BYTES: usize = 256 * 1024;
const MAX_GIT_OUTPUT_BYTES: usize = 256 * 1024;
const MAX_GIT_DRAIN_BYTES: usize = 16 * 1024 * 1024;
const GIT_STATUS_TIMEOUT_SECS: u64 = 2;

fn is_safe_unity_version(ver: &str) -> bool {
    !ver.is_empty()
        && ver.len() <= 64
        && !ver.contains("..")
        && ver
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
}

fn parse_unity_version(workspace: &Path) -> Option<String> {
    let version_file = safe_join_canonical(workspace, "ProjectSettings/ProjectVersion.txt").ok()?;
    let raw = fs::read_to_string(version_file).ok()?;
    for line in raw.lines() {
        if let Some(rest) = line.strip_prefix("m_EditorVersion:") {
            let trimmed = rest.trim();
            if is_safe_unity_version(trimmed) {
                return Some(trimmed.to_string());
            }
            return None;
        }
    }
    None
}

fn find_cli_in_path(bin: &str) -> Option<PathBuf> {
    for dir in enriched_path().split(':') {
        if dir.is_empty() {
            continue;
        }
        let candidate = Path::new(dir).join(bin);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn find_unity_editor_binary(version: Option<&str>) -> Option<PathBuf> {
    let hub_root = Path::new("/Applications/Unity/Hub/Editor");
    if let Some(ver) = version.filter(|v| is_safe_unity_version(v)) {
        let exact = hub_root
            .join(ver)
            .join("Unity.app")
            .join("Contents")
            .join("MacOS")
            .join("Unity");
        if let (Ok(canon_root), Ok(canon_bin)) =
            (fs::canonicalize(hub_root), fs::canonicalize(&exact))
        {
            if canon_bin.starts_with(&canon_root) && canon_bin.is_file() {
                return Some(canon_bin);
            }
        }
    }
    let standalone = Path::new("/Applications/Unity/Unity.app/Contents/MacOS/Unity");
    if standalone.is_file() {
        return Some(standalone.to_path_buf());
    }
    None
}

fn detect_installed_mac_apps() -> Vec<String> {
    let mut apps = Vec::new();
    if Path::new("/Applications/Visual Studio Code.app").exists()
        || find_cli_in_path("code").is_some()
    {
        apps.push("vscode".to_string());
    }
    if Path::new("/Applications/Cursor.app").exists() || find_cli_in_path("cursor").is_some() {
        apps.push("cursor".to_string());
    }
    if Path::new("/Applications/Unity Hub.app").exists()
        || Path::new("/Applications/Unity/Hub/Editor").exists()
        || Path::new("/Applications/Unity/Unity.app").exists()
    {
        apps.push("unity".to_string());
    }
    apps.push("finder".to_string());
    apps
}

/// Detects project type (Unity, Rust, Node, generic) and installed macOS desktop apps.
pub fn detect_project_environment(workspace: &str) -> Result<ProjectEnvironment, String> {
    let root = validate_workspace_root(workspace)?;
    let is_unity = root.join("Assets").is_dir() && root.join("ProjectSettings").is_dir();
    let unity_version = if is_unity {
        parse_unity_version(&root)
    } else {
        None
    };

    let kind = if is_unity {
        "unity"
    } else if root.join("Cargo.toml").is_file() {
        "rust"
    } else if root.join("package.json").is_file() {
        "node"
    } else {
        "generic"
    }
    .to_string();

    Ok(ProjectEnvironment {
        kind,
        unity_version,
        installed_apps: detect_installed_mac_apps(),
    })
}

/// Validates and resolves an allowlisted desktop app launch command without spawning a shell.
/// Allowed `app_id` values: `"vscode" | "cursor" | "unity" | "finder"`.
pub fn validate_desktop_launch(
    workspace: &str,
    app_id: &str,
    rel_path: Option<&str>,
    line: Option<u32>,
) -> Result<(String, Vec<String>), String> {
    let root = validate_workspace_root(workspace)?;
    let target = if let Some(rel) = rel_path.filter(|s| !s.trim().is_empty()) {
        safe_join_canonical(&root, rel)?
    } else {
        root.clone()
    };
    let target_str = target.to_string_lossy().to_string();
    let root_str = root.to_string_lossy().to_string();

    match app_id {
        "vscode" => {
            if let Some(code_bin) = find_cli_in_path("code") {
                let mut args = Vec::new();
                if let Some(ln) = line {
                    args.push("--goto".to_string());
                    args.push(format!("{target_str}:{ln}"));
                } else {
                    args.push(target_str);
                }
                Ok((code_bin.to_string_lossy().to_string(), args))
            } else {
                Ok((
                    "open".to_string(),
                    vec![
                        "-a".to_string(),
                        "Visual Studio Code".to_string(),
                        target_str,
                    ],
                ))
            }
        }
        "cursor" => {
            if let Some(cursor_bin) = find_cli_in_path("cursor") {
                let mut args = Vec::new();
                if let Some(ln) = line {
                    args.push("--goto".to_string());
                    args.push(format!("{target_str}:{ln}"));
                } else {
                    args.push(target_str);
                }
                Ok((cursor_bin.to_string_lossy().to_string(), args))
            } else {
                Ok((
                    "open".to_string(),
                    vec!["-a".to_string(), "Cursor".to_string(), target_str],
                ))
            }
        }
        "unity" => {
            let version = parse_unity_version(&root);
            if let Some(editor_bin) = find_unity_editor_binary(version.as_deref()) {
                Ok((
                    editor_bin.to_string_lossy().to_string(),
                    vec!["-projectPath".to_string(), root_str],
                ))
            } else if Path::new("/Applications/Unity Hub.app").exists() {
                Ok((
                    "open".to_string(),
                    vec!["-a".to_string(), "Unity Hub".to_string(), root_str],
                ))
            } else {
                Ok((
                    "open".to_string(),
                    vec!["-a".to_string(), "Unity".to_string(), root_str],
                ))
            }
        }
        "finder" => Ok(("open".to_string(), vec!["-R".to_string(), target_str])),
        _ => Err(format!(
            "Unsupported desktop app '{app_id}'. Allowed apps: vscode, cursor, unity, finder."
        )),
    }
}

/// Launches an allowlisted desktop app targeting the authorized workspace or file without a shell.
pub fn open_workspace_in_app(
    workspace: &str,
    app_id: &str,
    rel_path: Option<&str>,
    line: Option<u32>,
) -> Result<String, String> {
    let (bin, args) = validate_desktop_launch(workspace, app_id, rel_path, line)?;
    let mut child = Command::new(&bin)
        .args(&args)
        .env("PATH", enriched_path())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to open '{app_id}' via '{bin}': {e}"))?;

    // Reap the launcher child asynchronously so repeated launches never accumulate zombie processes.
    std::thread::spawn(move || {
        let _ = child.wait();
    });

    Ok(format!("Opened {app_id}"))
}

/// Returns `$HOME/Desktop` if it exists (used as default starting folder for Finder picker).
pub fn desktop_dir() -> Option<String> {
    let home = env::var("HOME").ok()?;
    let desktop = PathBuf::from(&home).join("Desktop");
    if desktop.is_dir() {
        Some(desktop.to_string_lossy().to_string())
    } else {
        Some(home)
    }
}

fn read_git_head_branch(gitdir: &Path) -> (Option<String>, bool) {
    let head_path = gitdir.join("HEAD");
    let Ok(Some(bytes)) = read_regular_nofollow_bounded(&head_path, 4096) else {
        return (None, false);
    };
    let Ok(raw) = String::from_utf8(bytes) else {
        return (None, false);
    };
    let trimmed = raw.trim();
    if let Some(ref_path) = trimmed.strip_prefix("ref:") {
        let r = ref_path.trim();
        let name = r.strip_prefix("refs/heads/").unwrap_or(r).trim();
        if !name.is_empty() {
            return (Some(name.to_string()), false);
        }
    } else if trimmed.len() >= 7 && trimmed.chars().all(|c| c.is_ascii_hexdigit()) {
        return (Some(trimmed[..7].to_string()), true);
    }
    (None, false)
}

/// Parses a `[section]` or `[section "subsection"]` header line strictly.
/// Rejects any non-comment trailing token after `]` (blocking inline `[filter "x"] clean = ...`
/// and chained `[a][include]` syntax) and returns the lowercased section name.
fn parse_strict_git_section_header(line: &str) -> Option<String> {
    let rest = line.strip_prefix('[')?;
    let mut in_quotes = false;
    let mut escaped = false;
    let mut close_idx = None;
    for (idx, ch) in rest.char_indices() {
        if escaped {
            escaped = false;
            continue;
        }
        if in_quotes {
            if ch == '\\' {
                escaped = true;
            } else if ch == '"' {
                in_quotes = false;
            }
            continue;
        }
        match ch {
            '"' => in_quotes = true,
            ']' => {
                close_idx = Some(idx);
                break;
            }
            '[' => return None,
            _ => {}
        }
    }
    let close = close_idx?;
    let trailing = rest[close + 1..].trim();
    if !trailing.is_empty() && !trailing.starts_with('#') && !trailing.starts_with(';') {
        // Disallow any inline key-value or chained `[section]` on the same line.
        return None;
    }

    let inner = rest[..close].trim();
    if inner.is_empty() {
        return None;
    }
    let sec_name = inner
        .split(|c: char| c.is_ascii_whitespace() || c == '"')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    if sec_name.is_empty()
        || !sec_name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'.')
    {
        return None;
    }
    Some(sec_name)
}

fn is_allowed_git_section(section: &str) -> bool {
    if section.starts_with("include")
        || section.starts_with("filter")
        || section.starts_with("diff")
        || section.starts_with("extensions")
        || section.starts_with("credential")
        || section.starts_with("alias")
    {
        return false;
    }
    matches!(
        section,
        "core"
            | "branch"
            | "remote"
            | "user"
            | "init"
            | "pull"
            | "push"
            | "fetch"
            | "status"
            | "color"
            | "advice"
            | "tag"
            | "log"
            | "pack"
            | "gc"
            | "checkout"
            | "rebase"
            | "commit"
    )
}

fn is_forbidden_git_key(key: &str) -> bool {
    matches!(
        key,
        "fsmonitor"
            | "clean"
            | "smudge"
            | "process"
            | "textconv"
            | "external"
            | "sshcommand"
            | "hookspath"
            | "editor"
            | "pager"
            | "askpass"
            | "helper"
            | "worktreeconfig"
            | "attributesfile"
            | "gitproxy"
            | "command"
            | "program"
            | "exec"
            | "driver"
            | "worktree"
    )
}

fn is_allowed_core_git_key(key: &str) -> bool {
    matches!(
        key,
        "repositoryformatversion"
            | "filemode"
            | "bare"
            | "logallrefupdates"
            | "ignorecase"
            | "precomposeunicode"
            | "autocrlf"
            | "eol"
            | "safecrlf"
            | "symlinks"
            | "quotepath"
            | "longpaths"
            | "protecthfs"
            | "protectntfs"
            | "trustctime"
            | "checkstat"
            | "fscache"
            | "preloadindex"
            | "untrackedcache"
            | "splitindex"
            | "compression"
            | "loosecompression"
            | "bigfilethreshold"
            | "excludesfile"
            | "commentchar"
            | "whitespace"
            | "abbrev"
            | "notesref"
            | "hidedotfiles"
    )
}

fn git_config_is_safe(gitdir: &Path) -> bool {
    // Reject repos carrying per-worktree config overrides which Git reads outside `.git/config`.
    if fs::symlink_metadata(gitdir.join("config.worktree")).is_ok() {
        return false;
    }

    let cfg_path = gitdir.join("config");
    let buf = match read_regular_nofollow_bounded(&cfg_path, MAX_GIT_CONFIG_BYTES) {
        Ok(Some(bytes)) => match String::from_utf8(bytes) {
            Ok(s) => s,
            Err(_) => return false,
        },
        Ok(None) => return true,
        Err(_) => return false,
    };

    let mut current_section: Option<String> = None;

    for raw_line in buf.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with(';') {
            continue;
        }
        // Fail closed on backslash line continuations so multi-line constructs cannot smuggle keys.
        if trimmed.ends_with('\\') {
            return false;
        }
        if trimmed.starts_with('[') {
            let Some(sec) = parse_strict_git_section_header(trimmed) else {
                return false;
            };
            if !is_allowed_git_section(&sec) {
                return false;
            }
            current_section = Some(sec);
            continue;
        }

        let Some(section) = current_section.as_deref() else {
            // Key outside any valid section header.
            return false;
        };

        let (key_part, val_part) = match trimmed.split_once('=') {
            Some((k, v)) => (k.trim(), Some(v.trim())),
            None => (trimmed.split(['#', ';']).next().unwrap_or("").trim(), None),
        };
        let key = key_part.to_ascii_lowercase();
        if key.is_empty() || !key.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
            return false;
        }
        if is_forbidden_git_key(&key) {
            return false;
        }
        if section == "core" {
            if !is_allowed_core_git_key(&key) {
                return false;
            }
            // Format version != 0 enables repository extensions (e.g. worktreeConfig).
            if key == "repositoryformatversion" {
                let ver = val_part
                    .unwrap_or("")
                    .split(['#', ';'])
                    .next()
                    .unwrap_or("")
                    .trim();
                if ver != "0" {
                    return false;
                }
            }
        }
    }
    true
}

/// Runs a hardened, non-blocking, read-only `git status --porcelain=v1 --branch` inside the
/// authorized workspace (2s timeout, bounded memory + deadlock-free stdout draining, no upward
/// repo discovery, and refuses to invoke `git` unless `.git/config` passes a strict allowlist).
pub async fn detect_git_status(workspace: &str) -> Result<GitStatusSummary, String> {
    let root = validate_workspace_root(workspace)?;
    let dot_git = root.join(".git");
    let Ok(meta) = fs::symlink_metadata(&dot_git) else {
        // Not a git root — never walk upward into parent repositories.
        return Ok(GitStatusSummary::default());
    };
    if meta.file_type().is_symlink() {
        return Ok(GitStatusSummary::default());
    }
    if !meta.is_dir() {
        // Worktree/submodule `.git` file: avoid executing external gitdir config automatically.
        return Ok(GitStatusSummary {
            is_repo: true,
            branch: None,
            detached: false,
            dirty_count: 0,
        });
    }

    let head_fallback = || {
        let (branch, detached) = read_git_head_branch(&dot_git);
        GitStatusSummary {
            is_repo: true,
            branch,
            detached,
            dirty_count: 0,
        }
    };

    if !git_config_is_safe(&dot_git) {
        return Ok(head_fallback());
    }

    let ceiling = root.parent().unwrap_or(&root).to_string_lossy().to_string();

    let mut cmd = tokio::process::Command::new("git");
    cmd.args([
        "--no-optional-locks",
        "-c",
        "core.fsmonitor=false",
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "core.untrackedCache=false",
        "-c",
        "core.pager=cat",
        "-c",
        "diff.external=",
        "-c",
        "protocol.allow=never",
        "status",
        "--porcelain=v1",
        "--branch",
        "--ignore-submodules=all",
        "--no-renames",
    ])
    .current_dir(&root)
    .env("PATH", enriched_path())
    .env("GIT_CEILING_DIRECTORIES", ceiling)
    .env("GIT_OPTIONAL_LOCKS", "0")
    .env("GIT_TERMINAL_PROMPT", "0")
    .env("GIT_ASKPASS", "")
    .env("GIT_CONFIG_NOSYSTEM", "1")
    .env("GIT_CONFIG_GLOBAL", "/dev/null")
    .env("GIT_ATTR_NOSYSTEM", "1")
    .env("LC_ALL", "C")
    .stdin(Stdio::null())
    .stdout(Stdio::piped())
    .stderr(Stdio::null())
    .kill_on_drop(true);
    #[cfg(unix)]
    cmd.process_group(0);

    let Ok(mut child) = cmd.spawn() else {
        return Ok(head_fallback());
    };
    let Some(mut stdout) = child.stdout.take() else {
        kill_git_child_group(&mut child).await;
        return Ok(head_fallback());
    };

    let read_fut = async {
        let mut bytes = Vec::new();
        let mut overflowed = false;
        let mut total_drained = 0usize;
        let mut total_newlines = 0usize;
        let mut last_byte_was_nl = true;
        let mut chunk = [0u8; 8192];

        loop {
            match stdout.read(&mut chunk).await {
                Ok(0) => break,
                Ok(n) => {
                    let slice = &chunk[..n];
                    total_drained = total_drained.saturating_add(n);
                    total_newlines = total_newlines
                        .saturating_add(slice.iter().filter(|&&b| b == b'\n').count());
                    last_byte_was_nl = slice[n - 1] == b'\n';

                    if bytes.len() < MAX_GIT_OUTPUT_BYTES {
                        let avail = MAX_GIT_OUTPUT_BYTES - bytes.len();
                        let take = n.min(avail);
                        bytes.extend_from_slice(&slice[..take]);
                        if take < n {
                            overflowed = true;
                        }
                    } else {
                        overflowed = true;
                    }

                    if total_drained >= MAX_GIT_DRAIN_BYTES {
                        break;
                    }
                }
                Err(_) => break,
            }
        }
        // Explicitly drop stdout BEFORE awaiting child exit so git never blocks on a full pipe.
        drop(stdout);
        let status = child.wait().await;
        (status, bytes, overflowed, total_newlines, last_byte_was_nl)
    };

    let (status, bytes, overflowed, total_newlines, last_byte_was_nl) =
        match tokio::time::timeout(Duration::from_secs(GIT_STATUS_TIMEOUT_SECS), read_fut).await {
            Ok(res) => res,
            Err(_) => {
                kill_git_child_group(&mut child).await;
                return Ok(head_fallback());
            }
        };

    if !matches!(status, Ok(s) if s.success()) {
        return Ok(head_fallback());
    }

    let text = String::from_utf8_lossy(&bytes);
    let mut lines = text.lines();
    let mut branch: Option<String> = None;
    let mut detached = false;

    if let Some(header) = lines.next() {
        if let Some(rest) = header.strip_prefix("## ") {
            if rest.starts_with("HEAD (no branch)") {
                let (head_b, _) = read_git_head_branch(&dot_git);
                branch = head_b.or_else(|| Some("HEAD".to_string()));
                detached = true;
            } else {
                let clean = rest
                    .strip_prefix("No commits yet on ")
                    .or_else(|| rest.strip_prefix("Initial commit on "))
                    .unwrap_or(rest);
                let name = clean
                    .split("...")
                    .next()
                    .unwrap_or(clean)
                    .split_whitespace()
                    .next()
                    .unwrap_or("")
                    .trim();
                if !name.is_empty() {
                    branch = Some(name.to_string());
                }
            }
        }
    }

    let dirty_count = if overflowed {
        total_newlines
            .saturating_sub(1)
            .saturating_add(usize::from(!last_byte_was_nl))
    } else {
        lines.filter(|l| !l.trim().is_empty()).count()
    };
    let (fallback_branch, fallback_detached) = read_git_head_branch(&dot_git);
    Ok(GitStatusSummary {
        is_repo: true,
        branch: branch.or(fallback_branch),
        detached: detached || fallback_detached,
        dirty_count,
    })
}

async fn kill_git_child_group(child: &mut tokio::process::Child) {
    #[cfg(unix)]
    if let Some(pid) = child.id() {
        let _ = std::process::Command::new("/bin/kill")
            .args(["-9", &format!("-{pid}")])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    let _ = child.kill().await;
    let _ = child.wait().await;
}
