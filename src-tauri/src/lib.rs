use plm_core::checkpoint::{
    apply_file_with_checkpoint, list_checkpoints, list_workspace_files, read_workspace_file,
    undo_checkpoint,
};
use plm_core::discovery::discover_system;
use plm_core::memory::{load_sessions_json, save_sessions_json};
use plm_core::orchestrator::execute_run;
use plm_core::types::{
    CheckpointRecord, EngineEvent, RunRequest, SystemSnapshot, WorkspaceFileEntry,
};
use plm_core::voice::VoiceController;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};

pub struct AppState {
    pub active_runs: Mutex<HashMap<String, Arc<AtomicBool>>>,
    pub voice: Arc<VoiceController>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            active_runs: Mutex::new(HashMap::new()),
            voice: Arc::new(VoiceController::new()),
        }
    }
}

#[tauri::command]
async fn cmd_discover_system(workspace: Option<String>) -> SystemSnapshot {
    discover_system(workspace).await
}

#[tauri::command]
async fn cmd_start_run(
    app: AppHandle,
    state: State<'_, AppState>,
    request: RunRequest,
) -> Result<String, String> {
    let run_id = request.run_id.clone();
    let cancel = Arc::new(AtomicBool::new(false));
    if let Ok(mut map) = state.active_runs.lock() {
        map.insert(run_id.clone(), cancel.clone());
    }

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
                let _ = emit_voice.speak(text, &emit_lang, 1.08);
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
            if let Ok(mut map) = st.active_runs.lock() {
                map.remove(&run_id_done);
            }
        }
    });

    Ok(run_id)
}

#[tauri::command]
fn cmd_cancel_run(state: State<'_, AppState>, run_id: Option<String>) {
    if let Ok(map) = state.active_runs.lock() {
        if let Some(id) = run_id {
            if let Some(flag) = map.get(&id) {
                flag.store(true, Ordering::Relaxed);
            }
        } else {
            for flag in map.values() {
                flag.store(true, Ordering::Relaxed);
            }
        }
    }
    state.voice.stop();
}

#[tauri::command]
fn cmd_speak_text(
    state: State<'_, AppState>,
    text: String,
    lang: String,
    rate: Option<f32>,
) -> Result<(), String> {
    state.voice.speak(&text, &lang, rate.unwrap_or(1.08))
}

#[tauri::command]
fn cmd_stop_voice(state: State<'_, AppState>) {
    state.voice.stop();
}

#[tauri::command]
fn cmd_list_workspace_files(workspace: String) -> Result<Vec<WorkspaceFileEntry>, String> {
    list_workspace_files(&workspace, 160)
}

#[tauri::command]
fn cmd_read_workspace_file(workspace: String, rel_path: String) -> Result<String, String> {
    read_workspace_file(&workspace, &rel_path)
}

#[tauri::command]
fn cmd_apply_vibecode_file(
    workspace: String,
    rel_path: String,
    content: String,
    label: String,
) -> Result<CheckpointRecord, String> {
    apply_file_with_checkpoint(&workspace, &rel_path, &content, &label)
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
