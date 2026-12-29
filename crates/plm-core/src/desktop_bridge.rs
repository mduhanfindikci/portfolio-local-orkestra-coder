use crate::checkpoint::{safe_join_canonical, validate_workspace_root};
use crate::discovery::enriched_path;
use crate::types::{GitStatusSummary, ProjectEnvironment};
use std::env;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;
use tokio::io::AsyncReadExt;

const MAX_GIT_CONFIG_BYTES: usize = 256 * 1024;
const MAX_GIT_OUTPUT_BYTES: u64 = 256 * 1024;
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
    Command::new(&bin)
        .args(&args)
        .env("PATH", enriched_path())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to open '{app_id}' via '{bin}': {e}"))?;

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
    let Ok(meta) = fs::symlink_metadata(&head_path) else {
        return (None, false);
    };
    if meta.file_type().is_symlink() || !meta.is_file() || meta.len() > 4096 {
        return (None, false);
    }
    let Ok(raw) = fs::read_to_string(&head_path) else {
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

fn git_config_is_safe(gitdir: &Path) -> bool {
    let cfg_path = gitdir.join("config");
    let Ok(meta) = fs::symlink_metadata(&cfg_path) else {
        return true;
    };
    if meta.file_type().is_symlink()
        || !meta.is_file()
        || meta.len() as usize > MAX_GIT_CONFIG_BYTES
    {
        return false;
    }
    let Ok(file) = File::open(&cfg_path) else {
        return false;
    };
    let mut buf = String::new();
    if file
        .take((MAX_GIT_CONFIG_BYTES + 1) as u64)
        .read_to_string(&mut buf)
        .is_err()
        || buf.len() > MAX_GIT_CONFIG_BYTES
    {
        return false;
    }

    for line in buf.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with(';') {
            continue;
        }
        let lower = trimmed.to_ascii_lowercase();
        if lower.starts_with("[include") {
            return false;
        }
        if let Some((key_raw, _)) = lower.split_once('=') {
            let key = key_raw.trim();
            if matches!(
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
            ) {
                return false;
            }
        }
    }
    true
}

/// Runs a hardened, non-blocking, read-only `git status --porcelain=v1 --branch` inside the
/// authorized workspace (2s timeout, bounded stdout, no upward repo discovery, and refuses to
/// invoke `git` if `.git/config` contains executable keys such as `core.fsmonitor` or filters).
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
    ])
    .current_dir(&root)
    .env("PATH", enriched_path())
    .env("GIT_CEILING_DIRECTORIES", ceiling)
    .env("GIT_OPTIONAL_LOCKS", "0")
    .env("GIT_TERMINAL_PROMPT", "0")
    .env("GIT_ASKPASS", "")
    .env("GIT_CONFIG_NOSYSTEM", "1")
    .env("GIT_ATTR_NOSYSTEM", "1")
    .stdin(Stdio::null())
    .stdout(Stdio::piped())
    .stderr(Stdio::null())
    .kill_on_drop(true);

    let Ok(mut child) = cmd.spawn() else {
        return Ok(head_fallback());
    };
    let Some(stdout) = child.stdout.take() else {
        let _ = child.kill().await;
        let _ = child.wait().await;
        return Ok(head_fallback());
    };

    let read_fut = async {
        let mut limited = stdout.take(MAX_GIT_OUTPUT_BYTES);
        let mut bytes = Vec::new();
        let _ = limited.read_to_end(&mut bytes).await;
        let status = child.wait().await;
        (status, bytes)
    };

    let (status, bytes) =
        match tokio::time::timeout(Duration::from_secs(GIT_STATUS_TIMEOUT_SECS), read_fut).await {
            Ok(res) => res,
            Err(_) => {
                let _ = child.kill().await;
                let _ = child.wait().await;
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

    let dirty_count = lines.filter(|l| !l.trim().is_empty()).count();
    let (fallback_branch, fallback_detached) = read_git_head_branch(&dot_git);
    Ok(GitStatusSummary {
        is_repo: true,
        branch: branch.or(fallback_branch),
        detached: detached || fallback_detached,
        dirty_count,
    })
}
