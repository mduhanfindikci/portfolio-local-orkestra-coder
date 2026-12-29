export type Lane = "PLAN" | "THINK" | "BUILD" | "VERIFY" | "VOICE";

export type RunStrategy = "auto" | "fast" | "deep_swarm" | "vibecoder";

export type ExecutionMode = "approved" | "workspace_autonomous";

export interface StageModelConfig {
  planner?: string | null;
  critic?: string | null;
  builder?: string | null;
}

export interface RuntimeInfo {
  id: string;
  name: string;
  command: string;
  category: "ollama" | "cli" | "voice" | string;
  version: string;
  status: "READY" | "OFFLINE" | string;
  capabilities: string[];
  note: string;
}

export interface SystemSnapshot {
  runtimes: RuntimeInfo[];
  ollamaModels: string[];
  ollamaOnline: boolean;
  workspacePath: string;
  cpuCores: number;
  memoryGb: number;
  arch: string;
  osName: string;
}

export interface BrainStepStatus {
  id: string;
  lane: Lane;
  title: string;
  model: string;
  status: "RUNNING" | "DONE" | "ERROR" | "SKIPPED" | string;
  summary: string;
  detail: string;
  elapsedMs: number;
}

export interface BrainLogEntry {
  id: string;
  lane: Lane;
  ts: string;
  text: string;
}

export interface VibecoderArtifact {
  id: string;
  title: string;
  language: string;
  filePath?: string | null;
  content: string;
  previewHtml?: string | null;
}

export interface BatchApplyItem {
  relPath: string;
  content: string;
}

export interface FileDiffPreview {
  relPath: string;
  existedBefore: boolean;
  addedLines: number;
  removedLines: number;
  truncated: boolean;
  unifiedDiff: string;
}

export interface ProjectEnvironment {
  kind: "unity" | "rust" | "node" | "generic" | string;
  unityVersion?: string | null;
  installedApps: string[];
}

export interface GitStatusSummary {
  isRepo: boolean;
  branch?: string | null;
  detached: boolean;
  dirtyCount: number;
}

export interface McpServerConfig {
  id: string;
  name: string;
  command: string;
  args: string[];
  env: Record<string, string>;
  autoApprovedTools: string[];
}

export interface McpToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  readOnlyHint: boolean;
}

export interface McpServerStatus {
  id: string;
  name: string;
  status: string;
  tools: McpToolInfo[];
  lastError?: string | null;
  stderrTail: string[];
}

export interface McpToolCallResult {
  serverId: string;
  toolName: string;
  isError: boolean;
  output: string;
  truncated: boolean;
}

export interface PendingMcpApproval {
  runId: string;
  callId: string;
  serverId: string;
  toolName: string;
  argumentsJson: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  ts: string;
  runId?: string;
  strategyUsed?: string;
  primaryModel?: string;
  streaming?: boolean;
  brainSteps?: BrainStepStatus[];
  brainLogs?: BrainLogEntry[];
  artifacts?: VibecoderArtifact[];
  batchId?: string | null;
  batchFiles?: string[];
  elapsedMs?: number;
  evalTokens?: number;
  tokensPerSec?: number;
}

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  professionId: string;
  professionName: string;
  messages: ChatMessage[];
}

export interface ProjectVerificationResult {
  commandDisplay: string;
  exitCode: number;
  passed: boolean;
  elapsedMs: number;
  output: string;
}

export interface WorkspaceFileEntry {
  relPath: string;
  isDir: boolean;
  sizeBytes: number;
}

export interface CheckpointRecord {
  id: string;
  createdAt: string;
  filePath: string;
  workspacePath: string;
  existedBefore: boolean;
  backupSha256?: string | null;
  batchId?: string | null;
  label: string;
}

export type EngineEvent =
  | {
      type: "run_started";
      run_id: string;
      resolved_strategy: string;
      primary_model: string;
    }
  | {
      type: "brain_step";
      run_id: string;
      step: BrainStepStatus;
    }
  | {
      type: "brain_log";
      run_id: string;
      lane: Lane;
      ts: string;
      text: string;
    }
  | {
      type: "agent_handoff";
      run_id: string;
      from_lane: Lane;
      to_lane: Lane;
      turn: number;
      summary: string;
    }
  | {
      type: "chat_delta";
      run_id: string;
      delta: string;
    }
  | {
      type: "artifact_ready";
      run_id: string;
      artifact: VibecoderArtifact;
    }
  | {
      type: "batch_applied";
      run_id: string;
      batch_id: string;
      files: string[];
    }
  | {
      type: "mcp_tool_proposed";
      run_id: string;
      call_id: string;
      server_id: string;
      tool_name: string;
      arguments_json: string;
    }
  | {
      type: "mcp_tool_result";
      run_id: string;
      call_id: string;
      server_id: string;
      tool_name: string;
      is_error: boolean;
      output: string;
    }
  | {
      type: "voice_spoken";
      run_id: string;
      text: string;
    }
  | {
      type: "run_finished";
      run_id: string;
      elapsed_ms: number;
      cancelled: boolean;
      eval_tokens?: number;
      tokens_per_sec?: number;
    }
  | {
      type: "run_error";
      run_id: string;
      message: string;
    };

export const LANE_COLORS: Record<Lane, string> = {
  PLAN: "#E8B04B",
  THINK: "#5BBCE0",
  BUILD: "#4ADE80",
  VERIFY: "#8FD6BE",
  VOICE: "#F29457",
};
