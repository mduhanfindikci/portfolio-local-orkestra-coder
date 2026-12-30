use plm_core::checkpoint::{
    apply_batch_with_checkpoints, apply_file_with_checkpoint, list_checkpoints_for_workspace,
    list_workspace_files, preview_workspace_diff, read_workspace_file,
    undo_batch_checkpoints_for_workspace, undo_checkpoint_for_workspace, validate_workspace_root,
};
use plm_core::cli_runner::CancelSignal;
use plm_core::desktop_bridge::{
    desktop_dir, detect_git_status, detect_project_environment, open_workspace_in_app,
};
use plm_core::discovery::discover_system_cached;
use plm_core::mcp_client::{load_mcp_servers, lock_mcp_config, save_mcp_servers, McpManager};
use plm_core::memory::{
    load_recent_workspaces, load_sessions_json, record_recent_workspace, save_sessions_json,
};
use plm_core::orchestrator::{
    execute_run_with_mcp, load_project_rules, verify_workspace_project, McpApprovalHub,
};
use plm_core::types::{
    BatchApplyItem, CheckpointRecord, EngineEvent, FileDiffPreview, GitStatusSummary,
    McpServerConfig, McpServerStatus, McpToolCallResult, ProjectEnvironment,
    ProjectVerificationResult, RunRequest, SystemSnapshot, WorkspaceFileEntry,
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
    pub mcp: Arc<McpManager>,
    pub mcp_approvals: Arc<McpApprovalHub>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            active_runs: Mutex::new(HashMap::new()),
            voice: Arc::new(VoiceController::new()),
            authorized_workspace: Mutex::new(None),
            mcp: Arc::new(McpManager::new()),
            mcp_approvals: Arc::new(McpApprovalHub::new()),
        }
    }
}

