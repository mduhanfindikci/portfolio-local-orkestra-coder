import { useEffect, useState } from "react";
import { previewFileDiff } from "../lib/bridge";
import { UI_TEXT, type Lang } from "../lib/i18n";
import {
  buildBatchApplyItems,
  injectPreviewSandboxCsp,
  resolvePreviewHtml,
} from "../lib/v4Helpers";
import {
  LANE_COLORS,
  type BatchApplyItem,
  type BrainLogEntry,
  type BrainStepStatus,
  type CheckpointRecord,
  type FileDiffPreview,
  type McpServerConfig,
  type McpServerStatus,
  type McpToolCallResult,
  type PendingMcpApproval,
  type ProjectEnvironment,
  type VibecoderArtifact,
  type WorkspaceFileEntry,
} from "../lib/types";
import { McpAppsPanel } from "./McpAppsPanel";

export { injectPreviewSandboxCsp };

export type VibeSubTab = "preview" | "code" | "files" | "checkpoints";

interface BrainDrawerProps {
  lang: Lang;
  open: boolean;
  activeTab: "brain" | "vibecoder" | "apps";
  onTabChange: (tab: "brain" | "vibecoder" | "apps") => void;
  vibeSubTab: VibeSubTab;
  onVibeSubTabChange: (tab: VibeSubTab) => void;
  onClose: () => void;
  steps: BrainStepStatus[];
  logs: BrainLogEntry[];
  artifacts: VibecoderArtifact[];
  selectedArtifact: VibecoderArtifact | null;
  onSelectArtifact: (a: VibecoderArtifact) => void;
  workspacePath: string;
  onApplyWorkspacePath: (path: string) => Promise<void>;
  onPickWorkspaceFolder: () => Promise<void>;
  workspaceFiles: WorkspaceFileEntry[];
  onRefreshFiles: () => void;
  batchArtifacts: VibecoderArtifact[];
  diffRefreshKey: number;
  checkpoints: CheckpointRecord[];
  onApplyArtifact: (relPath: string, content: string, label: string) => Promise<void>;
  onApplyBatch: (items: BatchApplyItem[], label: string) => Promise<void>;
  onUndoCheckpoint: (id: string) => Promise<void>;
  onUndoBatch: (batchId: string) => Promise<void>;
  onVerifyWorkspace: (confirmed: boolean) => Promise<void>;
  verifyingWorkspace: boolean;
  verifyOutput: string | null;
  pendingMcpApproval: PendingMcpApproval | null;
  onResolveMcpApproval: (approved: boolean) => Promise<void>;
  projectEnv: ProjectEnvironment | null;
  onOpenDesktopApp: (
    appId: "vscode" | "cursor" | "unity" | "finder",
    relPath?: string
  ) => Promise<void>;
  mcpServers: McpServerConfig[];
  mcpStatuses: McpServerStatus[];
  enabledMcpServers: string[];
  onToggleEnabledMcpServer: (serverId: string) => void;
  onSaveMcpServer: (cfg: McpServerConfig) => Promise<void>;
  onDeleteMcpServer: (serverId: string) => Promise<void>;
  onConnectMcpServer: (serverId: string) => Promise<void>;
  onDisconnectMcpServer: (serverId: string) => Promise<void>;
  onCallMcpTool: (
    serverId: string,
    toolName: string,
    argumentsJson: string,
    confirmed: boolean
  ) => Promise<McpToolCallResult>;
}

