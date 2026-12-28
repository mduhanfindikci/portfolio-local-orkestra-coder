import { useState } from "react";
import { UI_TEXT, type Lang } from "../lib/i18n";
import {
  LANE_COLORS,
  type BrainLogEntry,
  type BrainStepStatus,
  type CheckpointRecord,
  type VibecoderArtifact,
  type WorkspaceFileEntry,
} from "../lib/types";

interface BrainDrawerProps {
  lang: Lang;
  open: boolean;
  activeTab: "brain" | "vibecoder";
  onTabChange: (tab: "brain" | "vibecoder") => void;
  onClose: () => void;
  steps: BrainStepStatus[];
  logs: BrainLogEntry[];
  artifacts: VibecoderArtifact[];
  selectedArtifact: VibecoderArtifact | null;
  onSelectArtifact: (a: VibecoderArtifact) => void;
  workspacePath: string;
  onWorkspacePathChange: (path: string) => void;
  workspaceFiles: WorkspaceFileEntry[];
  onRefreshFiles: () => void;
  checkpoints: CheckpointRecord[];
  onApplyArtifact: (relPath: string, content: string, label: string) => Promise<void>;
  onUndoCheckpoint: (id: string) => Promise<void>;
  onVerifyWorkspace: (confirmed: boolean) => Promise<void>;
  verifyingWorkspace: boolean;
  verifyOutput: string | null;
  toast: string | null;
}

const PREVIEW_CSP_META = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;">`;

export function injectPreviewSandboxCsp(html: string): string {
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head([^>]*)>/i, `<head$1>${PREVIEW_CSP_META}`);
  }
  return `<!doctype html><html><head>${PREVIEW_CSP_META}</head><body>${html}</body></html>`;
}