fn current_authorized_workspace(state: &State<'_, AppState>) -> Result<String, String> {
    let guard = state
        .authorized_workspace
        .lock()
        .unwrap_or_else(|p| p.into_inner());
    match guard.as_ref() {
        Some(auth) => Ok(auth.to_string_lossy().to_string()),
        None => Err("No workspace is authorized yet. Call set_workspace first.".to_string()),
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

struct ActiveRunGuard<'a> {
    runs: &'a Mutex<HashMap<String, CancelSignal>>,
    key: String,
}

impl<'a> Drop for ActiveRunGuard<'a> {
    fn drop(&mut self) {
        let mut map = self.runs.lock().unwrap_or_else(|p| p.into_inner());
        map.remove(&self.key);
    }
}

#[tauri::command]
async fn cmd_discover_system(
    workspace: Option<String>,
    force_refresh: Option<bool>,
) -> Result<SystemSnapshot, String> {
    // Workspace Trust: discovery NEVER silently auto-authorizes a folder on boot.
    // The user must explicitly select/trust a folder via `cmd_set_workspace`.
    let snap = discover_system_cached(workspace, force_refresh.unwrap_or(false)).await;
    Ok(snap)
}

#[tauri::command]
fn cmd_get_desktop_dir() -> Option<String> {
    desktop_dir()
}

#[tauri::command]
fn cmd_list_recent_workspaces() -> Vec<String> {
    load_recent_workspaces()
}

#[tauri::command]
async fn cmd_get_git_status(
    state: State<'_, AppState>,
    workspace: String,
) -> Result<GitStatusSummary, String> {
    let auth = require_authorized_workspace(&state, &workspace)?;
    detect_git_status(&auth).await
}

#[tauri::command]
fn cmd_check_project_rules(
    state: State<'_, AppState>,
    workspace: String,
) -> Result<Option<String>, String> {
    let auth = require_authorized_workspace(&state, &workspace)?;
    Ok(load_project_rules(&auth).map(|(src, _)| src))
}

#[tauri::command]
fn cmd_detect_project_env(
    state: State<'_, AppState>,
    workspace: String,
) -> Result<ProjectEnvironment, String> {
    let auth = require_authorized_workspace(&state, &workspace)?;
    detect_project_environment(&auth)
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
    let cancel = CancelSignal::new();
    {
        let mut map = state.active_runs.lock().unwrap_or_else(|p| p.into_inner());
        if map.contains_key("verify") {
            return Err("A workspace Build Check is already running.".to_string());
        }
        map.insert("verify".to_string(), cancel.clone());
    }
    let _guard = ActiveRunGuard {
        runs: &state.active_runs,
        key: "verify".to_string(),
    };
    verify_workspace_project(&auth, cancel).await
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
    // Keep authorized_workspace lock while recording recent list so concurrent switches stay ordered.
    let _ = record_recent_workspace(&resolved);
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
        if map.contains_key(&run_id) {
            return Err(format!("Run '{run_id}' is already active."));
        }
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
    let mcp = state.mcp.clone();
    let approvals = state.mcp_approvals.clone();
    let lang = request.lang.clone();
    let app_handle = app.clone();
    let run_id_done = run_id.clone();

    tauri::async_runtime::spawn(async move {
        let emit_app = app_handle.clone();
        let emit_voice = voice.clone();
        let emit_lang = lang.clone();

        let res = execute_run_with_mcp(request, cancel, mcp, approvals.clone(), move |ev| {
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

        approvals.cancel_run(&run_id_done);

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
        state.mcp_approvals.cancel_run(&id);
    } else {
        for (id, sig) in map.iter() {
            sig.cancel();
            state.mcp_approvals.cancel_run(id);
        }
    }
    state.voice.stop();
}

#[tauri::command]
fn cmd_resolve_mcp_approval(
    state: State<'_, AppState>,
    run_id: String,
    call_id: String,
    approved: bool,
) -> Result<(), String> {
    state.mcp_approvals.resolve(&run_id, &call_id, approved)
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
    list_workspace_files(&auth, 500)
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
fn cmd_preview_file_diff(
    state: State<'_, AppState>,
    workspace: String,
    rel_path: String,
    content: String,
) -> Result<FileDiffPreview, String> {
    let auth = require_authorized_workspace(&state, &workspace)?;
    preview_workspace_diff(&auth, &rel_path, &content)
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
fn cmd_apply_batch_files(
    state: State<'_, AppState>,
    workspace: String,
    items: Vec<BatchApplyItem>,
    label: String,
) -> Result<(String, Vec<CheckpointRecord>), String> {
    let auth = require_authorized_workspace(&state, &workspace)?;
    apply_batch_with_checkpoints(&auth, &items, &label, None)
}

#[tauri::command]
fn cmd_list_checkpoints(state: State<'_, AppState>) -> Vec<CheckpointRecord> {
    let Ok(auth) = current_authorized_workspace(&state) else {
        return vec![];
    };
    list_checkpoints_for_workspace(&auth).unwrap_or_default()
}

#[tauri::command]
fn cmd_undo_checkpoint(
    state: State<'_, AppState>,
    checkpoint_id: String,
) -> Result<String, String> {
    let auth = current_authorized_workspace(&state)?;
    undo_checkpoint_for_workspace(&auth, &checkpoint_id)
}

#[tauri::command]
fn cmd_undo_batch(state: State<'_, AppState>, batch_id: String) -> Result<Vec<String>, String> {
    let auth = current_authorized_workspace(&state)?;
    undo_batch_checkpoints_for_workspace(&auth, &batch_id)
}

#[tauri::command]
fn cmd_open_in_desktop_app(
    state: State<'_, AppState>,
    workspace: String,
    app_id: String,
    rel_path: Option<String>,
    line: Option<u32>,
) -> Result<String, String> {
    let auth = require_authorized_workspace(&state, &workspace)?;
    open_workspace_in_app(&auth, &app_id, rel_path.as_deref(), line)
}

fn mask_server_env(mut cfg: McpServerConfig) -> McpServerConfig {
    for val in cfg.env.values_mut() {
        if !val.is_empty() {
            *val = "***".to_string();
        }
    }
    cfg
}

#[tauri::command]
fn cmd_list_mcp_servers() -> Vec<McpServerConfig> {
    load_mcp_servers()
        .into_iter()
        .map(mask_server_env)
        .collect()
}

#[tauri::command]
async fn cmd_list_mcp_statuses(state: State<'_, AppState>) -> Result<Vec<McpServerStatus>, String> {
    Ok(state.mcp.list_connected_statuses().await)
}

#[tauri::command]
async fn cmd_save_mcp_server(
    state: State<'_, AppState>,
    mut server: McpServerConfig,
) -> Result<Vec<McpServerConfig>, String> {
    let (list, config_changed) = {
        let _cfg_guard = lock_mcp_config();
        let mut list = load_mcp_servers();
        let mut config_changed = false;

        if let Some(existing) = list.iter_mut().find(|s| s.id == server.id) {
            // Restore masked env placeholders cleanly from existing persisted secrets.
            for (k, v) in server.env.iter_mut() {
                if v == "***" {
                    if let Some(orig) = existing.env.get(k) {
                        *v = orig.clone();
                    }
                }
            }
            config_changed = existing.command != server.command
                || existing.args != server.args
                || existing.env != server.env;
            if config_changed {
                // Security: changing command/args/env MUST invalidate prior auto-approvals!
                server.auto_approved_tools.clear();
            }
            *existing = server.clone();
        } else {
            list.push(server.clone());
        }

        save_mcp_servers(&list)?;
        (list, config_changed)
    };

    if config_changed {
        state.mcp.disconnect(&server.id).await;
    }
    Ok(list.into_iter().map(mask_server_env).collect())
}

#[tauri::command]
async fn cmd_delete_mcp_server(
    state: State<'_, AppState>,
    server_id: String,
) -> Result<Vec<McpServerConfig>, String> {
    state.mcp.disconnect(&server_id).await;
    let list = {
        let _cfg_guard = lock_mcp_config();
        let mut list = load_mcp_servers();
        list.retain(|s| s.id != server_id);
        save_mcp_servers(&list)?;
        list
    };
    Ok(list.into_iter().map(mask_server_env).collect())
}

#[tauri::command]
async fn cmd_connect_mcp_server(
    state: State<'_, AppState>,
    server_id: String,
) -> Result<McpServerStatus, String> {
    let cfg = load_mcp_servers()
        .into_iter()
        .find(|s| s.id == server_id)
        .ok_or_else(|| format!("MCP server '{server_id}' not found in configuration."))?;
    state.mcp.connect(cfg).await
}

#[tauri::command]
async fn cmd_disconnect_mcp_server(
    state: State<'_, AppState>,
    server_id: String,
) -> Result<(), String> {
    state.mcp.disconnect(&server_id).await;
    Ok(())
}

#[tauri::command]
async fn cmd_call_mcp_tool(
    state: State<'_, AppState>,
    server_id: String,
    tool_name: String,
    arguments_json: String,
    confirmed: bool,
) -> Result<McpToolCallResult, String> {
    if !confirmed {
        return Err(
            "Manual MCP tool execution requires explicit user confirmation before running."
                .to_string(),
        );
    }
    let args: serde_json::Value = serde_json::from_str(&arguments_json)
        .map_err(|e| format!("Invalid tool arguments JSON: {e}"))?;
    state.mcp.call_tool(&server_id, &tool_name, args).await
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
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            cmd_discover_system,
            cmd_get_desktop_dir,
            cmd_list_recent_workspaces,
            cmd_get_git_status,
            cmd_check_project_rules,
            cmd_detect_project_env,
            cmd_set_workspace,
            cmd_verify_workspace,
            cmd_start_run,
            cmd_cancel_run,
            cmd_resolve_mcp_approval,
            cmd_speak_text,
            cmd_stop_voice,
            cmd_list_workspace_files,
            cmd_read_workspace_file,
            cmd_preview_file_diff,
            cmd_apply_vibecode_file,
            cmd_apply_batch_files,
            cmd_list_checkpoints,
            cmd_undo_checkpoint,
            cmd_undo_batch,
            cmd_open_in_desktop_app,
            cmd_list_mcp_servers,
            cmd_list_mcp_statuses,
            cmd_save_mcp_server,
            cmd_delete_mcp_server,
            cmd_connect_mcp_server,
            cmd_disconnect_mcp_server,
            cmd_call_mcp_tool,
            cmd_load_sessions,
            cmd_save_sessions
        ])
        .build(tauri::generate_context!())
        .expect("error while building Portfolio Local Orkestra Coder");

    app.run(|app_handle, event| match event {
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Reopen {
            has_visible_windows,
            ..
        } => {
            if !has_visible_windows {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
        }
        tauri::RunEvent::Exit => {
            if let Some(st) = app_handle.try_state::<AppState>() {
                let mcp = st.mcp.clone();
                tauri::async_runtime::block_on(async move {
                    mcp.shutdown_all().await;
                });
            }
        }
        _ => {}
    });
}
