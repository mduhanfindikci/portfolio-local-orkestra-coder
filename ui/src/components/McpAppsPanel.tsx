import { useState } from "react";
import type { Lang } from "../lib/i18n";
import { parseShellStyleArgs } from "../lib/v4Helpers";
import type {
  McpServerConfig,
  McpServerStatus,
  McpToolCallResult,
  ProjectEnvironment,
} from "../lib/types";

interface McpAppsPanelProps {
  lang: Lang;
  workspacePath: string;
  projectEnv: ProjectEnvironment | null;
  onOpenDesktopApp: (
    appId: "vscode" | "cursor" | "unity" | "finder",
    relPath?: string
  ) => Promise<void>;
  servers: McpServerConfig[];
  statuses: McpServerStatus[];
  enabledServerIds: string[];
  onToggleEnabledServer: (serverId: string) => void;
  onSaveServer: (cfg: McpServerConfig) => Promise<void>;
  onDeleteServer: (serverId: string) => Promise<void>;
  onConnectServer: (serverId: string) => Promise<void>;
  onDisconnectServer: (serverId: string) => Promise<void>;
  onCallMcpTool: (
    serverId: string,
    toolName: string,
    argumentsJson: string,
    confirmed: boolean
  ) => Promise<McpToolCallResult>;
}

const PRESET_TEMPLATES: { label: string; cfg: McpServerConfig }[] = [
  {
    label: "Unity MCP (uvx / npx)",
    cfg: {
      id: "unity-mcp",
      name: "Unity MCP",
      command: "npx",
      args: ["-y", "@justinpbarnett/unity-mcp"],
      env: {},
      autoApprovedTools: [],
    },
  },
  {
    label: "Blender MCP (uvx)",
    cfg: {
      id: "blender-mcp",
      name: "Blender MCP",
      command: "uvx",
      args: ["blender-mcp"],
      env: {},
      autoApprovedTools: [],
    },
  },
  {
    label: "Custom Stdio MCP",
    cfg: {
      id: "custom-mcp",
      name: "Custom Local MCP",
      command: "node",
      args: ["server.mjs"],
      env: {},
      autoApprovedTools: [],
    },
  },
];