export function BrainDrawer({
  lang,
  open,
  activeTab,
  onTabChange,
  vibeSubTab,
  onVibeSubTabChange,
  onClose,
  steps,
  logs,
  artifacts,
  selectedArtifact,
  onSelectArtifact,
  workspacePath,
  onApplyWorkspacePath,
  onPickWorkspaceFolder,
  workspaceFiles,
  onRefreshFiles,
  batchArtifacts,
  diffRefreshKey,
  checkpoints,
  onApplyArtifact,
  onApplyBatch,
  onUndoCheckpoint,
  onUndoBatch,
  onVerifyWorkspace,
  verifyingWorkspace,
  verifyOutput,
  pendingMcpApproval,
  onResolveMcpApproval,
  projectEnv,
  onOpenDesktopApp,
  mcpServers,
  mcpStatuses,
  enabledMcpServers,
  onToggleEnabledMcpServer,
  onSaveMcpServer,
  onDeleteMcpServer,
  onConnectMcpServer,
  onDisconnectMcpServer,
  onCallMcpTool,
}: BrainDrawerProps) {
  const t = UI_TEXT[lang];
  const isTr = lang === "tr";
  const [expandedStepId, setExpandedStepId] = useState<string | null>(null);
  const [targetFileInput, setTargetFileInput] = useState<string>("");
  const [lastArtifactId, setLastArtifactId] = useState<string | null>(null);
  const [confirmVerifyOpen, setConfirmVerifyOpen] = useState<boolean>(false);
  const [lastWorkspacePath, setLastWorkspacePath] = useState<string>(workspacePath);
  const [workspaceDraft, setWorkspaceDraft] = useState<string>(workspacePath);
  const [codeViewMode, setCodeViewMode] = useState<"diff" | "edit" | "raw">(
    "diff"
  );
  const [editedContents, setEditedContents] = useState<Record<string, string>>(
    {}
  );
  const [diffPreview, setDiffPreview] = useState<FileDiffPreview | null>(null);
  const [diffError, setDiffError] = useState<string | null>(null);
  const [diffLoading, setDiffLoading] = useState<boolean>(false);
  const [applying, setApplying] = useState<boolean>(false);
  const [undoingKey, setUndoingKey] = useState<string | null>(null);

  const activeArt = selectedArtifact ?? artifacts[0] ?? null;
  if ((activeArt?.id ?? null) !== lastArtifactId) {
    setLastArtifactId(activeArt?.id ?? null);
    setTargetFileInput(activeArt?.filePath ?? "");
  }
  if (workspacePath !== lastWorkspacePath) {
    setLastWorkspacePath(workspacePath);
    setWorkspaceDraft(workspacePath);
    setConfirmVerifyOpen(false);
    setEditedContents({});
  }

  const effectiveContent = activeArt
    ? (editedContents[activeArt.id] ?? activeArt.content)
    : "";
  const isEdited = Boolean(
    activeArt &&
      editedContents[activeArt.id] !== undefined &&
      editedContents[activeArt.id] !== activeArt.content
  );

  const resolvedPath =
    targetFileInput.trim() ||
    activeArt?.filePath ||
    "vibecode-output.html";

  useEffect(() => {
    if (
      !open ||
      activeTab !== "vibecoder" ||
      vibeSubTab !== "code" ||
      !activeArt ||
      !workspacePath
    ) {
      setDiffPreview(null);
      setDiffError(null);
      setDiffLoading(false);
      return;
    }
    let cancelled = false;
    setDiffError(null);
    setDiffLoading(true);
    const timer = window.setTimeout(() => {
      previewFileDiff(workspacePath, resolvedPath, effectiveContent)
        .then((res) => {
          if (!cancelled) {
            setDiffPreview(res);
            setDiffLoading(false);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setDiffPreview(null);
            setDiffError(String(err));
            setDiffLoading(false);
          }
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    activeTab,
    vibeSubTab,
    activeArt,
    workspacePath,
    resolvedPath,
    effectiveContent,
    diffRefreshKey,
  ]);

  if (!open) return null;

  const detectedVerifyCmd = workspaceFiles.some((f) => f.relPath === "Cargo.toml")
    ? "cargo check --workspace"
    : workspaceFiles.some((f) => f.relPath === "package.json")
      ? "npm run build"
      : projectEnv?.kind === "unity"
        ? "dotnet build --nologo"
        : "cargo check --workspace / npm run build";

  // Scope Apply All strictly to the currently inspected message, deduped by filePath (latest wins), preserving any user edits.
  const batchableArtifacts: BatchApplyItem[] = buildBatchApplyItems(
    batchArtifacts,
    editedContents
  );
  const livePreviewHtml = resolvePreviewHtml(activeArt, effectiveContent, isEdited);

  // Scope checkpoints strictly to the active workspace for rollback safety & UI clarity.
  const scopedCheckpoints = workspacePath
    ? checkpoints.filter(
        (c) => !c.workspacePath || c.workspacePath === workspacePath
      )
    : [];

  // Group checkpoints by batchId for 1-click full multi-file rollback.
  const batchIds = Array.from(
    new Set(
      scopedCheckpoints
        .map((c) => c.batchId)
        .filter((b): b is string => Boolean(b))
    )
  );
  const connectedMcpCount = mcpStatuses.filter((s) => s.status === "CONNECTED").length;

  const runApply = async (fn: () => Promise<void>) => {
    if (applying) return;
    setApplying(true);
    try {
      await fn();
    } finally {
      setApplying(false);
    }
  };

  const runUndo = async (key: string, fn: () => Promise<void>) => {
    if (undoingKey) return;
    setUndoingKey(key);
    try {
      await fn();
    } finally {
      setUndoingKey(null);
    }
  };

  return (
    <aside className="flex h-full w-full shrink-0 flex-col border-l border-subtle bg-surface md:w-[440px] xl:w-[490px]">
      {/* Drawer Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-subtle px-3">
        <div className="flex items-center rounded-lg border border-subtle bg-canvas p-0.5 text-[11.5px] font-medium">
          <button
            type="button"
            onClick={() => onTabChange("brain")}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              activeTab === "brain"
                ? "bg-elevated text-lane-think"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            {t.drawerTabs.brain}
          </button>
          <button
            type="button"
            onClick={() => onTabChange("vibecoder")}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              activeTab === "vibecoder"
                ? "bg-elevated text-lane-build"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            {t.drawerTabs.vibecoder}
            {artifacts.length > 0 ? ` (${artifacts.length})` : ""}
          </button>
          <button
            type="button"
            onClick={() => onTabChange("apps")}
            className={`rounded-md px-2.5 py-1 transition-colors ${
              activeTab === "apps"
                ? "bg-elevated text-lane-plan"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            {isTr ? "Uygulamalar & MCP" : "Apps & MCP"}
            {connectedMcpCount > 0 ? ` (${connectedMcpCount})` : ""}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-subtle bg-canvas px-2 py-1 text-[11.5px] text-ink-secondary hover:border-strong hover:text-ink-primary"
        >
          {t.hideBrain}
        </button>
      </div>

      {/* Mid-Run MCP Tool Approval Gate Banner */}
      {pendingMcpApproval && (
        <div
          role="alertdialog"
          aria-label={
            isTr
              ? "Ajan MCP Aracı Onayı"
              : "Agent MCP Tool Approval"
          }
          className="shrink-0 space-y-2 border-b border-lane-plan/60 bg-lane-plan/15 p-3 text-[11.5px]"
        >
          <div className="font-semibold text-lane-plan">
            {isTr
              ? "⚠ Ajan MCP Aracı Çalıştırmak İstiyor"
              : "⚠ Agent Requests MCP Tool Call"}
          </div>
          <div className="font-mono text-[11px] text-ink-primary">
            {pendingMcpApproval.serverId} → {pendingMcpApproval.toolName}
          </div>
          <pre className="max-h-24 overflow-auto rounded border border-subtle bg-input p-2 font-mono text-[10.5px] text-ink-secondary">
            {pendingMcpApproval.argumentsJson}
          </pre>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => void onResolveMcpApproval(false)}
              className="rounded-md border border-subtle bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-strong"
            >
              {isTr ? "Reddet" : "Reject"}
            </button>
            <button
              type="button"
              onClick={() => void onResolveMcpApproval(true)}
              className="rounded-md bg-lane-build px-3 py-1 text-[11px] font-semibold text-canvas hover:opacity-90"
            >
              {isTr ? "Onayla ve Çalıştır" : "Approve & Run"}
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: SEQUENTIAL AGENT PIPELINE */}
      {activeTab === "brain" && (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5">
          <div>
            <div className="mb-2 text-[11.5px] font-semibold text-ink-secondary">
              {t.flowTitle}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-subtle bg-canvas p-2.5 text-[11.5px]">
              {(["PLAN", "THINK", "BUILD", "VERIFY", "VOICE"] as const).map(
                (lane, idx) => {
                  const matched = steps.find((s) => s.lane === lane);
                  const color = LANE_COLORS[lane];
                  const running = matched?.status === "RUNNING";
                  const done = matched?.status === "DONE";
                  return (
                    <div key={lane} className="flex items-center gap-1.5">
                      <span
                        style={{
                          borderColor: running || done ? `${color}80` : undefined,
                          color: running || done ? color : undefined,
                          backgroundColor: running
                            ? `${color}20`
                            : done
                              ? `${color}12`
                              : undefined,
                        }}
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-1 font-medium ${
                          running || done
                            ? ""
                            : "border-subtle bg-surface text-ink-muted"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            running ? "brain-pulse" : ""
                          }`}
                          style={{
                            backgroundColor: running || done ? color : "#4b5563",
                          }}
                        />
                        <span>{t.lanes[lane]}</span>
                      </span>
                      {idx < 4 && <span className="text-ink-muted">→</span>}
                    </div>
                  );
                }
              )}
            </div>
          </div>

          {steps.length === 0 ? (
            <div className="rounded-xl border border-subtle bg-canvas p-5 text-center text-[12.5px] leading-relaxed text-ink-secondary">
              {t.brainEmpty}
            </div>
          ) : (
            <div className="space-y-2.5">
              {steps.map((step) => {
                const color = LANE_COLORS[step.lane];
                const isOpen =
                  expandedStepId === step.id || step.status === "RUNNING";
                return (
                  <div
                    key={step.id}
                    className="overflow-hidden rounded-xl border border-subtle bg-canvas"
                    style={{ borderLeft: `3px solid ${color}` }}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedStepId(isOpen ? null : step.id)}
                      className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left hover:bg-elevated/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-mono text-[10.5px] font-semibold"
                            style={{ color }}
                          >
                            {t.lanes[step.lane]}
                          </span>
                          <span className="text-[13px] font-semibold text-ink-primary">
                            {step.title}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[12px] text-ink-secondary">
                          {step.summary}
                        </p>
                      </div>

                      <div className="shrink-0 text-right font-mono text-[10.5px] text-ink-muted tabular-nums">
                        <div
                          className={
                            step.status === "RUNNING"
                              ? "text-lane-plan"
                              : step.status === "DONE"
                                ? "text-lane-build"
                                : "text-lane-err"
                          }
                        >
                          {step.status === "RUNNING"
                            ? "..."
                            : `${(step.elapsedMs / 1000).toFixed(1)}s`}
                        </div>
                        <div className="mt-0.5 text-[10px]">{step.model}</div>
                      </div>
                    </button>

                    {isOpen && step.detail && (
                      <div className="border-t border-subtle bg-input px-3 py-2.5 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink-secondary">
                        {step.detail}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {logs.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11.5px] font-semibold text-ink-secondary">
                {t.activityLog}
              </div>
              <div className="space-y-1 rounded-xl border border-subtle bg-input p-2.5 font-mono text-[11px]">
                {logs.map((lg) => (
                  <div key={lg.id} className="flex gap-2">
                    <span className="shrink-0 text-ink-muted">{lg.ts}</span>
                    <span
                      className="shrink-0 font-semibold"
                      style={{ color: LANE_COLORS[lg.lane] }}
                    >
                      [{lg.lane}]
                    </span>
                    <span className="text-ink-secondary">{lg.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: VIBECODER, UNIFIED DIFF & SHA-256 ROLLBACK */}
      {activeTab === "vibecoder" && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center gap-1 border-b border-subtle bg-canvas px-3 py-2 text-[11.5px]">
            {(["preview", "code", "files", "checkpoints"] as const).map(
              (sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => onVibeSubTabChange(sub)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    vibeSubTab === sub
                      ? "bg-elevated text-ink-primary"
                      : "text-ink-muted hover:text-ink-primary"
                  }`}
                >
                  {t.vibeTabs[sub]}
                  {sub === "checkpoints" && scopedCheckpoints.length > 0
                    ? ` (${scopedCheckpoints.length})`
                    : ""}
                </button>
              )
            )}
          </div>

          {/* Live Preview Sub-tab */}
          {vibeSubTab === "preview" && (
            <div className="flex min-h-0 flex-1 flex-col">
              {artifacts.length > 1 && (
                <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-subtle bg-surface px-3 py-1.5">
                  {artifacts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onSelectArtifact(a)}
                      className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                        activeArt?.id === a.id
                          ? "border-lane-build bg-lane-build/15 text-lane-build"
                          : "border-subtle bg-canvas text-ink-secondary"
                      }`}
                    >
                      {a.title}
                    </button>
                  ))}
                </div>
              )}

              {livePreviewHtml ? (
                <iframe
                  title="Vibecoder Live Preview"
                  srcDoc={injectPreviewSandboxCsp(livePreviewHtml)}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  className="min-h-0 w-full flex-1 bg-canvas"
                />
              ) : (
                <div className="flex flex-1 items-center justify-center p-6 text-center text-[13px] leading-relaxed text-ink-secondary">
                  {t.noPreview}
                </div>
              )}
            </div>
          )}

          {/* Code, Unified Diff & Batch Apply Sub-tab */}
          {vibeSubTab === "code" && (
            <div className="flex min-h-0 flex-1 flex-col">
              {activeArt ? (
                <>
                  {artifacts.length > 1 && (
                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-subtle bg-surface px-3 py-1.5">
                      <div className="flex gap-1.5 overflow-x-auto">
                        {artifacts.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => onSelectArtifact(a)}
                            className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                              activeArt.id === a.id
                                ? "border-lane-build bg-lane-build/15 text-lane-build"
                                : "border-subtle bg-canvas text-ink-secondary"
                            }`}
                          >
                            {a.title}
                          </button>
                        ))}
                      </div>
                      {batchableArtifacts.length > 1 && (
                        <button
                          type="button"
                          disabled={applying}
                          onClick={() => {
                            if (!workspacePath) {
                              void onPickWorkspaceFolder();
                              return;
                            }
                            void runApply(() =>
                              onApplyBatch(
                                batchableArtifacts,
                                isTr
                                  ? `Toplu (${batchableArtifacts.length} dosya)`
                                  : `Batch (${batchableArtifacts.length} files)`
                              )
                            );
                          }}
                          className="shrink-0 rounded-md border border-lane-plan/70 bg-lane-plan/15 px-2.5 py-1 text-[11px] font-semibold text-lane-plan hover:bg-lane-plan/25 disabled:opacity-40"
                        >
                          {applying
                            ? isTr
                              ? "Uygulanıyor..."
                              : "Applying..."
                            : !workspacePath
                              ? isTr
                                ? "Klasör Seç (⌘O)"
                                : "Select Folder (⌘O)"
                              : isTr
                                ? `Tümünü Uygula (${batchableArtifacts.length})`
                                : `Apply All (${batchableArtifacts.length})`}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="shrink-0 space-y-2 border-b border-subtle bg-canvas p-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-ink-muted">
                      <span className="truncate">
                        {t.workspaceFolder}:{" "}
                        <span className="font-mono text-ink-secondary">
                          {workspacePath || (isTr ? "(Seçilmedi)" : "(None)")}
                        </span>
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setCodeViewMode("diff")}
                          className={`rounded px-2 py-0.5 font-mono text-[10.5px] ${
                            codeViewMode === "diff"
                              ? "bg-elevated text-lane-build"
                              : "text-ink-muted hover:text-ink-primary"
                          }`}
                        >
                          Diff
                        </button>
                        <button
                          type="button"
                          onClick={() => setCodeViewMode("edit")}
                          className={`rounded px-2 py-0.5 font-mono text-[10.5px] ${
                            codeViewMode === "edit"
                              ? "bg-elevated text-lane-plan"
                              : "text-ink-muted hover:text-ink-primary"
                          }`}
                        >
                          {isTr ? "Düzenle" : "Edit"}
                          {isEdited ? " •" : ""}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCodeViewMode("raw")}
                          className={`rounded px-2 py-0.5 font-mono text-[10.5px] ${
                            codeViewMode === "raw"
                              ? "bg-elevated text-ink-primary"
                              : "text-ink-muted hover:text-ink-primary"
                          }`}
                        >
                          {isTr ? "Ham" : "Raw"}
                        </button>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={targetFileInput}
                        onChange={(e) => setTargetFileInput(e.target.value)}
                        placeholder={activeArt.filePath ?? "vibecode-output.html"}
                        className="min-w-0 flex-1 rounded-md border border-subtle bg-input px-2.5 py-1.5 font-mono text-[12px] text-ink-primary focus:border-lane-plan focus:outline-none"
                      />
                      {workspacePath ? (
                        <button
                          type="button"
                          disabled={applying}
                          onClick={() =>
                            void runApply(() =>
                              onApplyArtifact(
                                resolvedPath,
                                effectiveContent,
                                `Vibecoder: ${activeArt.title}`
                              )
                            )
                          }
                          className="shrink-0 rounded-md bg-lane-build px-3 py-1.5 text-[11.5px] font-semibold text-canvas hover:opacity-90 disabled:opacity-40"
                        >
                          {applying
                            ? isTr
                              ? "Kaydediliyor..."
                              : "Saving..."
                            : t.applyBtn}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onPickWorkspaceFolder()}
                          className="shrink-0 rounded-md bg-lane-plan px-3 py-1.5 text-[11.5px] font-semibold text-canvas hover:opacity-90"
                        >
                          {isTr ? "Klasör Seç (⌘O)" : "Select Folder (⌘O)"}
                        </button>
                      )}
                    </div>

                    {(diffLoading || diffPreview || isEdited) && (
                      <div className="flex items-center justify-between font-mono text-[10.5px]">
                        <span className="text-ink-muted">
                          {diffLoading
                            ? isTr
                              ? "Diff güncelleniyor..."
                              : "Updating diff..."
                            : diffPreview
                              ? diffPreview.existedBefore
                                ? isTr
                                  ? "Mevcut dosya güncellenecek"
                                  : "Updating existing file"
                                : isTr
                                  ? "Yeni dosya oluşturulacak"
                                  : "Creating new file"
                              : isTr
                                ? "Yerel taslak düzenlendi"
                                : "Local draft edited"}
                          {!diffLoading && isEdited && diffPreview
                            ? isTr
                              ? " · Düzenlendi"
                              : " · Edited"
                            : ""}
                        </span>
                        <div className="flex items-center gap-2">
                          {isEdited && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditedContents((prev) => {
                                  const next = { ...prev };
                                  delete next[activeArt.id];
                                  return next;
                                })
                              }
                              className="text-lane-think hover:underline"
                            >
                              {isTr ? "Sıfırla" : "Reset"}
                            </button>
                          )}
                          {diffPreview && (
                            <span>
                              <span className="text-lane-build">
                                +{diffPreview.addedLines}
                              </span>{" "}
                              <span className="text-lane-err">
                                -{diffPreview.removedLines}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                    {diffPreview?.truncated && (
                      <div className="rounded-md border border-lane-plan/50 bg-lane-plan/10 px-2.5 py-1 text-[10.5px] text-lane-plan">
                        {isTr
                          ? "⚠ Büyük dosya nedeniyle diff çıktısı kırpıldı. Uygulamadan önce Düzenle / Ham görünümünü inceleyin."
                          : "⚠ Diff preview was truncated for a large file. Review the full content in Edit / Raw before applying."}
                      </div>
                    )}
                    {diffError && (
                      <div className="text-[11px] text-lane-err">{diffError}</div>
                    )}
                  </div>

                  {codeViewMode === "edit" ? (
                    <textarea
                      value={effectiveContent}
                      onChange={(e) =>
                        setEditedContents((prev) => ({
                          ...prev,
                          [activeArt.id]: e.target.value,
                        }))
                      }
                      spellCheck={false}
                      className="min-h-0 flex-1 resize-none bg-input p-3.5 font-mono text-[12px] leading-relaxed text-ink-primary focus:outline-none"
                    />
                  ) : codeViewMode === "diff" ? (
                    diffPreview ? (
                      diffPreview.unifiedDiff.trim() === "" ? (
                        <div className="flex min-h-0 flex-1 items-center justify-center bg-input p-6 text-center font-mono text-[12px] text-ink-muted">
                          {isTr
                            ? "Değişiklik yok — içerik diskteki dosya ile aynı."
                            : "No changes — content matches the file on disk."}
                        </div>
                      ) : (
                        <pre className="min-h-0 flex-1 overflow-auto bg-input p-3 font-mono text-[11.5px] leading-relaxed">
                          {diffPreview.unifiedDiff.split("\n").map((line, i) => {
                            const cls =
                              line.startsWith("+++ ") || line.startsWith("--- ")
                                ? "text-ink-muted font-semibold block px-1"
                                : line.startsWith("+")
                                  ? "text-lane-build bg-lane-build/10 block px-1"
                                  : line.startsWith("-")
                                    ? "text-lane-err bg-lane-err/10 block px-1"
                                    : line.startsWith("@@")
                                      ? "text-lane-think block px-1"
                                      : "text-ink-secondary block px-1";
                            return (
                              <span key={i} className={cls}>
                                {line}
                              </span>
                            );
                          })}
                        </pre>
                      )
                    ) : diffLoading ? (
                      <div className="flex min-h-0 flex-1 items-center justify-center bg-input p-6 text-center font-mono text-[12px] text-ink-muted">
                        {isTr
                          ? "Birleşik fark hesaplanıyor..."
                          : "Computing unified diff..."}
                      </div>
                    ) : diffError ? (
                      <div className="flex min-h-0 flex-1 items-center justify-center bg-input p-6 text-center text-[12px] text-lane-err">
                        {diffError}
                      </div>
                    ) : (
                      <div className="flex min-h-0 flex-1 items-center justify-center bg-input p-6 text-center text-[12.5px] text-ink-secondary">
                        {isTr
                          ? "Diskteki dosyaya göre farkı görmek için bir çalışma klasörü seçin (⌘O) veya Ham / Düzenle sekmesine geçin."
                          : "Select a workspace folder (⌘O) to preview unified diff against disk, or switch to Edit / Raw."}
                      </div>
                    )
                  ) : (
                    <pre className="min-h-0 flex-1 overflow-auto bg-input p-3.5 font-mono text-[12px] leading-relaxed text-ink-primary">
                      <code>{effectiveContent}</code>
                    </pre>
                  )}
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center p-6 text-center text-[13px] text-ink-secondary">
                  {t.noPreview}
                </div>
              )}
            </div>
          )}

          {/* Project Files & Confirmed Build Check Sub-tab */}
          {vibeSubTab === "files" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 items-center gap-1.5 border-b border-subtle bg-canvas p-2.5">
                <input
                  type="text"
                  value={workspaceDraft}
                  onChange={(e) => setWorkspaceDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                    if (e.key === "Enter") {
                      const trimmed = workspaceDraft.trim();
                      if (!trimmed) {
                        setWorkspaceDraft(workspacePath);
                        return;
                      }
                      void onApplyWorkspacePath(trimmed);
                    }
                  }}
                  className="min-w-0 flex-1 rounded-md border border-subtle bg-input px-2 py-1.5 font-mono text-[11px] text-ink-primary focus:border-lane-plan focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void onPickWorkspaceFolder()}
                  className="shrink-0 rounded-md border border-subtle bg-elevated px-2 py-1.5 text-[11px] text-ink-primary hover:border-strong"
                  title={isTr ? "Finder'dan klasör seç" : "Choose folder in Finder"}
                >
                  {isTr ? "Klasör" : "Browse"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (workspaceDraft.trim() && workspaceDraft !== workspacePath) {
                      void onApplyWorkspacePath(workspaceDraft);
                    } else {
                      onRefreshFiles();
                    }
                  }}
                  className="shrink-0 rounded-md border border-subtle bg-elevated px-2 py-1.5 text-[11px] text-ink-primary hover:border-strong"
                >
                  {workspaceDraft !== workspacePath
                    ? isTr
                      ? "Yetkilendir"
                      : "Authorize"
                    : t.rescan}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!workspacePath) {
                      void onPickWorkspaceFolder();
                      return;
                    }
                    setConfirmVerifyOpen(true);
                  }}
                  disabled={verifyingWorkspace || !workspacePath}
                  title={
                    !workspacePath
                      ? isTr
                        ? "Derleme Kontrolü için önce klasör seçin (⌘O)"
                        : "Select a workspace folder first (⌘O)"
                      : undefined
                  }
                  className="shrink-0 rounded-md border border-lane-build/60 bg-lane-build/10 px-2 py-1.5 text-[11px] font-medium text-lane-build hover:bg-lane-build/20 disabled:opacity-50"
                >
                  {verifyingWorkspace
                    ? isTr
                      ? "Kontrol..."
                      : "Checking..."
                    : isTr
                      ? "Derleme Kontrolü"
                      : "Build Check"}
                </button>
              </div>
              {confirmVerifyOpen && (
                <div
                  role="alertdialog"
                  aria-label={
                    isTr
                      ? "Kod Çalıştırma Onayı"
                      : "Confirm Build Script Execution"
                  }
                  className="shrink-0 space-y-2 border-b border-lane-plan/50 bg-lane-plan/10 p-3 text-[11.5px] leading-relaxed text-ink-primary"
                >
                  <div className="font-semibold text-lane-plan">
                    {isTr
                      ? "⚠ Kod Çalıştırma Onayı Gerekli"
                      : "⚠ Code Execution Confirmation Required"}
                  </div>
                  <p className="text-ink-secondary">
                    {isTr
                      ? "Bu işlem aktif klasörde yerel derleme betiklerini (build.rs, proc-macro, package.json veya dotnet) kullanıcı yetkilerinizle çalıştırır; yapay zekânın yeni yazdığı kodlar da buna dahildir. Çalıştırmadan önce değişen dosyaları inceleyin."
                      : "This executes local project build scripts (build.rs, proc-macros, package.json, or dotnet) with your user privileges, including code just written by an AI model. Review modified files before proceeding."}
                  </p>
                  <div className="rounded-md border border-subtle bg-input px-2.5 py-1.5 font-mono text-[11px] text-ink-secondary">
                    <div>
                      <span className="text-ink-muted">cwd:</span>{" "}
                      {workspacePath || "(none)"}
                    </div>
                    <div>
                      <span className="text-ink-muted">cmd:</span>{" "}
                      {detectedVerifyCmd}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setConfirmVerifyOpen(false)}
                      className="rounded-md border border-subtle bg-canvas px-2.5 py-1 text-[11.5px] font-medium text-ink-secondary hover:border-strong hover:text-ink-primary"
                    >
                      {isTr ? "İptal" : "Cancel"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmVerifyOpen(false);
                        void onVerifyWorkspace(true);
                      }}
                      className="rounded-md bg-lane-plan px-3 py-1 text-[11.5px] font-semibold text-canvas hover:opacity-90"
                    >
                      {isTr
                        ? "Dosyaları İnceledim — Çalıştır"
                        : "I Reviewed Files — Run"}
                    </button>
                  </div>
                </div>
              )}
              {verifyOutput && (
                <pre className="max-h-40 shrink-0 overflow-auto border-b border-subtle bg-input p-2.5 font-mono text-[11px] leading-relaxed text-ink-secondary">
                  {verifyOutput}
                </pre>
              )}
              <div className="min-h-0 flex-1 divide-y divide-subtle/60 overflow-y-auto p-2 font-mono text-[11.5px]">
                {workspaceFiles.map((f) => (
                  <div
                    key={f.relPath}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 text-ink-secondary hover:bg-elevated/40"
                  >
                    <span className="truncate">
                      {f.isDir ? "▸ " : "  "}
                      <span
                        className={f.isDir ? "text-lane-plan" : "text-ink-primary"}
                      >
                        {f.relPath}
                      </span>
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      {!f.isDir && (
                        <>
                          <button
                            type="button"
                            onClick={() => void onOpenDesktopApp("vscode", f.relPath)}
                            className="rounded border border-subtle px-1.5 py-0.5 text-[10px] text-ink-muted hover:border-lane-think hover:text-lane-think"
                            title="VS Code"
                          >
                            Code
                          </button>
                          <span className="text-[10px] text-ink-muted">
                            {(f.sizeBytes / 1024).toFixed(1)} KB
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Auto-Checkpoint & Batch Rollback Shield Sub-tab */}
          {vibeSubTab === "checkpoints" && (
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
              {batchIds.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-lane-plan/40 bg-lane-plan/10 p-2.5">
                  <div className="text-[11px] font-semibold text-lane-plan">
                    {isTr
                      ? "Çoklu Dosya Grupları (Tek Tıkla Geri Al)"
                      : "Multi-File Batches (1-Click Full Rollback)"}
                  </div>
                  {batchIds.map((bid) => {
                    const count = scopedCheckpoints.filter((c) => c.batchId === bid).length;
                    return (
                      <div
                        key={bid}
                        className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="font-mono text-ink-primary">
                          {bid} ({count} {isTr ? "dosya" : "file(s)"})
                        </span>
                        <button
                          type="button"
                          disabled={undoingKey !== null}
                          onClick={() =>
                            void runUndo(`batch:${bid}`, () => onUndoBatch(bid))
                          }
                          className="rounded-md border border-lane-plan/70 bg-lane-plan/15 px-2 py-0.5 text-[10.5px] font-semibold text-lane-plan hover:bg-lane-plan/25 disabled:opacity-40"
                        >
                          {undoingKey === `batch:${bid}`
                            ? "..."
                            : isTr
                              ? "Grubu Geri Al"
                              : "Rollback Batch"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {scopedCheckpoints.length === 0 ? (
                <div className="rounded-xl border border-subtle bg-canvas p-5 text-center text-[12.5px] leading-relaxed text-ink-secondary">
                  {t.noCheckpoints}
                </div>
              ) : (
                scopedCheckpoints.map((cp) => (
                  <div
                    key={cp.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-canvas p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="text-lane-build">{cp.id}</span>
                        {cp.batchId && (
                          <span className="rounded bg-elevated px-1 text-[9.5px] text-lane-plan">
                            {cp.batchId}
                          </span>
                        )}
                        <span className="text-ink-muted">{cp.createdAt}</span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[12px] font-medium text-ink-primary">
                        {cp.filePath}
                      </div>
                      <div className="truncate text-[11px] text-ink-muted">
                        {cp.label}
                      </div>
                    </div>
                    {cp.batchId ? (
                      <button
                        type="button"
                        disabled={undoingKey !== null}
                        onClick={() =>
                          void runUndo(`batch:${cp.batchId!}`, () =>
                            onUndoBatch(cp.batchId!)
                          )
                        }
                        className="shrink-0 rounded-md border border-lane-plan/60 bg-lane-plan/10 px-2.5 py-1 text-[10.5px] font-semibold text-lane-plan hover:bg-lane-plan/20 disabled:opacity-40"
                        title={
                          isTr
                            ? "Grup bütünlüğü için toplu geri alma kullanılır"
                            : "Grouped checkpoint — rolls back the full batch atomically"
                        }
                      >
                        {undoingKey === `batch:${cp.batchId}`
                          ? "..."
                          : isTr
                            ? "Grubu Al"
                            : "Undo Batch"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={undoingKey !== null}
                        onClick={() =>
                          void runUndo(`cp:${cp.id}`, () =>
                            onUndoCheckpoint(cp.id)
                          )
                        }
                        className="shrink-0 rounded-md border border-lane-plan/60 bg-lane-plan/10 px-2.5 py-1 text-[11px] font-semibold text-lane-plan hover:bg-lane-plan/20 disabled:opacity-40"
                      >
                        {undoingKey === `cp:${cp.id}` ? "..." : t.undoBtn}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: APPS & MCP */}
      {activeTab === "apps" && (
        <McpAppsPanel
          lang={lang}
          workspacePath={workspacePath}
          projectEnv={projectEnv}
          onOpenDesktopApp={onOpenDesktopApp}
          servers={mcpServers}
          statuses={mcpStatuses}
          enabledServerIds={enabledMcpServers}
          onToggleEnabledServer={onToggleEnabledMcpServer}
          onSaveServer={onSaveMcpServer}
          onDeleteServer={onDeleteMcpServer}
          onConnectServer={onConnectMcpServer}
          onDisconnectServer={onDisconnectMcpServer}
          onCallMcpTool={onCallMcpTool}
        />
      )}
    </aside>
  );
}
