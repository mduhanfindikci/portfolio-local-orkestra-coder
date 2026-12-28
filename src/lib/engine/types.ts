export type Lane = "PLAN" | "THINK" | "BUILD" | "VERIFY" | "VOICE";

export type OrchestrationMode = "PARALLEL" | "PIPELINE" | "ARENA" | "RELAY";

export type PermissionMode =
  | "READ_ONLY"
  | "WORKTREE_WRITE"
  | "FULL_WRITE"
  | "AUDIO_OUT";

export type ViewportMode = "MATRIX" | "PATCHBAY" | "ARTIFACT" | "TIMELINE";

export type RuntimeStatus = "READY" | "BUSY" | "OFFLINE" | "DEMO";

export type AgentStatus = "IDLE" | "RUNNING" | "PAUSED" | "DONE" | "ERROR";

export type LineKind =
  | "sys"
  | "info"
  | "thought"
  | "tool"
  | "diff_add"
  | "diff_del"
  | "diff_hunk"
  | "warn"
  | "err"
  | "pipe_in"
  | "pipe_out"
  | "voice"
  | "stdin"
  | "ok";

export interface LocalRuntime {
  id: string;
  name: string;
  command: string;
  category: "cli" | "ollama" | "tts" | "custom";
  version: string;
  status: RuntimeStatus;
  latencyMs?: number;
  note: string;
}

export interface TerminalLine {
  id: string;
  ts: string;
  kind: LineKind;
  text: string;
}

export interface AgentArtifact {
  title: string;
  format: "diff" | "markdown" | "sql" | "script" | "table" | "checklist";
  filePath?: string;
  content: string;
  stats?: {
    added?: number;
    removed?: number;
    score?: number;
  };
}

export interface MicroAgent {
  id: string;
  code: string; // e.g. "01", "02"
  name: string; // e.g. "game-director"
  title: string; // e.g. "Game Director & Level"
  lane: Lane;
  laneAlias?: string; // e.g. "CODE", "SENARYO", "TASLAK"
  runtimeId: string;
  permission: PermissionMode;
  scope: string;
  systemPrompt: string;
  status: AgentStatus;
  pid: number;
  tokens: number;
  elapsedMs: number;
  autoMaster: boolean;
  autoVoice: boolean;
  pipeTo: string[]; // target agent IDs
  incomingFrom: string[];
  lines: TerminalLine[];
  artifact?: AgentArtifact;
  lockedFiles?: string[];
}

export interface MasterBlock {
  id: string;
  seq: number;
  ts: string;
  agentId: string;
  agentCode: string;
  agentName: string;
  lane: Lane;
  title: string;
  summary: string;
  content: string;
  pipedFrom?: string;
  pipedTo: string[];
  pinned?: boolean;
}

export interface TimelineSegment {
  id: string;
  agentId: string;
  agentCode: string;
  agentName: string;
  lane: Lane;
  label: string;
  startMs: number;
  durationMs: number;
  kind: "plan" | "think" | "build" | "pipe" | "verify" | "voice";
}

export type SectorId =
  | "software"
  | "data"
  | "media"
  | "design"
  | "writing"
  | "marketing"
  | "finance"
  | "education_law"
  | "health"
  | "industry";

export interface SectorMeta {
  id: SectorId;
  name: string;
  shortName: string;
  buildAlias: string;
  artifactFormat: AgentArtifact["format"];
  sampleTask: string;
  professions: string[];
}

export interface ProfessionEntry {
  id: string;
  name: string;
  sectorId: SectorId;
  sectorName: string;
  buildAlias: string;
}

export interface RecipeAgentSpec {
  id: string;
  code: string;
  name: string;
  title: string;
  lane: Lane;
  laneAlias?: string;
  runtimeId: string;
  permission: PermissionMode;
  scope: string;
  systemPrompt: string;
  pipeTo: string[];
  autoMaster: boolean;
  autoVoice: boolean;
}

export interface SwarmRecipe {
  id: string;
  code: string;
  name: string;
  sectorId: SectorId | "cross";
  sectorLabel: string;
  flagship?: boolean;
  mode: OrchestrationMode;
  maxHops: number;
  defaultPrompt: string;
  deliverableSummary: string;
  agents: RecipeAgentSpec[];
}

export interface SystemTelemetry {
  cpuPct: number;
  vramPct: number;
  ramPct: number;
  tokPerSec: number;
  mode: "LOCAL_RUNTIME" | "CLOUD_DEMO";
  workspacePath: string;
  gitBranch: string;
  gitDirty: boolean;
}

export interface VoiceQueueItem {
  id: string;
  sourceCode: string;
  sourceName: string;
  lane: Lane;
  text: string;
  priority: "ALERT" | "DEBATE" | "SUMMARY";
  ts: string;
}

export const LANE_META: Record<
  Lane,
  { label: string; colorVar: string; hex: string; short: string }
> = {
  PLAN: {
    label: "PLAN",
    colorVar: "var(--lane-plan)",
    hex: "#E5A93C",
    short: "PLN",
  },
  THINK: {
    label: "THINK",
    colorVar: "var(--lane-think)",
    hex: "#58B4D1",
    short: "THK",
  },
  BUILD: {
    label: "BUILD",
    colorVar: "var(--lane-build)",
    hex: "#4ADE80",
    short: "BLD",
  },
  VERIFY: {
    label: "VERIFY",
    colorVar: "var(--lane-verify)",
    hex: "#94D2BD",
    short: "VRF",
  },
  VOICE: {
    label: "VOICE",
    colorVar: "var(--lane-voice)",
    hex: "#F08C4B",
    short: "VOC",
  },
};
