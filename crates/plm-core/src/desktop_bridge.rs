use crate::checkpoint::{safe_join_canonical, validate_workspace_root};
use crate::discovery::enriched_path;
use crate::types::{GitStatusSummary, ProjectEnvironment};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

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

/// Runs a read-only, shell-free `git status --porcelain=v1 --branch` inside the authorized workspace.
pub fn detect_git_status(workspace: &str) -> Result<GitStatusSummary, String> {
    let root = validate_workspace_root(workspace)?;
    let output = match Command::new("git")
        .args(["status", "--porcelain=v1", "--branch"])
        .current_dir(&root)
        .env("PATH", enriched_path())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .output()
    {
        Ok(o) => o,
        Err(_) => return Ok(GitStatusSummary::default()),
    };

    if !output.status.success() {
        return Ok(GitStatusSummary::default());
    }

    let text = String::from_utf8_lossy(&output.stdout);
    let mut lines = text.lines();
    let mut branch: Option<String> = None;

    if let Some(header) = lines.next() {
        if let Some(rest) = header.strip_prefix("## ") {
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

    let dirty_count = lines.filter(|l| !l.trim().is_empty()).count();
    Ok(GitStatusSummary {
        is_repo: true,
        branch,
        dirty_count,
    })
}
