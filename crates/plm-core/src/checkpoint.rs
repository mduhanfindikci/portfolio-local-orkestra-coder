use crate::types::{CheckpointRecord, WorkspaceFileEntry};
use chrono::Utc;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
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

fn app_data_dir() -> PathBuf {
    let home = env::var("HOME").unwrap_or_else(|_| ".".to_string());
    let dir = PathBuf::from(home)
        .join("Library")
        .join("Application Support")
        .join("PortfolioLocalManager");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn checkpoints_dir() -> PathBuf {
    let dir = app_data_dir().join("checkpoints");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn index_path() -> PathBuf {
    checkpoints_dir().join("index.json")
}

pub fn list_workspace_files(
    root: &str,
    max_entries: usize,
) -> Result<Vec<WorkspaceFileEntry>, String> {
    let root_path = Path::new(root);
    if !root_path.exists() {
        return Err(format!("Workspace directory does not exist: {root}"));
    }

    let mut out = Vec::new();
    walk_dir(root_path, root_path, 0, 3, max_entries, &mut out);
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
        let Ok(meta) = entry.metadata() else {
            continue;
        };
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
    let content = fs::read_to_string(&full).map_err(|e| format!("Could not read file: {e}"))?;
    Ok(content.chars().take(60_000).collect())
}

fn safe_join(workspace: &str, rel_path: &str) -> Result<PathBuf, String> {
    let clean = rel_path.trim_start_matches('/');
    if clean.contains("..") {
        return Err("Path traversal ('..') is not allowed.".to_string());
    }
    Ok(Path::new(workspace).join(clean))
}

pub fn list_checkpoints() -> Vec<CheckpointRecord> {
    let Ok(raw) = fs::read_to_string(index_path()) else {
        return vec![];
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn save_index(records: &[CheckpointRecord]) {
    if let Ok(json) = serde_json::to_string_pretty(records) {
        let _ = fs::write(index_path(), json);
    }
}

pub fn apply_file_with_checkpoint(
    workspace: &str,
    rel_path: &str,
    new_content: &str,
    label: &str,
) -> Result<CheckpointRecord, String> {
    let target = safe_join(workspace, rel_path)?;
    let id = format!("cp-{}", &Uuid::new_v4().to_string()[..8]);
    let existed_before = target.exists();

    if existed_before {
        let prev = fs::read(&target).map_err(|e| format!("Backup read failed: {e}"))?;
        let backup_file = checkpoints_dir().join(format!("{id}.bak"));
        fs::write(&backup_file, prev).map_err(|e| format!("Backup write failed: {e}"))?;
    }

    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Could not create directories: {e}"))?;
    }

    fs::write(&target, new_content.as_bytes()).map_err(|e| format!("Write failed: {e}"))?;

    let record = CheckpointRecord {
        id,
        created_at: Utc::now().format("%H:%M:%S").to_string(),
        file_path: rel_path.to_string(),
        workspace_path: workspace.to_string(),
        existed_before,
        label: label.to_string(),
    };

    let mut records = list_checkpoints();
    records.insert(0, record.clone());
    records.truncate(30);
    save_index(&records);

    Ok(record)
}

pub fn undo_checkpoint(checkpoint_id: &str) -> Result<String, String> {
    let mut records = list_checkpoints();
    let Some(pos) = records.iter().position(|r| r.id == checkpoint_id) else {
        return Err(format!("Checkpoint not found: {checkpoint_id}"));
    };
    let rec = records.remove(pos);
    let target = safe_join(&rec.workspace_path, &rec.file_path)?;
    let backup_file = checkpoints_dir().join(format!("{}.bak", rec.id));

    if rec.existed_before {
        let prev = fs::read(&backup_file).map_err(|e| format!("Backup missing: {e}"))?;
        fs::write(&target, prev).map_err(|e| format!("Restore write failed: {e}"))?;
        let _ = fs::remove_file(&backup_file);
    } else if target.exists() {
        fs::remove_file(&target).map_err(|e| format!("Could not remove created file: {e}"))?;
    }

    save_index(&records);
    Ok(rec.file_path)
}
