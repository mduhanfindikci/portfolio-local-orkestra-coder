use plm_core::checkpoint::{
    apply_file_with_checkpoint, list_checkpoints, list_workspace_files, read_workspace_file,
    undo_checkpoint, validate_workspace_root,
};
use plm_core::cli_runner::CancelSignal;
use plm_core::discovery::discover_system_cached;
use plm_core::memory::{load_sessions_json, save_sessions_json};
use plm_core::orchestrator::{execute_run, verify_workspace_project};
use plm_core::types::{
    CheckpointRecord, EngineEvent, ProjectVerificationResult, RunRequest, SystemSnapshot,
    WorkspaceFileEntry,
};
use plm_core::voice::VoiceController;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

const MAX_CONCURRENT_RUNS: usize = 2;

pub struct AppState {
    pub active_runs: Mutex<HashMap<String, CancelSignal>>,
    pub voice: Arc<VoiceController>,
    pub authorized_workspace: Mutex<Option<PathBuf>>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            active_runs: Mutex::new(HashMap::new()),
            voice: Arc::new(VoiceController::new()),
            authorized_workspace: Mutex::new(None),
        }
    }
}

fn require_authorized_workspace(
    state: &State<'_, AppState>,
    requested: &str,
) -> Result<String, String> {
    let req_canon = validate_workspace_root(requested)?;
    let guard = state
        .authorized_workspace
        .lock()
        .unwrap_or_else(|p| p.into_inner());
    match guard.as_ref() {
        Some(auth) if auth == &req_canon => Ok(auth.to_string_lossy().to_string()),
        Some(auth) => Err(format!(
            "Workspace mismatch: active authorized workspace is '{}'. Explicitly switch workspace first.",
            auth.display()
        )),
        None => Err("No workspace is authorized yet. Call set_workspace first.".to_string()),
    }
}

#[tauri::command]
async fn cmd_discover_system(
    state: State<'_, AppState>,
    workspace: Option<String>,
    force_refresh: Option<bool>,
) -> Result<SystemSnapshot, String> {
    let snap = discover_system_cached(workspace, force_refresh.unwrap_or(false)).await;
    if let Ok(canon) = validate_workspace_root(&snap.workspace_path) {
        let mut guard = state
            .authorized_workspace
            .lock()
            .unwrap_or_else(|p| p.into_inner());
        if guard.is_none() {
            *guard = Some(canon);
        }
    }
    Ok(snap)
}

#[tauri::command]
async fn cmd_verify_workspace(
    state: State<'_, AppState>,
    workspace: String,
    confirmed: bool,
) -> Result<ProjectVerificationResult, String> {
    if !confirmed {
        return Err(
            "Build Check requires explicit user confirmation before executing workspace build scripts."
                .to_string(),
        );
    }
    let auth = require_authorized_workspace(&state, &workspace)?;
    verify_workspace_project(&auth, CancelSignal::new()).await
}

#[tauri::command]
fn cmd_set_workspace(state: State<'_, AppState>, workspace: String) -> Result<String, String> {
    let canon = validate_workspace_root(&workspace)?;
    let mut guard = state
        .authorized_workspace
        .lock()
        .unwrap_or_else(|p| p.into_inner());
    let resolved = canon.to_string_lossy().to_string();
    *guard = Some(canon);
    Ok(resolved)
}

