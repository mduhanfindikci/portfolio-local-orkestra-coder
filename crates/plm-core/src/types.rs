use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "UPPERCASE")]
pub enum Lane {
    Plan,
    Think,
    Build,
    Verify,
    Voice,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum RunStrategy {
    Auto,
    Fast,
    DeepSwarm,
    Vibecoder,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ExecutionMode {
    #[default]
    Approved,
    WorkspaceAutonomous,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StageModelConfig {
    #[serde(default)]
    pub planner: Option<String>,
    #[serde(default)]
    pub critic: Option<String>,
    #[serde(default)]
    pub builder: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeInfo {
    pub id: String,
    pub name: String,
    pub command: String,
    pub category: String, // "ollama" | "cli" | "voice"
    pub version: String,
    pub status: String, // "READY" | "OFFLINE"
    pub capabilities: Vec<String>,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemSnapshot {
    pub runtimes: Vec<RuntimeInfo>,
    pub ollama_models: Vec<String>,
    pub ollama_online: bool,
    pub workspace_path: String,
    pub cpu_cores: usize,
    pub memory_gb: u64,
    pub arch: String,
    pub os_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatHistoryItem {
    pub role: String, // "user" | "assistant"
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunRequest {
    pub run_id: String,
    pub prompt: String,
    pub lang: String, // "en" | "tr"
    pub strategy: RunStrategy,
    pub profession_name: String,
    pub profession_role_prompt: String,
    pub preferred_model: Option<String>,
    pub voice_enabled: bool,
    pub workspace_path: Option<String>,
    pub history: Vec<ChatHistoryItem>,
    #[serde(default)]
    pub stage_models: StageModelConfig,
    #[serde(default)]
    pub execution_mode: ExecutionMode,
    #[serde(default)]
    pub attached_files: Vec<String>,
    #[serde(default)]
    pub max_turns: Option<u8>,
    #[serde(default)]
    pub auto_build_check_confirmed: bool,
    #[serde(default)]
    pub enabled_mcp_servers: Vec<String>,
    #[serde(default)]
    pub context_window: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainStepStatus {
    pub id: String,
    pub lane: Lane,
    pub title: String,
    pub model: String,
    pub status: String, // "RUNNING" | "DONE" | "ERROR" | "SKIPPED"
    pub summary: String,
    pub detail: String,
    pub elapsed_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VibecoderArtifact {
    pub id: String,
    pub title: String,
    pub language: String,
    pub file_path: Option<String>,
    pub content: String,
    pub preview_html: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchApplyItem {
    pub rel_path: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDiffPreview {
    pub rel_path: String,
    pub existed_before: bool,
    pub added_lines: usize,
    pub removed_lines: usize,
    pub truncated: bool,
    pub unified_diff: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectEnvironment {
    pub kind: String, // "unity" | "rust" | "node" | "generic"
    pub unity_version: Option<String>,
    pub installed_apps: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatusSummary {
    pub is_repo: bool,
    pub branch: Option<String>,
    #[serde(default)]
    pub detached: bool,
    pub dirty_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpServerConfig {
    pub id: String,
    pub name: String,
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub env: HashMap<String, String>,
    #[serde(default)]
    pub auto_approved_tools: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpToolInfo {
    pub name: String,
    pub description: String,
    pub input_schema: serde_json::Value,
    #[serde(default)]
    pub read_only_hint: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpServerStatus {
    pub id: String,
    pub name: String,
    pub status: String, // "CONNECTED" | "DISCONNECTED" | "ERROR"
    pub tools: Vec<McpToolInfo>,
    pub last_error: Option<String>,
    #[serde(default)]
    pub stderr_tail: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpToolCallResult {
    pub server_id: String,
    pub tool_name: String,
    pub is_error: bool,
    pub output: String,
    pub truncated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum EngineEvent {
    RunStarted {
        run_id: String,
        resolved_strategy: String,
        primary_model: String,
    },
    BrainStep {
        run_id: String,
        step: BrainStepStatus,
    },
    BrainLog {
        run_id: String,
        lane: Lane,
        ts: String,
        text: String,
    },
    AgentHandoff {
        run_id: String,
        from_lane: Lane,
        to_lane: Lane,
        turn: u8,
        summary: String,
    },
    ChatDelta {
        run_id: String,
        delta: String,
    },
    ArtifactReady {
        run_id: String,
        artifact: VibecoderArtifact,
    },
    BatchApplied {
        run_id: String,
        batch_id: String,
        files: Vec<String>,
    },
    McpToolProposed {
        run_id: String,
        call_id: String,
        server_id: String,
        tool_name: String,
        arguments_json: String,
    },
    McpToolResult {
        run_id: String,
        call_id: String,
        server_id: String,
        tool_name: String,
        is_error: bool,
        output: String,
    },
    VoiceSpoken {
        run_id: String,
        text: String,
    },
    RunFinished {
        run_id: String,
        elapsed_ms: u64,
        cancelled: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        eval_tokens: Option<u64>,
        #[serde(skip_serializing_if = "Option::is_none")]
        tokens_per_sec: Option<f32>,
    },
    RunError {
        run_id: String,
        message: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectVerificationResult {
    pub command_display: String,
    pub exit_code: i32,
    pub passed: bool,
    pub elapsed_ms: u64,
    pub output: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFileEntry {
    pub rel_path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckpointRecord {
    pub id: String,
    pub created_at: String,
    pub file_path: String,
    pub workspace_path: String,
    pub existed_before: bool,
    #[serde(default)]
    pub backup_sha256: Option<String>,
    #[serde(default)]
    pub batch_id: Option<String>,
    pub label: String,
}
