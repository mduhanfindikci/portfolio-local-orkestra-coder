use crate::checkpoint::{app_data_dir, atomic_write_bytes, validate_workspace_root};
use chrono::Utc;
use std::fs;
use std::path::Path;

const MAX_SESSIONS_BYTES: usize = 8 * 1024 * 1024;
const MAX_RECENT_WORKSPACES: usize = 10;

pub fn load_sessions_json() -> String {
    let Ok(dir) = app_data_dir() else {
        return "[]".to_string();
    };
    load_sessions_json_in(&dir)
}

pub fn load_sessions_json_in(data_dir: &Path) -> String {
    let file = data_dir.join("sessions.json");
    let Ok(raw) = fs::read_to_string(&file) else {
        return "[]".to_string();
    };
    if serde_json::from_str::<serde_json::Value>(&raw).is_ok() {
        return raw;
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
    atomic_write_bytes(&data_dir.join("sessions.json"), payload.as_bytes())
}

pub fn load_recent_workspaces() -> Vec<String> {
    let Ok(dir) = app_data_dir() else {
        return vec![];
    };
    load_recent_workspaces_in(&dir)
}

pub fn load_recent_workspaces_in(data_dir: &Path) -> Vec<String> {
    let file = data_dir.join("recent_workspaces.json");
    let Ok(raw) = fs::read_to_string(file) else {
        return vec![];
    };
    let parsed: Vec<String> = serde_json::from_str(&raw).unwrap_or_default();
    parsed
        .into_iter()
        .filter(|p| validate_workspace_root(p).is_ok())
        .take(MAX_RECENT_WORKSPACES)
        .collect()
}

pub fn record_recent_workspace(workspace: &str) -> Result<Vec<String>, String> {
    let dir = app_data_dir()?;
    record_recent_workspace_in(&dir, workspace)
}

pub fn record_recent_workspace_in(data_dir: &Path, workspace: &str) -> Result<Vec<String>, String> {
    let canon = validate_workspace_root(workspace)?
        .to_string_lossy()
        .to_string();
    let mut list = load_recent_workspaces_in(data_dir);
    list.retain(|p| p != &canon);
    list.insert(0, canon);
    list.truncate(MAX_RECENT_WORKSPACES);

    let json = serde_json::to_string_pretty(&list)
        .map_err(|e| format!("Failed to serialize recent workspaces: {e}"))?;
    atomic_write_bytes(&data_dir.join("recent_workspaces.json"), json.as_bytes())?;
    Ok(list)
}