export function McpAppsPanel({
  lang,
  workspacePath,
  projectEnv,
  onOpenDesktopApp,
  servers,
  statuses,
  enabledServerIds,
  onToggleEnabledServer,
  onSaveServer,
  onDeleteServer,
  onConnectServer,
  onDisconnectServer,
  onCallMcpTool,
}: McpAppsPanelProps) {
  const isTr = lang === "tr";
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState("");
  const [editName, setEditName] = useState("");
  const [editCmd, setEditCmd] = useState("");
  const [editArgs, setEditArgs] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [runningTool, setRunningTool] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual tool runner confirmation state
  const [confirmTool, setConfirmTool] = useState<{
    serverId: string;
    toolName: string;
    argsJson: string;
  } | null>(null);
  const [toolResult, setToolResult] = useState<McpToolCallResult | null>(null);

  const formatArgsForInput = (args: string[]) =>
    args
      .map((a) => (/[\s"'\\]/.test(a) ? JSON.stringify(a) : a))
      .join(" ");

  const resetForm = () => {
    setEditId("");
    setEditName("");
    setEditCmd("");
    setEditArgs("");
  };

  const loadTemplate = (cfg: McpServerConfig) => {
    setEditId(cfg.id);
    setEditName(cfg.name);
    setEditCmd(cfg.command);
    setEditArgs(formatArgsForInput(cfg.args));
    setFormOpen(true);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (!editId.trim() || !editCmd.trim()) {
      setErrorMsg(
        isTr ? "Sunucu ID ve komut zorunludur." : "Server ID and command are required."
      );
      return;
    }
    const existing = servers.find((s) => s.id === editId.trim());
    const args = parseShellStyleArgs(editArgs);
    const commandOrArgsChanged =
      !existing ||
      existing.command !== editCmd.trim() ||
      JSON.stringify(existing.args) !== JSON.stringify(args);
    try {
      await onSaveServer({
        id: editId.trim(),
        name: editName.trim() || editId.trim(),
        command: editCmd.trim(),
        args,
        env: existing?.env ?? {},
        autoApprovedTools: commandOrArgsChanged
          ? []
          : (existing?.autoApprovedTools ?? []),
      });
      resetForm();
      setFormOpen(false);
    } catch (e) {
      setErrorMsg(String(e));
    }
  };

  const handleToggleAutoApprove = async (
    server: McpServerConfig,
    toolName: string
  ) => {
    setErrorMsg(null);
    const exists = server.autoApprovedTools.includes(toolName);
    const next = exists
      ? server.autoApprovedTools.filter((t) => t !== toolName)
      : [...server.autoApprovedTools, toolName];
    try {
      await onSaveServer({ ...server, autoApprovedTools: next });
    } catch (e) {
      setErrorMsg(String(e));
    }
  };

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 text-[12px]">
      {/* Desktop App Bridges */}
      <div className="rounded-xl border border-subtle bg-canvas p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-ink-primary">
            {isTr ? "Masaüstü Uygulama Köprüleri" : "Desktop App Bridges"}
          </span>
          {projectEnv && (
            <span className="rounded border border-lane-think/40 bg-lane-think/10 px-2 py-0.5 font-mono text-[10.5px] text-lane-think">
              {projectEnv.kind === "unity"
                ? `Unity ${projectEnv.unityVersion ?? ""}`.trim()
                : projectEnv.kind.toUpperCase()}
            </span>
          )}
        </div>
        <div className="truncate font-mono text-[10.5px] text-ink-muted">
          {workspacePath || (isTr ? "Çalışma klasörü seçilmedi" : "No workspace selected")}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: "vscode", label: "VS Code" },
              { id: "cursor", label: "Cursor" },
              { id: "unity", label: "Unity" },
              { id: "finder", label: "Finder" },
            ] as const
          ).map((app) => {
            const installed =
              !projectEnv || projectEnv.installedApps.includes(app.id);
            return (
              <button
                key={app.id}
                type="button"
                disabled={!workspacePath}
                onClick={() => void onOpenDesktopApp(app.id)}
                className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors disabled:opacity-40 ${
                  installed
                    ? "border-subtle bg-surface text-ink-primary hover:border-lane-build/70"
                    : "border-subtle/50 bg-surface/50 text-ink-muted"
                }`}
              >
                <span>{app.label}</span>
                <span className="font-mono text-[10px] text-ink-muted">↗</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Universal MCP Stdio Servers */}
      <div className="rounded-xl border border-subtle bg-canvas p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-ink-primary">
            {isTr ? "MCP Sunucuları (Stdio)" : "MCP Servers (Stdio)"}
          </span>
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="rounded-md border border-lane-build/60 bg-lane-build/10 px-2 py-0.5 text-[11px] font-medium text-lane-build hover:bg-lane-build/20"
          >
            {formOpen ? (isTr ? "Kapat" : "Close") : "+ MCP"}
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-ink-muted">
          {isTr
            ? "Unity MCP, Blender MCP veya özel yerel stdio MCP araçlarını bağlayın. Araçlar varsayılan olarak onay ister; yalnızca işaretlediğiniz araçlar otonom çalışabilir."
            : "Connect Unity MCP, Blender MCP, or custom local stdio MCP servers. All tools require approval by default; readOnlyHint is never auto-trusted."}
        </p>

        {/* Preset Quick Templates */}
        <div className="flex flex-wrap gap-1.5">
          {PRESET_TEMPLATES.map((tpl) => (
            <button
              key={tpl.cfg.id}
              type="button"
              onClick={() => loadTemplate(tpl.cfg)}
              className="rounded-md border border-subtle bg-surface px-2 py-1 text-[10.5px] text-ink-secondary hover:border-lane-think hover:text-ink-primary"
            >
              + {tpl.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="rounded-md border border-lane-err/50 bg-lane-err/10 px-2.5 py-1.5 text-[11px] text-lane-err">
            {errorMsg}
          </div>
        )}

        {formOpen && (
          <div className="space-y-2 rounded-lg border border-strong bg-surface p-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="id (e.g. unity-mcp)"
                value={editId}
                onChange={(e) => setEditId(e.target.value)}
                className="rounded border border-subtle bg-input px-2 py-1 font-mono text-[11px] text-ink-primary"
              />
              <input
                type="text"
                placeholder={isTr ? "Görünen ad" : "Display name"}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="rounded border border-subtle bg-input px-2 py-1 text-[11px] text-ink-primary"
              />
            </div>
            <input
              type="text"
              placeholder={isTr ? "Komut (örn. npx, uvx, node)" : "Command (e.g. npx, uvx, node)"}
              value={editCmd}
              onChange={(e) => setEditCmd(e.target.value)}
              className="w-full rounded border border-subtle bg-input px-2 py-1 font-mono text-[11px] text-ink-primary"
            />
            <input
              type="text"
              placeholder={
                isTr
                  ? 'Argümanlar (tırnaklı boşluk destekli, örn. --dir "/Users/me/My App")'
                  : 'Args (quoted spaces supported, e.g. --dir "/Users/me/My App")'
              }
              value={editArgs}
              onChange={(e) => setEditArgs(e.target.value)}
              className="w-full rounded border border-subtle bg-input px-2 py-1 font-mono text-[11px] text-ink-primary"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFormOpen(false);
                }}
                className="rounded border border-subtle px-2.5 py-1 text-[11px] text-ink-secondary"
              >
                {isTr ? "İptal" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                className="rounded bg-lane-build px-3 py-1 text-[11px] font-semibold text-canvas"
              >
                {isTr ? "Kaydet" : "Save"}
              </button>
            </div>
          </div>
        )}

        {/* Manual Tool Call Confirmation Dialog */}
        {confirmTool && (
          <div
            role="alertdialog"
            aria-label={
              isTr ? "MCP Araç Çalıştırma Onayı" : "Confirm MCP Tool Execution"
            }
            className="space-y-2 rounded-lg border border-lane-plan/60 bg-lane-plan/10 p-2.5 text-[11px]"
          >
            <div className="font-semibold text-lane-plan">
              {isTr ? "⚠ MCP Araç Çalıştırma Onayı" : "⚠ Confirm MCP Tool Execution"}
            </div>
            <div className="font-mono text-[10.5px] text-ink-primary">
              {confirmTool.serverId} → {confirmTool.toolName}
            </div>
            <textarea
              rows={3}
              value={confirmTool.argsJson}
              onChange={(e) =>
                setConfirmTool({ ...confirmTool, argsJson: e.target.value })
              }
              className="w-full rounded border border-subtle bg-input p-1.5 font-mono text-[10.5px] text-ink-primary"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTool(null)}
                className="rounded border border-subtle bg-canvas px-2.5 py-1 text-ink-secondary"
              >
                {isTr ? "İptal" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={runningTool}
                onClick={async () => {
                  const req = confirmTool;
                  try {
                    JSON.parse(req.argsJson || "{}");
                  } catch {
                    setErrorMsg(
                      isTr
                        ? "Geçersiz JSON argümanı — lütfen geçerli bir JSON nesnesi girin."
                        : "Invalid JSON arguments — please enter a valid JSON object."
                    );
                    return;
                  }
                  setConfirmTool(null);
                  setErrorMsg(null);
                  setRunningTool(true);
                  try {
                    const res = await onCallMcpTool(
                      req.serverId,
                      req.toolName,
                      req.argsJson,
                      true
                    );
                    setToolResult(res);
                  } catch (e) {
                    setErrorMsg(String(e));
                  } finally {
                    setRunningTool(false);
                  }
                }}
                className="rounded bg-lane-plan px-3 py-1 font-semibold text-canvas disabled:opacity-40"
              >
                {runningTool
                  ? isTr
                    ? "Çalışıyor..."
                    : "Running..."
                  : isTr
                    ? "Onayla ve Çalıştır"
                    : "Confirm & Run"}
              </button>
            </div>
          </div>
        )}

        {runningTool && (
          <div className="rounded-lg border border-lane-think/40 bg-lane-think/10 px-2.5 py-1.5 font-mono text-[10.5px] text-lane-think">
            {isTr ? "MCP aracı çalıştırılıyor..." : "Running MCP tool..."}
          </div>
        )}

        {toolResult && (
          <div className="space-y-1">
            {toolResult.truncated && (
              <div className="rounded border border-lane-plan/50 bg-lane-plan/10 px-2 py-1 text-[10.5px] text-lane-plan">
                {isTr
                  ? "⚠ Araç çıktısı boyut sınırı nedeniyle kırpıldı."
                  : "⚠ Tool output was truncated at the safety size limit."}
              </div>
            )}
            <pre className="max-h-36 overflow-auto rounded-lg border border-subtle bg-input p-2 font-mono text-[10.5px] text-ink-secondary">
              {`[${toolResult.isError ? "ERR" : "OK"}] ${toolResult.serverId}:${toolResult.toolName}\n${toolResult.output}`}
            </pre>
          </div>
        )}

        {/* Saved Server List */}
        {servers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-subtle p-3 text-center text-[11px] text-ink-muted">
            {isTr
              ? "Henüz MCP sunucusu eklenmedi. Yukarıdan Unity/Blender veya özel bir sunucu ekleyin."
              : "No MCP servers configured yet. Add a Unity, Blender, or custom stdio server above."}
          </div>
        ) : (
          <div className="space-y-2">
            {servers.map((srv) => {
              const live = statuses.find((st) => st.id === srv.id);
              const connected = live?.status === "CONNECTED";
              const enabledForAgents = enabledServerIds.includes(srv.id);
              return (
                <div
                  key={srv.id}
                  className="rounded-lg border border-subtle bg-surface p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            connected ? "bg-lane-build" : "bg-ink-muted"
                          }`}
                        />
                        <span className="truncate font-semibold text-ink-primary">
                          {srv.name}
                        </span>
                      </div>
                      <div className="truncate font-mono text-[10px] text-ink-muted">
                        {srv.command} {srv.args.join(" ")}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={busyId === srv.id}
                        onClick={() => loadTemplate(srv)}
                        className="rounded border border-subtle px-1.5 py-0.5 text-[10.5px] text-ink-secondary hover:border-strong hover:text-ink-primary disabled:opacity-40"
                        title={isTr ? "Sunucuyu düzenle" : "Edit server"}
                        aria-label={
                          isTr ? `${srv.name} sunucusunu düzenle` : `Edit ${srv.name}`
                        }
                      >
                        ✎
                      </button>
                      {connected ? (
                        <button
                          type="button"
                          disabled={busyId === srv.id}
                          onClick={async () => {
                            setBusyId(srv.id);
                            setErrorMsg(null);
                            try {
                              await onDisconnectServer(srv.id);
                            } catch (e) {
                              setErrorMsg(String(e));
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="rounded border border-lane-err/50 bg-lane-err/10 px-2 py-0.5 text-[10.5px] text-lane-err disabled:opacity-40"
                        >
                          {isTr ? "Kes" : "Disconnect"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === srv.id}
                          onClick={async () => {
                            setBusyId(srv.id);
                            setErrorMsg(null);
                            try {
                              await onConnectServer(srv.id);
                            } catch (e) {
                              setErrorMsg(String(e));
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="rounded border border-lane-build/60 bg-lane-build/10 px-2 py-0.5 text-[10.5px] text-lane-build disabled:opacity-40"
                        >
                          {busyId === srv.id
                            ? "..."
                            : isTr
                              ? "Bağlan"
                              : "Connect"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === srv.id}
                        onClick={async () => {
                          setBusyId(srv.id);
                          setErrorMsg(null);
                          try {
                            await onDeleteServer(srv.id);
                          } catch (e) {
                            setErrorMsg(String(e));
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="rounded border border-subtle px-1.5 py-0.5 text-[10.5px] text-ink-muted hover:text-lane-err disabled:opacity-40"
                        title={isTr ? "Sil" : "Delete"}
                        aria-label={
                          isTr ? `${srv.name} sunucusunu sil` : `Delete ${srv.name}`
                        }
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  {live?.lastError && (
                    <div className="rounded border border-lane-err/40 bg-lane-err/10 px-2 py-1 font-mono text-[10px] text-lane-err">
                      {live.lastError}
                    </div>
                  )}

                  {live && live.stderrTail.length > 0 && (
                    <details className="rounded border border-subtle bg-input px-2 py-1 text-[10px] text-ink-muted">
                      <summary className="cursor-pointer font-mono hover:text-ink-secondary">
                        stderr ({live.stderrTail.length})
                      </summary>
                      <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap font-mono text-[10px] text-ink-secondary">
                        {live.stderrTail.join("\n")}
                      </pre>
                    </details>
                  )}

                  {connected && live && (
                    <div className="space-y-1.5 border-t border-subtle pt-2">
                      <label className="flex items-center gap-2 text-[11px] text-ink-secondary">
                        <input
                          type="checkbox"
                          checked={enabledForAgents}
                          onChange={() => onToggleEnabledServer(srv.id)}
                        />
                        <span>
                          {isTr
                            ? "Ajan akışında bu sunucunun araçlarına izin ver"
                            : "Expose tools to agent pipeline"}
                        </span>
                      </label>

                      <div className="space-y-1">
                        {live.tools.map((tool) => {
                          const isAuto = srv.autoApprovedTools.includes(tool.name);
                          return (
                            <div
                              key={tool.name}
                              className="flex items-center justify-between gap-2 rounded border border-subtle bg-canvas px-2 py-1 text-[10.5px]"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-mono font-medium text-ink-primary">
                                  {tool.name}
                                </div>
                                {tool.description && (
                                  <div className="truncate text-[10px] text-ink-muted">
                                    {tool.description}
                                  </div>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <label
                                  className="flex items-center gap-1 text-[10px] text-ink-muted"
                                  title={
                                    isTr
                                      ? "Otonom modda sormadan çalışsın"
                                      : "Allow auto-run without prompt"
                                  }
                                >
                                  <input
                                    type="checkbox"
                                    checked={isAuto}
                                    onChange={() =>
                                      void handleToggleAutoApprove(srv, tool.name)
                                    }
                                  />
                                  <span>{isTr ? "Oto" : "Auto"}</span>
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmTool({
                                      serverId: srv.id,
                                      toolName: tool.name,
                                      argsJson: "{}",
                                    })
                                  }
                                  className="rounded border border-lane-think/50 bg-lane-think/10 px-1.5 py-0.5 font-mono text-[10px] text-lane-think"
                                >
                                  {isTr ? "Test" : "Run"}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
