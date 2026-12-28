use crate::checkpoint::{app_data_dir, atomic_write_bytes};
use chrono::Utc;
use std::fs;
use std::path::Path;

const MAX_SESSIONS_BYTES: usize = 8 * 1024 * 1024;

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