#[tauri::command]
async fn cmd_start_run(
    app: AppHandle,
    state: State<'_, AppState>,
    mut request: RunRequest,
) -> Result<String, String> {
    let run_id = request.run_id.clone();
    let cancel = CancelSignal::new();

    {
        let mut map = state.active_runs.lock().unwrap_or_else(|p| p.into_inner());
        if map.len() >= MAX_CONCURRENT_RUNS {
            return Err(
                "Another run is already in progress. Stop it before starting a new one."
                    .to_string(),
            );
        }
        map.insert(run_id.clone(), cancel.clone());
    }

    // Bind run workspace strictly to the backend-authorized workspace if one is set.
    let auth_ws = state
        .authorized_workspace
        .lock()
        .unwrap_or_else(|p| p.into_inner())
        .as_ref()
        .map(|p| p.to_string_lossy().to_string());
    request.workspace_path = auth_ws;

    let voice = state.voice.clone();
    let lang = request.lang.clone();
    let app_handle = app.clone();
    let run_id_done = run_id.clone();

    tauri::async_runtime::spawn(async move {
        let emit_app = app_handle.clone();
        let emit_voice = voice.clone();
        let emit_lang = lang.clone();

        let res = execute_run(request, cancel, move |ev| {
            if let EngineEvent::VoiceSpoken { ref text, .. } = ev {
                let voice_c = emit_voice.clone();
                let txt = text.clone();
                let l = emit_lang.clone();
                tauri::async_runtime::spawn_blocking(move || {
                    let _ = voice_c.speak(&txt, &l, 1.08);
                });
            }
            let _ = emit_app.emit("plm:event", &ev);
        })
        .await;

        if let Err(err) = res {
            let _ = app_handle.emit(
                "plm:event",
                &EngineEvent::RunError {
                    run_id: run_id_done.clone(),
                    message: err,
                },
            );
        }

        if let Some(st) = app_handle.try_state::<AppState>() {
            let mut map = st.active_runs.lock().unwrap_or_else(|p| p.into_inner());
            map.remove(&run_id_done);
        }
    });

    Ok(run_id)
}

#[tauri::command]
fn cmd_cancel_run(state: State<'_, AppState>, run_id: Option<String>) {
    let map = state.active_runs.lock().unwrap_or_else(|p| p.into_inner());
    if let Some(id) = run_id {
        if let Some(sig) = map.get(&id) {
            sig.cancel();
        }
    } else {
        for sig in map.values() {
            sig.cancel();
        }
    }
    state.voice.stop();
}

#[tauri::command]
async fn cmd_speak_text(
    state: State<'_, AppState>,
    text: String,
    lang: String,
    rate: Option<f32>,
) -> Result<(), String> {
    let voice = state.voice.clone();
    tauri::async_runtime::spawn_blocking(move || voice.speak(&text, &lang, rate.unwrap_or(1.08)))
        .await
        .map_err(|e| format!("Voice task failed: {e}"))?
}

#[tauri::command]
fn cmd_stop_voice(state: State<'_, AppState>) {
    state.voice.stop();
}

#[tauri::command]
fn cmd_list_workspace_files(
    state: State<'_, AppState>,
    workspace: String,
) -> Result<Vec<WorkspaceFileEntry>, String> {
    let auth = require_authorized_workspace(&state, &workspace)?;
    list_workspace_files(&auth, 160)
}

#[tauri::command]
fn cmd_read_workspace_file(
    state: State<'_, AppState>,
    workspace: String,
    rel_path: String,
) -> Result<String, String> {
    let auth = require_authorized_workspace(&state, &workspace)?;
    read_workspace_file(&auth, &rel_path)
}

#[tauri::command]
fn cmd_apply_vibecode_file(
    state: State<'_, AppState>,
    workspace: String,
    rel_path: String,
    content: String,
    label: String,
) -> Result<CheckpointRecord, String> {
    let auth = require_authorized_workspace(&state, &workspace)?;
    apply_file_with_checkpoint(&auth, &rel_path, &content, &label)
}

#[tauri::command]
fn cmd_list_checkpoints() -> Vec<CheckpointRecord> {
    list_checkpoints()
}

#[tauri::command]
fn cmd_undo_checkpoint(checkpoint_id: String) -> Result<String, String> {
    undo_checkpoint(&checkpoint_id)
}

#[tauri::command]
fn cmd_load_sessions() -> String {
    load_sessions_json()
}

#[tauri::command]
fn cmd_save_sessions(payload: String) -> Result<(), String> {
    save_sessions_json(&payload)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            cmd_discover_system,
            cmd_set_workspace,
            cmd_verify_workspace,
            cmd_start_run,
            cmd_cancel_run,
            cmd_speak_text,
            cmd_stop_voice,
            cmd_list_workspace_files,
            cmd_read_workspace_file,
            cmd_apply_vibecode_file,
            cmd_list_checkpoints,
            cmd_undo_checkpoint,
            cmd_load_sessions,
            cmd_save_sessions,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Portfolio Local Orkestra Coder");
}