export function BrainDrawer({
  lang,
  open,
  activeTab,
  onTabChange,
  onClose,
  steps,
  logs,
  artifacts,
  selectedArtifact,
  onSelectArtifact,
  workspacePath,
  onWorkspacePathChange,
  workspaceFiles,
  onRefreshFiles,
  checkpoints,
  onApplyArtifact,
  onUndoCheckpoint,
  onVerifyWorkspace,
  verifyingWorkspace,
  verifyOutput,
  toast,
}: BrainDrawerProps) {
  const t = UI_TEXT[lang];
  const [vibeSubTab, setVibeSubTab] = useState<
    "preview" | "code" | "files" | "checkpoints"
  >("preview");
  const [expandedStepId, setExpandedStepId] = useState<string | null>(null);
  const [targetFileInput, setTargetFileInput] = useState<string>("");
  const [lastArtifactId, setLastArtifactId] = useState<string | null>(null);
  const [confirmVerifyOpen, setConfirmVerifyOpen] = useState<boolean>(false);
  const [lastWorkspacePath, setLastWorkspacePath] = useState<string>(workspacePath);

  if (!open) return null;

  if (workspacePath !== lastWorkspacePath) {
    setLastWorkspacePath(workspacePath);
    setConfirmVerifyOpen(false);
  }

  const detectedVerifyCmd = workspaceFiles.some((f) => f.relPath === "Cargo.toml")
    ? "cargo check --workspace"
    : workspaceFiles.some((f) => f.relPath === "package.json")
      ? "npm run build"
      : "cargo check --workspace / npm run build";

  const activeArt = selectedArtifact ?? artifacts[0] ?? null;
  if ((activeArt?.id ?? null) !== lastArtifactId) {
    setLastArtifactId(activeArt?.id ?? null);
    setTargetFileInput(activeArt?.filePath ?? "");
  }
  const resolvedPath =
    targetFileInput.trim() ||
    activeArt?.filePath ||
    "vibecode-output.html";

  return (
    <aside className="flex h-full w-full shrink-0 flex-col border-l border-subtle bg-surface md:w-[430px] xl:w-[470px]">
      {/* Drawer Header */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-subtle px-3">
        <div className="flex items-center rounded-lg border border-subtle bg-canvas p-0.5 text-[12px] font-medium">
          <button
            type="button"
            onClick={() => onTabChange("brain")}
            className={`rounded-md px-3 py-1 transition-colors ${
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
            className={`rounded-md px-3 py-1 transition-colors ${
              activeTab === "vibecoder"
                ? "bg-elevated text-lane-build"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            {t.drawerTabs.vibecoder}
            {artifacts.length > 0 ? ` (${artifacts.length})` : ""}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-subtle bg-canvas px-2.5 py-1 text-[11.5px] text-ink-secondary hover:border-strong hover:text-ink-primary"
        >
          {t.hideBrain}
        </button>
      </div>

      {/* TAB 1: BACKGROUND BRAIN */}
      {activeTab === "brain" && (
        <div className="min-h-0 flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* Compact Visual Flow Strip */}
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
                          borderColor:
                            running || done ? `${color}80` : undefined,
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
                            backgroundColor:
                              running || done ? color : "#4b5563",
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

          {/* Step Cards */}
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
                      onClick={() =>
                        setExpandedStepId(isOpen ? null : step.id)
                      }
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

          {/* Live Log Stream */}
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

      {/* TAB 2: OPTIMIZE VIBECODER STUDIO */}
      {activeTab === "vibecoder" && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Sub-tabs */}
          <div className="flex shrink-0 items-center gap-1 border-b border-subtle bg-canvas px-3 py-2 text-[11.5px]">
            {(["preview", "code", "files", "checkpoints"] as const).map(
              (sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setVibeSubTab(sub)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    vibeSubTab === sub
                      ? "bg-elevated text-ink-primary"
                      : "text-ink-muted hover:text-ink-primary"
                  }`}
                >
                  {t.vibeTabs[sub]}
                  {sub === "checkpoints" && checkpoints.length > 0
                    ? ` (${checkpoints.length})`
                    : ""}
                </button>
              )
            )}
          </div>

          {toast && (
            <div className="shrink-0 border-b border-lane-build/40 bg-lane-build/10 px-3.5 py-2 text-[12px] font-medium text-lane-build">
              ✓ {toast}
            </div>
          )}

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

              {activeArt?.previewHtml ? (
                <iframe
                  title="Vibecoder Live Preview"
                  srcDoc={injectPreviewSandboxCsp(activeArt.previewHtml)}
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

          {/* Code & Safe Apply Sub-tab */}
          {vibeSubTab === "code" && (
            <div className="flex min-h-0 flex-1 flex-col">
              {activeArt ? (
                <>
                  <div className="shrink-0 space-y-2 border-b border-subtle bg-canvas p-3">
                    <div className="text-[11px] font-medium text-ink-muted">
                      {t.workspaceFolder}:{" "}
                      <span className="font-mono text-ink-secondary">
                        {workspacePath}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={targetFileInput}
                        onChange={(e) => setTargetFileInput(e.target.value)}
                        placeholder={activeArt.filePath ?? "vibecode-output.html"}
                        className="min-w-0 flex-1 rounded-md border border-subtle bg-input px-2.5 py-1.5 font-mono text-[12px] text-ink-primary focus:border-lane-plan focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onApplyArtifact(
                            resolvedPath,
                            activeArt.content,
                            `Vibecoder: ${activeArt.title}`
                          )
                        }
                        className="shrink-0 rounded-md bg-lane-build px-3 py-1.5 text-[11.5px] font-semibold text-canvas hover:opacity-90"
                      >
                        {t.applyBtn}
                      </button>
                    </div>
                  </div>
                  <pre className="min-h-0 flex-1 overflow-auto bg-input p-3.5 font-mono text-[12px] leading-relaxed text-ink-primary">
                    <code>{activeArt.content}</code>
                  </pre>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center p-6 text-center text-[13px] text-ink-secondary">
                  {t.noPreview}
                </div>
              )}
            </div>
          )}

          {/* Project Files Sub-tab */}
          {vibeSubTab === "files" && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 items-center gap-2 border-b border-subtle bg-canvas p-2.5">
                <input
                  type="text"
                  value={workspacePath}
                  onChange={(e) => onWorkspacePathChange(e.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-subtle bg-input px-2.5 py-1.5 font-mono text-[11.5px] text-ink-primary focus:border-lane-plan focus:outline-none"
                />
                <button
                  type="button"
                  onClick={onRefreshFiles}
                  className="shrink-0 rounded-md border border-subtle bg-elevated px-2.5 py-1.5 text-[11.5px] text-ink-primary hover:border-strong"
                >
                  {t.rescan}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmVerifyOpen(true)}
                  disabled={verifyingWorkspace}
                  className="shrink-0 rounded-md border border-lane-build/60 bg-lane-build/10 px-2.5 py-1.5 text-[11.5px] font-medium text-lane-build hover:bg-lane-build/20 disabled:opacity-50"
                >
                  {verifyingWorkspace
                    ? lang === "tr"
                      ? "Kontrol..."
                      : "Checking..."
                    : lang === "tr"
                      ? "Derleme Kontrolü"
                      : "Build Check"}
                </button>
              </div>
              {confirmVerifyOpen && (
                <div
                  role="alertdialog"
                  aria-modal="true"
                  aria-label={
                    lang === "tr"
                      ? "Kod Çalıştırma Onayı"
                      : "Confirm Build Script Execution"
                  }
                  className="shrink-0 space-y-2 border-b border-lane-plan/50 bg-lane-plan/10 p-3 text-[11.5px] leading-relaxed text-ink-primary"
                >
                  <div className="font-semibold text-lane-plan">
                    {lang === "tr"
                      ? "⚠ Kod Çalıştırma Onayı Gerekli"
                      : "⚠ Code Execution Confirmation Required"}
                  </div>
                  <p className="text-ink-secondary">
                    {lang === "tr"
                      ? "Bu işlem aktif klasörde yerel derleme betiklerini (build.rs, proc-macro veya package.json scriptleri) kullanıcı yetkilerinizle çalıştırır; yapay zekânın yeni yazdığı kodlar da buna dahildir. Çalıştırmadan önce değişen dosyaları inceleyin."
                      : "This executes local project build scripts (build.rs, proc-macros, or package.json scripts) with your user privileges, including code just written by an AI model. Review modified files before proceeding."}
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
                      {lang === "tr" ? "İptal" : "Cancel"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmVerifyOpen(false);
                        void onVerifyWorkspace(true);
                      }}
                      className="rounded-md bg-lane-plan px-3 py-1 text-[11.5px] font-semibold text-canvas hover:opacity-90"
                    >
                      {lang === "tr"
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
              <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-subtle/60 p-2 font-mono text-[11.5px]">
                {workspaceFiles.map((f) => (
                  <div
                    key={f.relPath}
                    className="flex items-center justify-between px-2 py-1.5 text-ink-secondary hover:bg-elevated/40"
                  >
                    <span className="truncate">
                      {f.isDir ? "▸ " : "  "}
                      <span className={f.isDir ? "text-lane-plan" : "text-ink-primary"}>
                        {f.relPath}
                      </span>
                    </span>
                    {!f.isDir && (
                      <span className="ml-2 shrink-0 text-[10px] text-ink-muted">
                        {(f.sizeBytes / 1024).toFixed(1)} KB
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Auto-Checkpoint Shield Sub-tab */}
          {vibeSubTab === "checkpoints" && (
            <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2">
              {checkpoints.length === 0 ? (
                <div className="rounded-xl border border-subtle bg-canvas p-5 text-center text-[12.5px] leading-relaxed text-ink-secondary">
                  {t.noCheckpoints}
                </div>
              ) : (
                checkpoints.map((cp) => (
                  <div
                    key={cp.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-canvas p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="text-lane-build">{cp.id}</span>
                        <span className="text-ink-muted">{cp.createdAt}</span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[12px] font-medium text-ink-primary">
                        {cp.filePath}
                      </div>
                      <div className="truncate text-[11px] text-ink-muted">
                        {cp.label}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUndoCheckpoint(cp.id)}
                      className="shrink-0 rounded-md border border-lane-plan/60 bg-lane-plan/10 px-2.5 py-1 text-[11px] font-semibold text-lane-plan hover:bg-lane-plan/20"
                    >
                      {t.undoBtn}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
