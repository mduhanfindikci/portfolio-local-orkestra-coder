use std::env;
use std::fs;
use std::path::PathBuf;

fn sessions_file() -> PathBuf {
    let home = env::var("HOME").unwrap_or_else(|_| ".".to_string());
    let dir = PathBuf::from(home)
        .join("Library")
        .join("Application Support")
        .join("PortfolioLocalManager");
    let _ = fs::create_dir_all(&dir);
    dir.join("sessions.json")
}

pub fn load_sessions_json() -> String {
    fs::read_to_string(sessions_file()).unwrap_or_else(|_| "[]".to_string())
}

pub fn save_sessions_json(payload: &str) -> Result<(), String> {
    fs::write(sessions_file(), payload.as_bytes()).map_err(|e| format!("Save failed: {e}"))
}
