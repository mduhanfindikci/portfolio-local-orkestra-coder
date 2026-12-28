use serde::{Deserialize, Serialize};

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
    ChatDelta {
        run_id: String,
        delta: String,
    },
    ArtifactReady {
        run_id: String,
        artifact: VibecoderArtifact,
    },
    VoiceSpoken {
        run_id: String,
        text: String,
    },
    RunFinished {
        run_id: String,
        elapsed_ms: u64,
        cancelled: bool,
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
    pub label: String,
}
