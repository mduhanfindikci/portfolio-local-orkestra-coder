use crate::checkpoint::{
    app_data_dir, atomic_write_bytes, read_regular_nofollow_bounded, validate_workspace_root,
};
use chrono::Utc;
use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::sync::{Mutex, OnceLock};

const MAX_SESSIONS_BYTES: usize = 8 * 1024 * 1024;
const MAX_RECENT_WORKSPACES: usize = 10;
const MAX_RECENT_BYTES: usize = 64 * 1024;

static RECENT_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static SESSIONS_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn lock_recents() -> std::sync::MutexGuard<'static, ()> {
    RECENT_LOCK
        .get_or_init(|| Mutex::new(()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn lock_sessions() -> std::sync::MutexGuard<'static, ()> {
    SESSIONS_LOCK
        .get_or_init(|| Mutex::new(()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub fn load_sessions_json() -> String {
    let Ok(dir) = app_data_dir() else {
        return "[]".to_string();
    };
    load_sessions_json_in(&dir)
}

pub fn load_sessions_json_in(data_dir: &Path) -> String {
    let _guard = lock_sessions();
    let file = data_dir.join("sessions.json");
    let Ok(Some(bytes)) = read_regular_nofollow_bounded(&file, MAX_SESSIONS_BYTES) else {
        return "[]".to_string();
    };
    if let Ok(raw) = String::from_utf8(bytes) {
        if serde_json::from_str::<serde_json::Value>(&raw).is_ok() {
            return raw;
        }
    }
    // Preserve corrupted file instead of silently overwriting user history on next save.
    let backup = data_dir.join(format!(
        "sessions.corrupt.{}.bak",
        Utc::now().format("%Y%m%d%H%M%S")
    ));
    let _ = fs::rename(&file, backup);
    "[]".to_string()
}

pub fn save_sessions_json(payload: &str) -> Result<(), String> {
    let dir = app_data_dir()?;
    save_sessions_json_in(&dir, payload)
}

pub fn save_sessions_json_in(data_dir: &Path, payload: &str) -> Result<(), String> {
    if payload.len() > MAX_SESSIONS_BYTES {
        return Err("Session payload exceeds safe storage limit (8 MB).".to_string());
    }
    serde_json::from_str::<serde_json::Value>(payload)
        .map_err(|e| format!("Refusing to save invalid JSON sessions: {e}"))?;
    let _guard = lock_sessions();
    atomic_write_bytes(&data_dir.join("sessions.json"), payload.as_bytes())
}

pub fn load_recent_workspaces() -> Vec<String> {
    let Ok(dir) = app_data_dir() else {
        return vec![];
    };
    load_recent_workspaces_in(&dir)
}

fn load_recent_workspaces_unlocked(data_dir: &Path) -> Vec<String> {
    let file_path = data_dir.join("recent_workspaces.json");
    let Ok(Some(bytes)) = read_regular_nofollow_bounded(&file_path, MAX_RECENT_BYTES) else {
        return vec![];
    };
    let Ok(raw) = String::from_utf8(bytes) else {
        return vec![];
    };
    let parsed: Vec<String> = serde_json::from_str(&raw).unwrap_or_default();
    let mut seen = HashSet::new();
    let mut deduped = Vec::new();
    for entry in parsed {
        if let Ok(canon) = validate_workspace_root(&entry) {
            let s = canon.to_string_lossy().to_string();
            if seen.insert(s.clone()) {
                deduped.push(s);
                if deduped.len() >= MAX_RECENT_WORKSPACES {
                    break;
                }
            }
        }
    }
    deduped
}

pub fn load_recent_workspaces_in(data_dir: &Path) -> Vec<String> {
    let _guard = lock_recents();
    load_recent_workspaces_unlocked(data_dir)
}

pub fn record_recent_workspace(workspace: &str) -> Result<Vec<String>, String> {
    let dir = app_data_dir()?;
    record_recent_workspace_in(&dir, workspace)
}

pub fn record_recent_workspace_in(data_dir: &Path, workspace: &str) -> Result<Vec<String>, String> {
    let _guard = lock_recents();
    let canon = validate_workspace_root(workspace)?
        .to_string_lossy()
        .to_string();
    let mut list = load_recent_workspaces_unlocked(data_dir);
    list.retain(|p| p != &canon);
    list.insert(0, canon);
    list.truncate(MAX_RECENT_WORKSPACES);

    let json = serde_json::to_string_pretty(&list)
        .map_err(|e| format!("Failed to serialize recent workspaces: {e}"))?;
    atomic_write_bytes(&data_dir.join("recent_workspaces.json"), json.as_bytes())?;
    Ok(list)
}
