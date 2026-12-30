import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrainDrawer, type VibeSubTab } from "./components/BrainDrawer";
import {
  CommandPalette,
  type PaletteCommand,
} from "./components/CommandPalette";
import { MessageContent } from "./components/MessageContent";
import { ModelPickerPopover } from "./components/ModelPickerPopover";
import { ProfessionModal } from "./components/ProfessionModal";
import { WorkspaceHub, workspaceBasename } from "./components/WorkspaceHub";
import {
  applyBatchFiles,
  applyVibecodeFile,
  callMcpTool,
  cancelRun,
  checkProjectRules,
  connectMcpServer,
  deleteMcpServer,
  detectProjectEnv,
  disconnectMcpServer,
  discoverSystem,
  getDesktopDir,
  getGitStatus,
  isTauriRuntime,
  listCheckpoints,
  listMcpServers,
  listMcpStatuses,
  listRecentWorkspaces,
  listWorkspaceFiles,
  loadSessions,
  openInDesktopApp,
  pickWorkspaceFolder,
  resolveMcpApproval,
  saveMcpServer,
  saveSessions,
  setWorkspace,
  speakText,
  startRun,
  stopVoice,
  subscribeEngineEvents,
  undoBatch,
  undoCheckpoint,
  verifyWorkspace,
} from "./lib/bridge";
import { UI_TEXT, type Lang } from "./lib/i18n";
import {
  getProfessionById,
  type ProfessionOption,
} from "./lib/professions";
import { resolveArtifactForCodeApply } from "./lib/v4Helpers";
import {
  LANE_COLORS,
  type BatchApplyItem,
  type ChatMessage,
  type ChatSession,
  type CheckpointRecord,
  type EngineEvent,
  type ExecutionMode,
  type GitStatusSummary,
  type McpServerConfig,
  type McpServerStatus,
  type PendingMcpApproval,
  type ProjectEnvironment,
  type RunStrategy,
  type StageModelConfig,
  type SystemSnapshot,
  type VibecoderArtifact,
  type WorkspaceFileEntry,
} from "./lib/types";

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function createEmptySession(prof: ProfessionOption): ChatSession {
  return {
    id: uid("sess"),
    title: prof.name,
    updatedAt: nowTime(),
    professionId: prof.id,
    professionName: prof.name,
    messages: [],
  };
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = window.localStorage.getItem("plm_v2_lang");
    return saved === "tr" ? "tr" : "en";
  });
  const t = UI_TEXT[lang];
  const isNativeMac = isTauriRuntime();

  const [system, setSystem] = useState<SystemSnapshot | null>(null);
  const [scanning, setScanning] = useState(false);

  const defaultProf = useMemo(
    () => getProfessionById("software:yazilim-gelistirici"),
    []
  );
  const [sessions, setSessions] = useState<ChatSession[]>(() => [
    createEmptySession(defaultProf),
  ]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");

  const [input, setInput] = useState("");
  const [strategy, setStrategy] = useState<RunStrategy>("auto");
  const [preferredModel, setPreferredModel] = useState<string>("");
  const [stageModels, setStageModels] = useState<StageModelConfig>({});
  const [executionMode, setExecutionMode] = useState<ExecutionMode>("approved");
  const [maxTurns, setMaxTurns] = useState<number>(2);
  const [autoBuildCheckConfirmed, setAutoBuildCheckConfirmed] =
    useState<boolean>(false);
  const [attachedFiles, setAttachedFiles] = useState<string[]>([]);
  const [attachPickerOpen, setAttachPickerOpen] = useState<boolean>(false);
  const [attachSearch, setAttachSearch] = useState<string>("");
  const [attachKind, setAttachKind] = useState<"all" | "folders" | "files">(
    "all"
  );
  const [contextWindow, setContextWindow] = useState<number | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<"brain" | "vibecoder" | "apps">(
    "brain"
  );
  const [vibeSubTab, setVibeSubTab] = useState<VibeSubTab>("preview");
  const [inspectedMsgId, setInspectedMsgId] = useState<string | null>(null);
  const [selectedArtifact, setSelectedArtifact] =
    useState<VibecoderArtifact | null>(null);
  const [profModalOpen, setProfModalOpen] = useState<boolean>(false);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState<boolean>(false);

  const [workspacePath, setWorkspacePath] = useState<string>("");
  const [recentWorkspaces, setRecentWorkspaces] = useState<string[]>([]);
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileEntry[]>([]);
  const [projectEnv, setProjectEnv] = useState<ProjectEnvironment | null>(null);
  const [gitStatus, setGitStatus] = useState<GitStatusSummary | null>(null);
  const [projectRulesFile, setProjectRulesFile] = useState<string | null>(null);
  const [checkpoints, setCheckpoints] = useState<CheckpointRecord[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([]);
  const [mcpStatuses, setMcpStatuses] = useState<McpServerStatus[]>([]);
  const [enabledMcpServers, setEnabledMcpServers] = useState<string[]>([]);
  const [pendingMcpApproval, setPendingMcpApproval] =
    useState<PendingMcpApproval | null>(null);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>("");
  const [toast, setToast] = useState<{
    text: string;
    kind: "ok" | "error";
  } | null>(null);
  const [verifyOutput, setVerifyOutput] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [diffRefreshKey, setDiffRefreshKey] = useState<number>(0);
  const sessionsLoadedRef = useRef<boolean>(false);
  const lastAuthWorkspaceRef = useRef<string>("");
  const switchSeqRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const langRef = useRef<Lang>(lang);
  langRef.current = lang;
  const attachPopoverRef = useRef<HTMLDivElement>(null);
  const attachButtonRef = useRef<HTMLButtonElement>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback(
    (text: string, kind: "ok" | "error" = "ok", durationMs = 3600) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ text, kind });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (!attachPickerOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        attachPopoverRef.current?.contains(target) ||
        attachButtonRef.current?.contains(target)
      ) {
        return;
      }
      setAttachPickerOpen(false);
    };
    window.addEventListener("mousedown", onDocMouseDown);
    return () => window.removeEventListener("mousedown", onDocMouseDown);
  }, [attachPickerOpen]);

  const activeSession = useMemo(() => {
    return (
      sessions.find((s) => s.id === activeSessionId) ??
      sessions[0] ??
      createEmptySession(defaultProf)
    );
  }, [sessions, activeSessionId, defaultProf]);

  const activeProfession = useMemo(
    () => getProfessionById(activeSession.professionId),
    [activeSession.professionId]
  );

  // Persist language
  const handleLangChange = (next: Lang) => {
    setLang(next);
    window.localStorage.setItem("plm_v2_lang", next);
    document.documentElement.lang = next;
  };

  // Load saved sessions + discover local Mac AI on boot (strict Workspace Trust: ZERO silent auto-authorization!)
  const refreshWorkspaceContext = useCallback(
    async (authorizedWs: string, seq: number) => {
      const [files, env, git, rules, recents] = await Promise.all([
        listWorkspaceFiles(authorizedWs).catch(() => []),
        detectProjectEnv(authorizedWs).catch(() => null),
        getGitStatus(authorizedWs).catch(() => null),
        checkProjectRules(authorizedWs).catch(() => null),
        listRecentWorkspaces().catch(() => []),
      ]);
      if (seq !== switchSeqRef.current) return;
      setWorkspaceFiles(files);
      setProjectEnv(env);
      setGitStatus(git);
      setProjectRulesFile(rules);
      setRecentWorkspaces(recents);
    },
    []
  );

  const refreshSystem = useCallback(
    async (ws?: string, forceRefresh = false) => {
      const seq = ++switchSeqRef.current;
      setScanning(true);
      try {
        let resolvedWs: string | null = null;
        if (ws && ws.trim()) {
          resolvedWs = await setWorkspace(ws);
          if (seq !== switchSeqRef.current) return;
          const isSwitch = resolvedWs !== lastAuthWorkspaceRef.current;
          if (isSwitch) {
            // Security & state hygiene: clear opt-ins, attachments, artifacts, mode & verify logs IMMEDIATELY on switch!
            setExecutionMode("approved");
            setAutoBuildCheckConfirmed(false);
            setAttachedFiles([]);
            setAttachSearch("");
            setAttachKind("all");
            setAttachPickerOpen(false);
            setSelectedArtifact(null);
            setVerifyOutput(null);
            setCheckpoints([]);
            setWorkspaceFiles([]);
            setProjectEnv(null);
            setGitStatus(null);
            setProjectRulesFile(null);
          }
          lastAuthWorkspaceRef.current = resolvedWs;
          setWorkspacePath(resolvedWs);
        } else if (lastAuthWorkspaceRef.current) {
          resolvedWs = lastAuthWorkspaceRef.current;
        }

        const [snap, recents, cps, srvs, sts] = await Promise.all([
          discoverSystem(resolvedWs ?? undefined, forceRefresh || Boolean(ws)),
          listRecentWorkspaces().catch(() => []),
          listCheckpoints().catch(() => []),
          listMcpServers().catch(() => []),
          listMcpStatuses().catch(() => []),
        ]);
        if (seq !== switchSeqRef.current) return;
        setSystem(snap);
        setRecentWorkspaces(recents);
        setCheckpoints(cps);
        setMcpServers(srvs);
        setMcpStatuses(sts);

        if (resolvedWs) {
          await refreshWorkspaceContext(resolvedWs, seq);
        }
      } catch (err) {
        if (seq !== switchSeqRef.current) return;
        showToast(String(err), "error", 4500);
      } finally {
        if (seq === switchSeqRef.current) {
          setScanning(false);
        }
      }
    },
    [refreshWorkspaceContext, showToast]
  );

  useEffect(() => {
    refreshSystem();
    loadSessions()
      .then((raw) => {
        const parsed = JSON.parse(raw) as ChatSession[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSessions(parsed);
          setActiveSessionId(parsed[0].id);
        }
      })
      .catch(() => {})
      .finally(() => {
        sessionsLoadedRef.current = true;
      });
  }, [refreshSystem]);

  // Save sessions cleanly whenever updated (debounced, strictly gated on initial load)
  useEffect(() => {
    if (!sessionsLoadedRef.current) return;
    const timer = window.setTimeout(() => {
      const compact = sessions.slice(0, 20).map((s) => ({
        ...s,
        messages: s.messages.map((m) => ({ ...m, streaming: false })),
      }));
      saveSessions(JSON.stringify(compact)).catch(() => {});
    }, 500);
    return () => window.clearTimeout(timer);
  }, [sessions]);

  // Subscribe to real-time Rust engine events (StrictMode-safe cleanup, side effects outside state updaters)
  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | null = null;

    subscribeEngineEvents((ev: EngineEvent) => {
      if (disposed) return;

      if (ev.type === "mcp_tool_proposed") {
        setPendingMcpApproval({
          runId: ev.run_id,
          callId: ev.call_id,
          serverId: ev.server_id,
          toolName: ev.tool_name,
          argumentsJson: ev.arguments_json,
        });
        setDrawerOpen(true);
      } else if (ev.type === "mcp_tool_result") {
        setPendingMcpApproval((cur) =>
          cur && cur.callId === ev.call_id ? null : cur
        );
      } else if (ev.type === "batch_applied") {
        const seq = switchSeqRef.current;
        setDiffRefreshKey((k) => k + 1);
        listCheckpoints()
          .then((cps) => {
            if (seq === switchSeqRef.current) setCheckpoints(cps);
          })
          .catch(() => {});
        if (lastAuthWorkspaceRef.current) {
          getGitStatus(lastAuthWorkspaceRef.current)
            .then((g) => {
              if (seq === switchSeqRef.current) setGitStatus(g);
            })
            .catch(() => {});
        }
        const isTr = langRef.current === "tr";
        showToast(
          isTr
            ? `Grup ${ev.batch_id}: ${ev.files.length} dosya SHA-256 yedeğiyle kaydedildi`
            : `Batch ${ev.batch_id}: ${ev.files.length} file(s) saved with SHA-256 backup`,
          "ok",
          4000
        );
      } else if (ev.type === "artifact_ready") {
        if (ev.artifact.previewHtml) {
          setSelectedArtifact(ev.artifact);
          setDrawerTab("vibecoder");
          setVibeSubTab("preview");
          setDrawerOpen(true);
        }
      } else if (ev.type === "run_finished" || ev.type === "run_error") {
        setActiveRunId((cur) => (cur === ev.run_id ? null : cur));
        setPendingMcpApproval((cur) =>
          cur && cur.runId === ev.run_id ? null : cur
        );
      }

      setSessions((prev) =>
        prev.map((sess) => {
          const hasTarget = sess.messages.some((m) => m.runId === ev.run_id);
          if (!hasTarget) return sess;

          return {
            ...sess,
            updatedAt: nowTime(),
            messages: sess.messages.map((msg) => {
              if (msg.runId !== ev.run_id) return msg;

              if (ev.type === "run_started") {
                return {
                  ...msg,
                  strategyUsed: ev.resolved_strategy,
                  primaryModel: ev.primary_model,
                };
              }

              if (ev.type === "brain_step") {
                const existing = msg.brainSteps ?? [];
                const idx = existing.findIndex((s) => s.id === ev.step.id);
                const nextSteps =
                  idx >= 0
                    ? existing.map((s, i) => (i === idx ? ev.step : s))
                    : [...existing, ev.step];
                return { ...msg, brainSteps: nextSteps };
              }

              if (ev.type === "brain_log") {
                const nextLogs = [
                  ...(msg.brainLogs ?? []).slice(-199),
                  {
                    id: uid("lg"),
                    lane: ev.lane,
                    ts: ev.ts,
                    text: ev.text,
                  },
                ];
                return { ...msg, brainLogs: nextLogs };
              }

              if (ev.type === "agent_handoff") {
                const nextLogs = [
                  ...(msg.brainLogs ?? []).slice(-199),
                  {
                    id: uid("ho"),
                    lane: ev.to_lane,
                    ts: nowTime(),
                    text: `Handoff ${ev.from_lane} → ${ev.to_lane} (T${ev.turn}): ${ev.summary}`,
                  },
                ];
                return { ...msg, brainLogs: nextLogs };
              }

              if (ev.type === "batch_applied") {
                const merged = Array.from(
                  new Set([...(msg.batchFiles ?? []), ...ev.files])
                );
                return {
                  ...msg,
                  batchId: ev.batch_id,
                  batchFiles: merged,
                };
              }

              if (ev.type === "mcp_tool_result") {
                const nextLogs = [
                  ...(msg.brainLogs ?? []).slice(-199),
                  {
                    id: uid("mcp"),
                    lane: "BUILD" as const,
                    ts: nowTime(),
                    text: `MCP ${ev.server_id}:${ev.tool_name} (${ev.is_error ? "ERR" : "OK"}): ${ev.output.slice(0, 140)}`,
                  },
                ];
                return { ...msg, brainLogs: nextLogs };
              }

              if (ev.type === "chat_delta") {
                return {
                  ...msg,
                  content: msg.content + ev.delta,
                };
              }

              if (ev.type === "artifact_ready") {
                const nextArts = [...(msg.artifacts ?? []), ev.artifact];
                return { ...msg, artifacts: nextArts };
              }

              if (ev.type === "run_finished") {
                return {
                  ...msg,
                  streaming: false,
                  elapsedMs: ev.elapsed_ms,
                  evalTokens: ev.eval_tokens,
                  tokensPerSec: ev.tokens_per_sec,
                };
              }

              if (ev.type === "run_error") {
                return {
                  ...msg,
                  streaming: false,
                  content: msg.content || `⚠️ ${ev.message}`,
                };
              }

              return msg;
            }),
          };
        })
      );
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        cleanup = fn;
      }
    });

    return () => {
      disposed = true;
      if (cleanup) cleanup();
    };
  }, [showToast]);

  // Auto-scroll chat while streaming
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession.messages.length, activeRunId]);

  // Keyboard shortcuts: ⌘K (Command Palette), ⌘O (Workspace Switcher), ⌘E (Pipeline Drawer), G (Role Presets)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        setWorkspaceModalOpen(false);
        setProfModalOpen(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "o") {
        e.preventDefault();
        setWorkspaceModalOpen((v) => !v);
        setPaletteOpen(false);
        setProfModalOpen(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        setDrawerOpen((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setWorkspaceModalOpen(false);
        setProfModalOpen(false);
        setAttachPickerOpen(false);
        setRenamingSessionId(null);
        return;
      }
      if (paletteOpen || workspaceModalOpen || profModalOpen || attachPickerOpen) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        targetEl?.isContentEditable
      ) {
        return;
      }
      if (e.key.toLowerCase() === "g") {
        e.preventDefault();
        setProfModalOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [paletteOpen, workspaceModalOpen, profModalOpen, attachPickerOpen]);

  const handleSend = useCallback(
    async (
      customPrompt?: string,
      overrideStrategy?: RunStrategy,
      overrideProfessionId?: string,
      overrideAttachedFiles?: string[]
    ) => {
      const text = (customPrompt ?? input).trim();
      if (!text || activeRunId) return;

      const useStrategy = overrideStrategy ?? strategy;
      const useAttached = overrideAttachedFiles ?? attachedFiles;
      const prof = overrideProfessionId
        ? getProfessionById(overrideProfessionId)
        : activeProfession;

      const runId = uid("run");
      const userMsg: ChatMessage = {
        id: uid("usr"),
        role: "user",
        content: text,
        ts: nowTime(),
      };
      const assistantMsg: ChatMessage = {
        id: uid("ast"),
        role: "assistant",
        content: "",
        ts: nowTime(),
        runId,
        streaming: true,
        brainSteps: [],
        brainLogs: [],
        artifacts: [],
      };

      const targetSessionId = activeSession.id;
      const historyPayload = activeSession.messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                title:
                  s.messages.length === 0
                    ? text.slice(0, 42)
                    : s.title,
                professionId: prof.id,
                professionName: prof.name,
                updatedAt: nowTime(),
                messages: [...s.messages, userMsg, assistantMsg],
              }
            : s
        )
      );

      if (customPrompt === undefined) {
        setInput("");
      }
      setAttachPickerOpen(false);
      setActiveRunId(runId);
      setInspectedMsgId(assistantMsg.id);
      if (useStrategy === "vibecoder") {
        setDrawerTab("vibecoder");
        setVibeSubTab("preview");
        setDrawerOpen(true);
      }

      try {
        await startRun({
          runId,
          prompt: text,
          lang,
          strategy: useStrategy,
          professionName: prof.name,
          professionRolePrompt: prof.rolePrompt,
          preferredModel: preferredModel || null,
          voiceEnabled,
          workspacePath,
          history: historyPayload,
          stageModels,
          executionMode,
          attachedFiles: useAttached,
          maxTurns,
          autoBuildCheckConfirmed,
          enabledMcpServers,
          contextWindow,
        });
      } catch (err) {
        setActiveRunId(null);
        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId
              ? {
                  ...s,
                  messages: s.messages.map((m) =>
                    m.runId === runId
                      ? {
                          ...m,
                          streaming: false,
                          content:
                            lang === "tr"
                              ? `Hata: ${String(err)}`
                              : `Error: ${String(err)}`,
                        }
                      : m
                  ),
                }
              : s
          )
        );
      }
    },
    [
      activeProfession,
      activeRunId,
      activeSession,
      attachedFiles,
      autoBuildCheckConfirmed,
      contextWindow,
      enabledMcpServers,
      executionMode,
      input,
      lang,
      maxTurns,
      preferredModel,
      stageModels,
      strategy,
      voiceEnabled,
      workspacePath,
    ]
  );

  const handleNewChat = () => {
    const fresh = createEmptySession(activeProfession);
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setInspectedMsgId(null);
    setSelectedArtifact(null);
  };

  const handleDeleteSession = (sessionId: string) => {
    const doomed = sessions.find((s) => s.id === sessionId);
    if (activeRunId && doomed?.messages.some((m) => m.runId === activeRunId)) {
      void cancelRun(activeRunId).catch(() => {});
      setActiveRunId(null);
    }
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== sessionId);
      if (remaining.length === 0) {
        const fresh = createEmptySession(activeProfession);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (activeSession.id === sessionId) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleCommitRename = (sessionId: string) => {
    const nextTitle = renameDraft.trim();
    if (nextTitle) {
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, title: nextTitle } : s))
      );
    }
    setRenamingSessionId(null);
  };

  const handlePickFolder = useCallback(async () => {
    try {
      const desktop = await getDesktopDir().catch(() => null);
      const picked = await pickWorkspaceFolder(desktop);
      if (picked) {
        await refreshSystem(picked);
      }
    } catch (err) {
      showToast(String(err), "error", 4500);
    }
  }, [refreshSystem, showToast]);

  const handleInspectWorkspace = useCallback(() => {
    if (activeRunId) return;
    if (!workspacePath) {
      void handlePickFolder();
      return;
    }
    const alreadyWhole = attachedFiles.includes("@workspace");
    const nextAttached = alreadyWhole
      ? attachedFiles
      : ["@workspace", ...attachedFiles].slice(0, 6);
    if (!alreadyWhole && attachedFiles.length < 6) {
      setAttachedFiles(nextAttached);
    }
    setAttachPickerOpen(false);
    const prompt =
      lang === "tr"
        ? `Seçili "${workspaceBasename(workspacePath)}" klasörünü genel olarak incele: klasör mimarisi, ana dosyalar/modüller, olası risk veya eksikler ve en mantıklı sonraki adımları net şekilde özetle.`
        : `Inspect the selected "${workspaceBasename(workspacePath)}" workspace: summarize the folder architecture, key modules/files, potential risks or gaps, and recommended next steps.`;
    void handleSend(prompt, "deep_swarm", undefined, nextAttached);
  }, [activeRunId, attachedFiles, handlePickFolder, handleSend, lang, workspacePath]);

  const handleApplyBatch = async (items: BatchApplyItem[], label: string) => {
    if (!workspacePath) {
      await handlePickFolder();
      return;
    }
    const seq = switchSeqRef.current;
    try {
      const [batchId, recs] = await applyBatchFiles(workspacePath, items, label);
      if (seq !== switchSeqRef.current) return;
      setDiffRefreshKey((k) => k + 1);
      const [freshCps, files, git] = await Promise.all([
        listCheckpoints().catch(() => recs),
        listWorkspaceFiles(workspacePath).catch(() => []),
        getGitStatus(workspacePath).catch(() => null),
      ]);
      if (seq !== switchSeqRef.current) return;
      setCheckpoints(freshCps);
      setWorkspaceFiles(files);
      if (git) setGitStatus(git);
      showToast(
        lang === "tr"
          ? `${batchId}: ${recs.length} dosya SHA-256 yedeğiyle kaydedildi`
          : `${batchId}: ${recs.length} file(s) saved with SHA-256 backup`,
        "ok",
        3500
      );
    } catch (err) {
      if (seq !== switchSeqRef.current) return;
      showToast(String(err), "error", 4500);
    }
  };

  const handleUndoBatch = useCallback(
    async (batchId: string) => {
      const seq = switchSeqRef.current;
      try {
        const restored = await undoBatch(batchId);
        if (seq !== switchSeqRef.current) return;
        setDiffRefreshKey((k) => k + 1);
        const [freshCps, files, git] = await Promise.all([
          listCheckpoints().catch(() => []),
          workspacePath
            ? listWorkspaceFiles(workspacePath).catch(() => [])
            : Promise.resolve([]),
          workspacePath
            ? getGitStatus(workspacePath).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (seq !== switchSeqRef.current) return;
        setCheckpoints(freshCps);
        if (workspacePath) setWorkspaceFiles(files);
        if (git) setGitStatus(git);
        setSessions((prev) =>
          prev.map((s) => ({
            ...s,
            messages: s.messages.map((m) =>
              m.batchId === batchId
                ? { ...m, batchId: null, batchFiles: undefined }
                : m
            ),
          }))
        );
        showToast(
          lang === "tr"
            ? `${batchId} grubu geri alındı (${restored.length} dosya)`
            : `Rolled back batch ${batchId} (${restored.length} file(s))`,
          "ok",
          3500
        );
      } catch (err) {
        if (seq !== switchSeqRef.current) return;
        showToast(String(err), "error", 4500);
      }
    },
    [lang, showToast, workspacePath]
  );

  const handleOpenDesktopApp = useCallback(
    async (
      appId: "vscode" | "cursor" | "unity" | "finder",
      relPath?: string
    ) => {
      try {
        const msg = await openInDesktopApp(workspacePath, appId, relPath);
        showToast(msg, "ok", 2500);
      } catch (err) {
        showToast(String(err), "error", 4000);
      }
    },
    [showToast, workspacePath]
  );

  const handleResolveMcpApproval = async (approved: boolean) => {
    if (!pendingMcpApproval) return;
    const { runId, callId } = pendingMcpApproval;
    setPendingMcpApproval(null);
    try {
      await resolveMcpApproval(runId, callId, approved);
    } catch (err) {
      showToast(String(err), "error", 4500);
    }
  };

  const handleSelectProfession = (prof: ProfessionOption) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? { ...s, professionId: prof.id, professionName: prof.name }
          : s
      )
    );
  };

  const handleApplyFile = async (
    relPath: string,
    content: string,
    label: string
  ) => {
    if (!workspacePath) {
      await handlePickFolder();
      return;
    }
    const seq = switchSeqRef.current;
    try {
      const cp = await applyVibecodeFile(workspacePath, relPath, content, label);
      if (seq !== switchSeqRef.current) return;
      setDiffRefreshKey((k) => k + 1);
      const [freshCps, files, git] = await Promise.all([
        listCheckpoints().catch(() => [cp]),
        listWorkspaceFiles(workspacePath).catch(() => []),
        getGitStatus(workspacePath).catch(() => null),
      ]);
      if (seq !== switchSeqRef.current) return;
      setCheckpoints(freshCps);
      setWorkspaceFiles(files);
      if (git) setGitStatus(git);
      showToast(`${t.appliedToast}: ${relPath} (${cp.id})`, "ok", 3200);
    } catch (err) {
      if (seq !== switchSeqRef.current) return;
      showToast(String(err), "error", 4500);
    }
  };

  const handleVerifyProject = async (confirmed: boolean) => {
    if (!workspacePath || !confirmed) return;
    const seq = switchSeqRef.current;
    setVerifying(true);
    setVerifyOutput(null);
    try {
      const res = await verifyWorkspace(workspacePath, confirmed);
      if (seq !== switchSeqRef.current) return;
      setVerifyOutput(
        `[${res.passed ? "PASS" : "FAIL"} · exit ${res.exitCode} · ${(res.elapsedMs / 1000).toFixed(1)}s] ${res.commandDisplay}\n${res.output}`
      );
    } catch (err) {
      if (seq !== switchSeqRef.current) return;
      setVerifyOutput(`ERROR: ${String(err)}`);
    } finally {
      if (seq === switchSeqRef.current) {
        setVerifying(false);
      }
    }
  };

  const handleUndo = async (cpId: string) => {
    const seq = switchSeqRef.current;
    try {
      const restored = await undoCheckpoint(cpId);
      if (seq !== switchSeqRef.current) return;
      setDiffRefreshKey((k) => k + 1);
      setCheckpoints((prev) => prev.filter((c) => c.id !== cpId));
      if (workspacePath) {
        const [files, git] = await Promise.all([
          listWorkspaceFiles(workspacePath).catch(() => []),
          getGitStatus(workspacePath).catch(() => null),
        ]);
        if (seq !== switchSeqRef.current) return;
        setWorkspaceFiles(files);
        if (git) setGitStatus(git);
      }
      showToast(
        lang === "tr" ? `Geri yüklendi: ${restored}` : `Restored: ${restored}`,
        "ok",
        3000
      );
    } catch (err) {
      if (seq !== switchSeqRef.current) return;
      showToast(String(err), "error", 4500);
    }
  };

  // Resolve inspected assistant message for the right Brain/Vibecoder drawer
  const inspectedMessage = useMemo(() => {
    const assistants = activeSession.messages.filter(
      (m) => m.role === "assistant"
    );
    return (
      assistants.find((m) => m.id === inspectedMsgId) ??
      assistants[assistants.length - 1] ??
      null
    );
  }, [activeSession.messages, inspectedMsgId]);

  const allSessionArtifacts = useMemo(() => {
    const list: VibecoderArtifact[] = [];
    for (const m of activeSession.messages) {
      if (m.artifacts) list.push(...m.artifacts);
    }
    return list;
  }, [activeSession.messages]);

  const readyModels = useMemo(() => {
    if (!system) return [];
    return system.runtimes.filter(
      (r) => r.status === "READY" && (r.category === "ollama" || r.category === "cli")
    );
  }, [system]);

  const scopedCheckpointsCount = useMemo(
    () =>
      workspacePath
        ? checkpoints.filter(
            (c) => !c.workspacePath || c.workspacePath === workspacePath
          ).length
        : 0,
    [checkpoints, workspacePath]
  );

  const connectedMcpCount = useMemo(
    () => mcpStatuses.filter((s) => s.status === "CONNECTED").length,
    [mcpStatuses]
  );

  const latestBatchId = useMemo(
    () =>
      workspacePath
        ? (checkpoints.find(
            (c) => Boolean(c.batchId) && c.workspacePath === workspacePath
          )?.batchId ?? null)
        : null,
    [checkpoints, workspacePath]
  );

  const folderEntriesCount = useMemo(
    () => workspaceFiles.filter((f) => f.isDir).length,
    [workspaceFiles]
  );
  const fileEntriesCount = useMemo(
    () => workspaceFiles.filter((f) => !f.isDir).length,
    [workspaceFiles]
  );

  const matchingAttachableItems = useMemo(() => {
    const q = attachSearch.trim().toLowerCase();
    const scoped =
      attachKind === "folders"
        ? workspaceFiles.filter((f) => f.isDir)
        : attachKind === "files"
          ? workspaceFiles.filter((f) => !f.isDir)
          : workspaceFiles;
    if (!q) return scoped;
    return scoped.filter((f) => f.relPath.toLowerCase().includes(q));
  }, [workspaceFiles, attachSearch, attachKind]);

  const filteredAttachableItems = useMemo(
    () => matchingAttachableItems.slice(0, 60),
    [matchingAttachableItems]
  );

  const paletteCommands = useMemo<PaletteCommand[]>(() => {
    const isTr = lang === "tr";
    const list: PaletteCommand[] = [
      {
        id: "ws-pick",
        group: isTr ? "Klasör" : "Workspace",
        label: isTr
          ? "Masaüstünden / Finder'dan Klasör Seç"
          : "Choose Folder from Desktop / Finder",
        subtitle: workspacePath || (isTr ? "Henüz klasör seçilmedi" : "No folder authorized"),
        shortcut: "⌘O",
        keywords: "desktop masaustu folder workspace finder open",
        run: () => void handlePickFolder(),
      },
      {
        id: "ws-hub",
        group: isTr ? "Klasör" : "Workspace",
        label: isTr ? "Son Çalışma Klasörleri" : "Switch Recent Workspace",
        shortcut: "⌘O",
        keywords: "recent switch project workspace",
        run: () => setWorkspaceModalOpen(true),
      },
      ...recentWorkspaces.map((ws, i) => ({
        id: `ws-recent-${i}`,
        group: isTr ? "Son Proje" : "Recent",
        label: workspaceBasename(ws),
        subtitle: ws,
        keywords: `workspace project ${ws}`,
        run: () => void refreshSystem(ws),
      })),
    ];

    if (workspacePath) {
      if (!activeRunId) {
        list.push({
          id: "ws-inspect",
          group: isTr ? "Klasör" : "Workspace",
          label: isTr
            ? `Aktif Klasörü Genel İncele (@workspace)`
            : `Inspect Active Workspace (@workspace)`,
          subtitle: workspaceBasename(workspacePath),
          keywords: "inspect workspace folder audit tree overview incele klasor",
          run: () => handleInspectWorkspace(),
        });
      }
      const appEntries: Array<{
        id: "vscode" | "cursor" | "unity" | "finder";
        label: string;
      }> = [
        { id: "vscode", label: isTr ? "VS Code ile Aç" : "Open Workspace in VS Code" },
        { id: "cursor", label: isTr ? "Cursor ile Aç" : "Open Workspace in Cursor" },
        { id: "unity", label: isTr ? "Unity Editor ile Aç" : "Open Workspace in Unity" },
        { id: "finder", label: isTr ? "Finder'da Göster" : "Reveal Workspace in Finder" },
      ];
      for (const app of appEntries) {
        list.push({
          id: `app-${app.id}`,
          group: isTr ? "Masaüstü" : "Desktop App",
          label: app.label,
          subtitle: workspaceBasename(workspacePath),
          keywords: `open desktop ${app.id}`,
          run: () => void handleOpenDesktopApp(app.id),
        });
      }
    }

    list.push(
      {
        id: "model-auto",
        group: "Model",
        label: isTr ? "Model: Otomatik Yerel Ollama" : "Model: Auto-Route Local Ollama",
        keywords: "model auto local ollama",
        run: () => {
          setPreferredModel("");
          setStageModels({});
        },
      },
      ...readyModels.map((m) => ({
        id: `model-${m.id}`,
        group: "Model",
        label: `${isTr ? "Model Seç:" : "Switch Model:"} ${m.name}`,
        subtitle: m.category === "ollama" ? "[LOCAL]" : "[EXTERNAL CLI]",
        keywords: `model ${m.id} ${m.name}`,
        run: () => {
          setPreferredModel(m.id);
          setStageModels({});
        },
      })),
      {
        id: "mode-toggle",
        group: isTr ? "Mod" : "Mode",
        label:
          executionMode === "approved"
            ? isTr
              ? "Klasör İçi Otonom Moda Geç"
              : "Switch to Workspace Autonomous Mode"
            : isTr
              ? "Onaylı (Varsayılan) Moda Geç"
              : "Switch to Approved Mode (Default)",
        keywords: "autonomous approved mode execution",
        run: () => {
          const next =
            executionMode === "approved" ? "workspace_autonomous" : "approved";
          setExecutionMode(next);
          if (next === "approved") setAutoBuildCheckConfirmed(false);
        },
      },
      {
        id: "panel-brain",
        group: isTr ? "Panel" : "Panel",
        label: isTr ? "Ajan Akışı Çekmecesini Aç / Kapat" : "Toggle Agent Pipeline Drawer",
        shortcut: "⌘E",
        keywords: "pipeline brain drawer",
        run: () => {
          if (drawerOpen && drawerTab === "brain") {
            setDrawerOpen(false);
          } else {
            setDrawerTab("brain");
            setDrawerOpen(true);
          }
        },
      },
      {
        id: "panel-vibe",
        group: isTr ? "Panel" : "Panel",
        label: isTr ? "Vibecoder & Diff Stüdyosunu Aç" : "Open Vibecoder & Editable Diff",
        keywords: "vibecoder preview diff code apply",
        run: () => {
          setDrawerTab("vibecoder");
          setDrawerOpen(true);
        },
      },
      {
        id: "panel-apps",
        group: isTr ? "Panel" : "Panel",
        label: isTr ? "Apps & MCP Bağlantılarını Aç" : "Open Apps & MCP Connections",
        keywords: "mcp unity blender apps tools",
        run: () => {
          setDrawerTab("apps");
          setDrawerOpen(true);
        },
      }
    );

    if (latestBatchId) {
      list.push({
        id: "undo-last-batch",
        group: isTr ? "Geri Alma" : "Rollback",
        label: isTr
          ? `Son Grubu Geri Al (${latestBatchId})`
          : `Rollback Last Batch (${latestBatchId})`,
        keywords: "rollback undo sha256 checkpoint batch",
        run: () => void handleUndoBatch(latestBatchId),
      });
    }

    list.push(
      {
        id: "action-new-chat",
        group: isTr ? "Sohbet" : "Session",
        label: isTr ? "Yeni Sohbet Başlat" : "Start New Chat",
        keywords: "new chat session clear",
        run: () => {
          const fresh = createEmptySession(activeProfession);
          setSessions((prev) => [fresh, ...prev]);
          setActiveSessionId(fresh.id);
          setInspectedMsgId(null);
          setSelectedArtifact(null);
        },
      },
      {
        id: "action-prof",
        group: isTr ? "Rol" : "Role",
        label: isTr ? "Rol Profillerini Aç" : "Open Role Presets",
        shortcut: "G",
        keywords: "profession role preset",
        run: () => setProfModalOpen(true),
      },
      {
        id: "action-rescan",
        group: isTr ? "Sistem" : "System",
        label: isTr ? "Yerel Modelleri ve Git Durumunu Yenile" : "Rescan Local Models & Git Status",
        keywords: "rescan ollama git refresh",
        run: () => void refreshSystem(workspacePath || undefined, true),
      },
      {
        id: "action-lang",
        group: isTr ? "Dil" : "Language",
        label: lang === "tr" ? "Switch Language to English (EN)" : "Dili Türkçeye Çevir (TR)",
        keywords: "language english turkish tr en",
        run: () => handleLangChange(lang === "tr" ? "en" : "tr"),
      }
    );

    return list;
  }, [
    activeProfession,
    activeRunId,
    drawerOpen,
    drawerTab,
    executionMode,
    handleInspectWorkspace,
    handleOpenDesktopApp,
    handlePickFolder,
    handleUndoBatch,
    lang,
    latestBatchId,
    readyModels,
    recentWorkspaces,
    refreshSystem,
    workspacePath,
  ]);

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas text-ink-primary">
      {/* Calm macOS Native Top Bar */}
      <header
        data-tauri-drag-region
        className={`flex h-12 shrink-0 items-center justify-between gap-3 border-b border-subtle bg-surface pr-3.5 text-[13px] ${
          isNativeMac ? "pl-[82px]" : "pl-3.5"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-subtle bg-canvas text-[13px] text-ink-secondary hover:border-strong hover:text-ink-primary"
            aria-label={lang === "tr" ? "Kenar çubuğunu aç/kapat" : "Toggle sidebar"}
          >
            ☰
          </button>

          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-lane-build/50 bg-lane-build/15 font-mono text-[11px] font-bold text-lane-build">
              P
            </span>
            <span className="hidden text-[14px] font-semibold tracking-tight text-ink-primary md:inline">
              {t.appName}
            </span>
            <span className="hidden rounded-md border border-subtle bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-lane-plan lg:inline">
              {t.rustBadge}
            </span>
          </div>

          <span className="hidden text-subtle md:inline">/</span>

          {/* Top-Bar Workspace Switcher (⌘O) + Live Git Branch/Dirty Badge */}
          <button
            type="button"
            onClick={() => setWorkspaceModalOpen(true)}
            className={`flex h-8 min-w-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
              workspacePath
                ? "border-subtle bg-canvas text-ink-primary hover:border-lane-build/70"
                : "border-lane-plan/70 bg-lane-plan/15 text-lane-plan hover:bg-lane-plan/25"
            }`}
            title={
              workspacePath
                ? `${workspacePath} (⌘O)`
                : lang === "tr"
                  ? "Masaüstünden / Finder'dan Klasör Seç (⌘O)"
                  : "Select Workspace Folder (⌘O)"
            }
          >
            <span className="max-w-[130px] truncate font-mono text-[11.5px] lg:max-w-[175px]">
              {workspacePath
                ? workspaceBasename(workspacePath)
                : lang === "tr"
                  ? "Klasör Seç"
                  : "Select Folder"}
            </span>
            {projectEnv && projectEnv.kind !== "generic" && (
              <span className="hidden rounded bg-surface px-1 py-0.5 font-mono text-[9.5px] text-lane-think xl:inline">
                {projectEnv.kind.toUpperCase()}
              </span>
            )}
            {gitStatus?.isRepo && gitStatus.branch && (
              <span
                className="hidden items-center gap-1 rounded border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary sm:inline-flex"
                title={
                  gitStatus.dirtyCount > 0
                    ? `${gitStatus.detached ? `HEAD @ ${gitStatus.branch}` : gitStatus.branch} (${gitStatus.dirtyCount} ${lang === "tr" ? "değişiklik" : "changes"})`
                    : `${gitStatus.detached ? `HEAD @ ${gitStatus.branch}` : gitStatus.branch} (${lang === "tr" ? "temiz" : "clean"})`
                }
              >
                <span
                  className={`max-w-[100px] truncate ${
                    gitStatus.detached ? "text-lane-plan" : "text-lane-build"
                  }`}
                >
                  {gitStatus.detached ? `HEAD@${gitStatus.branch}` : gitStatus.branch}
                </span>
                {gitStatus.dirtyCount > 0 && (
                  <span className="text-lane-plan">
                    · {gitStatus.dirtyCount}Δ
                  </span>
                )}
              </span>
            )}
            <kbd className="hidden rounded border border-subtle bg-surface px-1 font-mono text-[9.5px] text-ink-muted md:inline">
              ⌘O
            </kbd>
          </button>

          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setProfModalOpen(true)}
              className="hidden h-8 max-w-[140px] items-center gap-1 truncate rounded-lg border border-subtle bg-canvas px-2 text-[11.5px] font-medium text-ink-secondary hover:border-lane-plan/70 hover:text-ink-primary sm:flex"
              title={`${t.professionsBtn} (G)`}
            >
              <span className="truncate">{activeProfession.name}</span>
            </button>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2 text-[11.5px] font-medium text-ink-secondary hover:border-lane-plan/70 hover:text-ink-primary"
            title={lang === "tr" ? "Komut Paleti (⌘K)" : "Command Palette (⌘K)"}
          >
            <span className="hidden lg:inline">
              {lang === "tr" ? "Komutlar" : "Commands"}
            </span>
            <kbd className="rounded border border-subtle bg-surface px-1 font-mono text-[10px] text-lane-plan">
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => {
              if (drawerOpen && drawerTab === "vibecoder") {
                setDrawerOpen(false);
              } else {
                setDrawerTab("vibecoder");
                setDrawerOpen(true);
              }
            }}
            className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
              drawerOpen && drawerTab === "vibecoder"
                ? "border-lane-build bg-lane-build/15 text-lane-build"
                : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink-primary"
            }`}
          >
            <span>{t.vibecoderBtn}</span>
            {scopedCheckpointsCount > 0 && (
              <span
                title={t.vibeTabs.checkpoints}
                className="rounded border border-lane-build/40 bg-lane-build/15 px-1 font-mono text-[10px] text-lane-build"
              >
                {scopedCheckpointsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (drawerOpen && drawerTab === "apps") {
                setDrawerOpen(false);
              } else {
                setDrawerTab("apps");
                setDrawerOpen(true);
              }
            }}
            className={`hidden h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors md:flex ${
              drawerOpen && drawerTab === "apps"
                ? "border-lane-plan bg-lane-plan/15 text-lane-plan"
                : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink-primary"
            }`}
          >
            <span>{lang === "tr" ? "Uygulamalar & MCP" : "Apps & MCP"}</span>
            {connectedMcpCount > 0 && (
              <span className="rounded border border-lane-build/40 bg-lane-build/15 px-1 font-mono text-[10px] text-lane-build">
                {connectedMcpCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (drawerOpen && drawerTab === "brain") {
                setDrawerOpen(false);
              } else {
                setDrawerTab("brain");
                setDrawerOpen(true);
              }
            }}
            className={`flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${
              drawerOpen && drawerTab === "brain"
                ? "border-lane-think bg-lane-think/15 text-lane-think"
                : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink-primary"
            }`}
            title="⌘E"
          >
            <span>{t.brainBtn}</span>
            <kbd className="hidden rounded border border-subtle bg-surface px-1 font-mono text-[10px] text-ink-muted sm:inline">
              ⌘E
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !voiceEnabled;
              setVoiceEnabled(next);
              if (!next) stopVoice();
            }}
            className={`hidden h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium sm:flex ${
              voiceEnabled
                ? "border-lane-voice bg-lane-voice/15 text-lane-voice"
                : "border-subtle bg-canvas text-ink-muted hover:text-ink-primary"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                voiceEnabled ? "bg-lane-voice" : "bg-ink-muted"
              }`}
            />
            <span>{voiceEnabled ? t.voiceOn : t.voiceOff}</span>
          </button>

          {/* EN / TR Switcher */}
          <div className="flex h-8 items-center rounded-lg border border-subtle bg-canvas p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => handleLangChange("en")}
              className={`h-full rounded px-2 ${
                lang === "en"
                  ? "bg-elevated text-ink-primary"
                  : "text-ink-muted hover:text-ink-primary"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => handleLangChange("tr")}
              className={`h-full rounded px-2 ${
                lang === "tr"
                  ? "bg-elevated text-ink-primary"
                  : "text-ink-muted hover:text-ink-primary"
              }`}
            >
              TR
            </button>
          </div>
        </div>
      </header>

      {/* Main 3-Column Body (Sidebar · Calm Chat Hero · Optional Right Drawer) */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Calm Sidebar */}
        {sidebarOpen && (
          <aside className="flex w-[256px] shrink-0 flex-col border-r border-subtle bg-surface p-3 text-[13px]">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-elevated py-2.5 text-[13px] font-semibold text-ink-primary border border-strong hover:border-lane-build hover:text-lane-build transition-colors"
            >
              + {t.newChat}
            </button>

            <button
              type="button"
              onClick={() => void handlePickFolder()}
              className="mt-2 flex w-full items-center justify-between rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] font-medium text-ink-secondary hover:border-lane-build/70 hover:text-ink-primary"
              title={workspacePath}
            >
              <span className="truncate">
                {lang === "tr" ? "Klasör Seç (Finder)" : "Choose Folder"}
              </span>
              {projectEnv && projectEnv.kind !== "generic" && (
                <span className="ml-1.5 shrink-0 rounded border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[9.5px] text-lane-think">
                  {projectEnv.kind.toUpperCase()}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setProfModalOpen(true)}
              className="mt-1.5 flex w-full items-center justify-between rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] font-medium text-ink-secondary hover:border-lane-plan/70 hover:text-ink-primary"
            >
              <span>{t.professionsBtn}</span>
              <kbd className="rounded border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] text-lane-plan">
                G
              </kbd>
            </button>

            {/* Saved Local Conversations */}
            <div className="mt-4 mb-1.5 px-1 text-[11px] font-semibold text-ink-muted">
              {t.chats}
            </div>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
              {sessions.map((s) => {
                const isCur = s.id === activeSession.id;
                const isRenaming = renamingSessionId === s.id;
                return (
                  <div
                    key={s.id}
                    className={`group rounded-lg px-2.5 py-2 transition-colors ${
                      isCur
                        ? "bg-elevated text-ink-primary"
                        : "text-ink-secondary hover:bg-canvas/70 hover:text-ink-primary"
                    }`}
                  >
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCommitRename(s.id);
                        }}
                      >
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                            if (e.key === "Escape") {
                              e.preventDefault();
                              setRenamingSessionId(null);
                            }
                          }}
                          onBlur={() => handleCommitRename(s.id)}
                          className="w-full rounded border border-lane-plan bg-input px-1.5 py-0.5 text-[12px] text-ink-primary focus:outline-none"
                        />
                      </form>
                    ) : (
                      <div className="flex items-start justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => setActiveSessionId(s.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-[12.5px] font-medium">
                            {s.title}
                          </div>
                          <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-ink-muted">
                            <span className="truncate">{s.professionName}</span>
                            <span className="ml-2 shrink-0 font-mono">
                              {s.updatedAt}
                            </span>
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingSessionId(s.id);
                              setRenameDraft(s.title);
                            }}
                            className="rounded px-1 text-[11px] text-ink-muted hover:text-ink-primary"
                            title={lang === "tr" ? "Yeniden adlandır" : "Rename"}
                            aria-label={lang === "tr" ? "Oturumu yeniden adlandır" : "Rename conversation"}
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(s.id)}
                            className="rounded px-1 text-[11px] text-ink-muted hover:text-lane-err"
                            title={lang === "tr" ? "Sil" : "Delete"}
                            aria-label={lang === "tr" ? "Oturumu sil" : "Delete conversation"}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Detected Local Mac AI Engine Summary */}
            <div className="mt-3 rounded-xl border border-subtle bg-canvas p-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-ink-secondary">
                <span>{t.localEngine}</span>
                <button
                  type="button"
                  onClick={() => void refreshSystem(workspacePath || undefined, true)}
                  className="text-lane-think hover:underline"
                >
                  {scanning ? "..." : t.rescan}
                </button>
              </div>
              {system && (
                <div className="mt-1 font-mono text-[10.5px] text-ink-muted">
                  {system.arch} · {system.cpuCores}{" "}
                  {lang === "tr" ? "çekirdek" : "cores"} · {system.memoryGb} GB RAM
                </div>
              )}
              <div className="mt-2 space-y-1.5">
                {(system?.runtimes ?? [])
                  .filter((r) => r.status === "READY")
                  .slice(0, 5)
                  .map((rt) => (
                    <div
                      key={rt.id}
                      className="flex items-center justify-between gap-1.5 text-[11.5px]"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-lane-build" />
                        <span className="truncate text-ink-primary">
                          {rt.name}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                        {rt.version.split("·")[0]}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </aside>
        )}

        {/* CENTER HERO: Calm Foreground Chat & Vibecoder Canvas */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-canvas">
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
            <div className="mx-auto max-w-[780px]">
              {activeSession.messages.length === 0 ? (
                <div className="pt-8 sm:pt-14">
                  <div className="inline-flex items-center gap-2 rounded-full border border-subtle bg-surface px-3 py-1 text-[11.5px] text-ink-secondary">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        system?.ollamaOnline ? "bg-lane-build" : "bg-lane-plan"
                      }`}
                    />
                    <span>
                      {system?.ollamaModels.length
                        ? `Apple Silicon · ${system.ollamaModels.join(" + ")}`
                        : lang === "tr"
                          ? "Yerel Rust Çekirdeği Hazır"
                          : "Native Rust Core Ready"}
                    </span>
                  </div>

                  <h1 className="mt-4 text-[26px] font-bold tracking-tight text-ink-primary sm:text-[32px]">
                    {t.emptyTitle}
                  </h1>
                  <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-ink-secondary">
                    {t.emptySubtitle}
                  </p>

                  {!workspacePath && (
                    <WorkspaceHub
                      lang={lang}
                      mode="inline"
                      activeWorkspace={workspacePath}
                      recentWorkspaces={recentWorkspaces}
                      onPickFolder={handlePickFolder}
                      onSelectRecent={(ws) => refreshSystem(ws)}
                    />
                  )}

                  {/* 4 Crisp One-Click Starter Cards */}
                  <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {t.starters.map((card, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setStrategy(card.strategy);
                          handleSend(
                            card.prompt,
                            card.strategy,
                            card.professionId
                          );
                        }}
                        className="group rounded-xl border border-subtle bg-surface p-4 text-left transition-colors hover:border-strong hover:bg-elevated/70"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold">
                          <span className="rounded bg-canvas px-2 py-0.5 text-lane-plan">
                            {card.tag}
                          </span>
                          <span className="text-ink-muted group-hover:text-ink-primary">
                            →
                          </span>
                        </div>
                        <div className="mt-2.5 text-[14px] font-semibold text-ink-primary">
                          {card.title}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-ink-secondary">
                          {card.prompt}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-7 pb-6">
                  {!workspacePath && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-lane-plan/40 bg-surface px-3.5 py-2.5 text-[12px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-lane-plan">
                          {lang === "tr"
                            ? "Henüz klasör yetkilendirilmedi"
                            : "No workspace authorized yet"}
                        </span>
                        {recentWorkspaces.slice(0, 3).map((ws) => (
                          <button
                            key={ws}
                            type="button"
                            onClick={() => void refreshSystem(ws)}
                            title={ws}
                            className="rounded-md border border-subtle bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink-secondary hover:border-lane-build/70 hover:text-ink-primary"
                          >
                            {workspaceBasename(ws)}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handlePickFolder()}
                        className="rounded-lg bg-lane-build px-2.5 py-1 text-[11.5px] font-semibold text-canvas hover:opacity-90"
                      >
                        {lang === "tr" ? "Klasör Seç (⌘O)" : "Choose Folder (⌘O)"}
                      </button>
                    </div>
                  )}
                  {activeSession.messages.map((msg) => {
                    if (msg.role === "user") {
                      return (
                        <div key={msg.id} className="flex justify-end">
                          <div className="max-w-[82%] rounded-2xl border border-strong bg-elevated px-4 py-3 text-[14.5px] leading-relaxed text-ink-primary">
                            {msg.content}
                          </div>
                        </div>
                      );
                    }

                    const steps = msg.brainSteps ?? [];
                    const runningStep = steps.find(
                      (s) => s.status === "RUNNING"
                    );
                    const doneCount = steps.filter(
                      (s) => s.status === "DONE"
                    ).length;

                    return (
                      <div key={msg.id} className="space-y-2.5">
                        {/* Minimalist Live Background Brain Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-surface px-3.5 py-2 text-[12px]">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                msg.streaming ? "brain-pulse" : ""
                              }`}
                              style={{
                                backgroundColor: runningStep
                                  ? LANE_COLORS[runningStep.lane]
                                  : "#4ADE80",
                              }}
                            />
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              {msg.streaming ? (
                                <span className="font-medium text-ink-primary">
                                  {runningStep
                                    ? `${runningStep.title} (${runningStep.model}) — ${runningStep.summary}`
                                    : t.brainRunning}
                                </span>
                              ) : (
                                <>
                                  <span className="font-medium text-ink-primary">
                                    {t.brainDone}
                                  </span>
                                  {doneCount > 0 && (
                                    <span className="text-ink-muted">
                                      ·{" "}
                                      {steps
                                        .filter((s) => s.status === "DONE")
                                        .map((s) => t.lanes[s.lane])
                                        .join(" → ")}
                                    </span>
                                  )}
                                  {(msg.tokensPerSec || msg.evalTokens || msg.elapsedMs) && (
                                    <span className="font-mono text-[11px] text-ink-muted">
                                      (
                                      {[
                                        msg.tokensPerSec
                                          ? `${msg.tokensPerSec.toFixed(1)} tok/s`
                                          : null,
                                        msg.evalTokens
                                          ? `${msg.evalTokens} tok`
                                          : null,
                                        msg.elapsedMs
                                          ? `${(msg.elapsedMs / 1000).toFixed(1)}s`
                                          : null,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                      )
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {msg.batchId && (
                              <button
                                type="button"
                                onClick={() => void handleUndoBatch(msg.batchId!)}
                                className="rounded-md border border-lane-plan/60 bg-lane-plan/15 px-2 py-0.5 font-mono text-[11px] font-medium text-lane-plan hover:bg-lane-plan/25"
                              >
                                {lang === "tr"
                                  ? `Grubu Geri Al (${msg.batchFiles?.length ?? 0})`
                                  : `Rollback Batch (${msg.batchFiles?.length ?? 0})`}
                              </button>
                            )}
                            {!msg.streaming && msg.content && (
                              <button
                                type="button"
                                onClick={() => speakText(msg.content, lang)}
                                className="rounded-md px-2 py-0.5 text-[11.5px] font-medium text-lane-voice hover:bg-lane-voice/10"
                              >
                                {t.speak}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setInspectedMsgId(msg.id);
                                setSelectedArtifact(null);
                                setDrawerTab("brain");
                                setDrawerOpen(true);
                              }}
                              className="rounded-md border border-subtle bg-canvas px-2.5 py-0.5 text-[11.5px] font-medium text-lane-think hover:border-lane-think"
                            >
                              {t.inspectBrain}
                            </button>
                          </div>
                        </div>

                        {/* Clean Main Response Content */}
                        <div className="px-1">
                          {msg.content ? (
                            <MessageContent
                              lang={lang}
                              content={msg.content}
                              onPreviewCode={(code, codeLang, suggestedPath) => {
                                const art = resolveArtifactForCodeApply(
                                  msg.artifacts ?? [],
                                  code,
                                  codeLang,
                                  suggestedPath,
                                  () => uid("art")
                                );
                                setInspectedMsgId(msg.id);
                                setSelectedArtifact(art);
                                setDrawerTab("vibecoder");
                                setVibeSubTab("preview");
                                setDrawerOpen(true);
                              }}
                              onApplyCode={(code, codeLang, suggestedPath) => {
                                const art = resolveArtifactForCodeApply(
                                  msg.artifacts ?? [],
                                  code,
                                  codeLang,
                                  suggestedPath,
                                  () => uid("art")
                                );
                                setInspectedMsgId(msg.id);
                                setSelectedArtifact(art);
                                setDrawerTab("vibecoder");
                                setVibeSubTab("code");
                                setDrawerOpen(true);
                              }}
                            />
                          ) : msg.streaming ? (
                            <div className="py-2 text-[13.5px] text-ink-muted">
                              {t.brainRunning}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>
              )}
            </div>
          </div>

          {/* Sleek Bottom Composer */}
          <div className="shrink-0 border-t border-subtle bg-canvas px-4 py-3.5 sm:px-8">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="mx-auto max-w-[780px] rounded-2xl border border-strong bg-surface p-2.5 focus-within:border-lane-plan/80"
            >
              {/* Attached Workspace Folder & Files Bar (@workspace / @folder / @file) */}
              {(attachedFiles.length > 0 || attachPickerOpen) && (
                <div className="mb-2 space-y-1.5 border-b border-subtle pb-2">
                  {attachedFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {attachedFiles.map((rel) => {
                        const isWhole = rel === "@workspace";
                        const isFolder = !isWhole && rel.endsWith("/");
                        return (
                          <span
                            key={rel}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                              isWhole
                                ? "border-lane-build/60 bg-lane-build/15 text-lane-build"
                                : isFolder
                                  ? "border-lane-plan/50 bg-lane-plan/10 text-lane-plan"
                                  : "border-lane-think/40 bg-lane-think/10 text-lane-think"
                            }`}
                          >
                            <span>
                              {isWhole
                                ? lang === "tr"
                                  ? `📁 @workspace (${workspaceBasename(workspacePath) || "Tüm Klasör"})`
                                  : `📁 @workspace (${workspaceBasename(workspacePath) || "Whole Folder"})`
                                : isFolder
                                  ? `📁 @${rel}`
                                  : `@${rel}`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setAttachedFiles((prev) =>
                                  prev.filter((f) => f !== rel)
                                )
                              }
                              aria-label={
                                lang === "tr" ? `${rel} ekini kaldır` : `Remove ${rel}`
                              }
                              className="text-ink-muted hover:text-lane-err"
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                  {attachPickerOpen && (
                    <div
                      ref={attachPopoverRef}
                      className="space-y-1.5 rounded-lg border border-subtle bg-canvas p-2 font-mono text-[11px]"
                    >
                      {/* Whole-Folder Hero Toggle + 1-Click Inspect */}
                      {workspacePath && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-subtle pb-1.5">
                          <button
                            type="button"
                            disabled={
                              !attachedFiles.includes("@workspace") &&
                              attachedFiles.length >= 6
                            }
                            onClick={() =>
                              setAttachedFiles((prev) =>
                                prev.includes("@workspace")
                                  ? prev.filter((x) => x !== "@workspace")
                                  : ["@workspace", ...prev]
                              )
                            }
                            className={`flex min-w-0 flex-1 items-center justify-between rounded-md border px-2 py-1.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                              attachedFiles.includes("@workspace")
                                ? "border-lane-build/70 bg-lane-build/15 text-lane-build"
                                : "border-subtle bg-surface text-ink-primary hover:border-lane-build/60"
                            }`}
                          >
                            <span className="truncate font-semibold">
                              {lang === "tr"
                                ? `📁 @workspace — Tüm Klasörü Ekle (${workspaceBasename(workspacePath)})`
                                : `📁 @workspace — Attach Whole Folder (${workspaceBasename(workspacePath)})`}
                            </span>
                            <span className="ml-2 shrink-0 text-[10px]">
                              {attachedFiles.includes("@workspace")
                                ? lang === "tr"
                                  ? "✓ Eklendi"
                                  : "✓ Added"
                                : "+"}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(activeRunId)}
                            onClick={handleInspectWorkspace}
                            className="shrink-0 rounded-md bg-lane-build px-2.5 py-1.5 font-sans text-[11px] font-semibold text-canvas hover:opacity-90 disabled:opacity-40"
                          >
                            {lang === "tr"
                              ? "Klasörü İncele →"
                              : "Inspect Folder →"}
                          </button>
                        </div>
                      )}

                      {/* Search + Kind Filter Tabs (All / Folders / Files) + Cap Badge */}
                      <div className="flex flex-wrap items-center gap-1.5 border-b border-subtle pb-1.5">
                        <input
                          autoFocus
                          type="text"
                          value={attachSearch}
                          onChange={(e) => setAttachSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const first = filteredAttachableItems[0];
                              if (!first) return;
                              const token = first.isDir ? `${first.relPath}/` : first.relPath;
                              setAttachedFiles((prev) => {
                                if (prev.includes(token)) {
                                  return prev.filter((x) => x !== token);
                                }
                                if (prev.length >= 6) return prev;
                                return [...prev, token];
                              });
                            }
                          }}
                          placeholder={
                            lang === "tr"
                              ? "Klasör veya dosya ara (derinlik 6)..."
                              : "Filter folders or files (depth 6)..."
                          }
                          className="min-w-[140px] flex-1 bg-transparent px-1 text-[11px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
                        />
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] ${
                            attachedFiles.length >= 6
                              ? "border-lane-plan/60 bg-lane-plan/15 text-lane-plan"
                              : "border-subtle bg-surface text-ink-muted"
                          }`}
                          title={
                            lang === "tr"
                              ? "Maksimum 6 ek"
                              : "Maximum 6 attachments"
                          }
                        >
                          {attachedFiles.length}/6
                        </span>
                        <div className="flex items-center gap-0.5 rounded-md border border-subtle bg-surface p-0.5 text-[10px]">
                          {(
                            [
                              {
                                id: "all",
                                label: lang === "tr" ? "Tümü" : "All",
                              },
                              {
                                id: "folders",
                                label:
                                  lang === "tr"
                                    ? `Klasörler (${folderEntriesCount})`
                                    : `Folders (${folderEntriesCount})`,
                              },
                              {
                                id: "files",
                                label:
                                  lang === "tr"
                                    ? `Dosyalar (${fileEntriesCount})`
                                    : `Files (${fileEntriesCount})`,
                              },
                            ] as const
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setAttachKind(tab.id)}
                              className={`rounded px-1.5 py-0.5 ${
                                attachKind === tab.id
                                  ? "bg-elevated text-ink-primary"
                                  : "text-ink-muted hover:text-ink-primary"
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="max-h-40 overflow-y-auto">
                        {filteredAttachableItems.length === 0 ? (
                          <div className="px-2 py-2 text-[10.5px] text-ink-muted">
                            {workspacePath
                              ? lang === "tr"
                                ? "Eşleşen klasör veya dosya yok."
                                : "No matching folders or files."
                              : lang === "tr"
                                ? "Klasör veya dosya eklemek için önce klasör seçin (⌘O)."
                                : "Select a workspace folder first (⌘O)."}
                          </div>
                        ) : (
                          <>
                            {filteredAttachableItems.map((f) => {
                              const token = f.isDir ? `${f.relPath}/` : f.relPath;
                              const picked = attachedFiles.includes(token);
                              return (
                                <button
                                  key={token}
                                  type="button"
                                  disabled={!picked && attachedFiles.length >= 6}
                                  onClick={() =>
                                    setAttachedFiles((prev) =>
                                      picked
                                        ? prev.filter((x) => x !== token)
                                        : [...prev, token]
                                    )
                                  }
                                  className={`flex w-full items-center justify-between rounded px-2 py-1 text-left disabled:cursor-not-allowed disabled:opacity-40 ${
                                    picked
                                      ? f.isDir
                                        ? "bg-lane-plan/15 text-lane-plan"
                                        : "bg-lane-think/15 text-lane-think"
                                      : "text-ink-secondary hover:bg-elevated"
                                  }`}
                                >
                                  <span className="truncate">
                                    {f.isDir ? "📁 " : ""}
                                    {token}
                                  </span>
                                  <span className="ml-2 shrink-0 text-[10px] text-ink-muted">
                                    {picked
                                      ? "✓"
                                      : f.isDir
                                        ? lang === "tr"
                                          ? "+ klasör"
                                          : "+ folder"
                                        : "+"}
                                  </span>
                                </button>
                              );
                            })}
                            {matchingAttachableItems.length > 60 && (
                              <div className="px-2 pt-1.5 text-[10px] text-ink-muted">
                                {lang === "tr"
                                  ? `İlk 60 / ${matchingAttachableItems.length} öğe gösteriliyor — daraltmak için yazın.`
                                  : `Showing 60 of ${matchingAttachableItems.length} items — type to narrow.`}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={t.composerPlaceholder}
                className="w-full resize-none bg-transparent px-2 py-1 text-[14px] leading-relaxed text-ink-primary placeholder:text-ink-muted focus:outline-none"
              />

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center rounded-lg border border-subtle bg-canvas p-0.5 text-[11.5px] font-medium">
                    {(["auto", "fast", "deep_swarm", "vibecoder"] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStrategy(st)}
                          title={t.strategies[st].hint}
                          className={`rounded-md px-2.5 py-1 transition-colors ${
                            strategy === st
                              ? st === "vibecoder"
                                ? "bg-lane-build/15 text-lane-build"
                                : "bg-elevated text-lane-plan"
                              : "text-ink-secondary hover:text-ink-primary"
                          }`}
                        >
                          {t.strategies[st].label}
                        </button>
                      )
                    )}
                  </div>

                  <ModelPickerPopover
                    lang={lang}
                    ollamaOnline={system?.ollamaOnline ?? false}
                    memoryGb={system?.memoryGb ?? 0}
                    readyModels={readyModels}
                    preferredModel={preferredModel}
                    onPreferredModelChange={setPreferredModel}
                    stageModels={stageModels}
                    onStageModelsChange={setStageModels}
                    executionMode={executionMode}
                    onExecutionModeChange={setExecutionMode}
                    maxTurns={maxTurns}
                    onMaxTurnsChange={setMaxTurns}
                    autoBuildCheckConfirmed={autoBuildCheckConfirmed}
                    onAutoBuildCheckChange={setAutoBuildCheckConfirmed}
                    contextWindow={contextWindow}
                    onContextWindowChange={setContextWindow}
                  />

                  <button
                    ref={attachButtonRef}
                    type="button"
                    aria-expanded={attachPickerOpen}
                    onClick={() => setAttachPickerOpen((v) => !v)}
                    className={`h-7 rounded-lg border px-2 font-mono text-[11px] transition-colors ${
                      attachPickerOpen || attachedFiles.length > 0
                        ? "border-lane-think/60 bg-lane-think/10 text-lane-think"
                        : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink-primary"
                    }`}
                    title={
                      lang === "tr"
                        ? "Tüm klasörü (@workspace), alt klasörleri veya dosyaları bağlama ekle"
                        : "Attach whole workspace (@workspace), subfolders, or files as context"
                    }
                  >
                    {lang === "tr" ? "+ @Klasör / Dosya" : "+ @Folder / File"}
                    {attachedFiles.length > 0 ? ` (${attachedFiles.length})` : ""}
                  </button>

                  {workspacePath && !activeRunId && (
                    <button
                      type="button"
                      onClick={handleInspectWorkspace}
                      className="h-7 rounded-lg border border-lane-build/50 bg-lane-build/10 px-2 text-[11px] font-medium text-lane-build transition-colors hover:bg-lane-build/20"
                      title={
                        lang === "tr"
                          ? "Seçili klasörün tamamını (@workspace) tek tıkla incelet"
                          : "Inspect the entire active workspace (@workspace) in one click"
                      }
                    >
                      {lang === "tr" ? "Klasörü İncele" : "Inspect Folder"}
                    </button>
                  )}

                  {projectRulesFile && (
                    <span
                      className="inline-flex h-7 items-center rounded-lg border border-lane-build/40 bg-lane-build/10 px-2 font-mono text-[10.5px] text-lane-build"
                      title={
                        lang === "tr"
                          ? `${projectRulesFile} otomatik olarak ajan bağlamına ekleniyor`
                          : `Auto-loaded project rules from ${projectRulesFile}`
                      }
                    >
                      {lang === "tr" ? "Kurallar:" : "Rules:"} {projectRulesFile}
                    </span>
                  )}
                </div>

                {activeRunId ? (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRun(activeRunId);
                      setActiveRunId(null);
                    }}
                    className="rounded-lg bg-lane-err px-4 py-1.5 text-[12.5px] font-semibold text-canvas hover:opacity-90"
                  >
                    {t.stop}
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="rounded-lg bg-lane-build px-4 py-1.5 text-[12.5px] font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    {t.send} ↵
                  </button>
                )}
              </div>
            </form>
          </div>
        </main>

        {/* RIGHT COLLAPSIBLE DRAWER: Background Brain (⌘E) + Vibecoder Studio */}
        <BrainDrawer
          lang={lang}
          open={drawerOpen}
          activeTab={drawerTab}
          onTabChange={setDrawerTab}
          vibeSubTab={vibeSubTab}
          onVibeSubTabChange={setVibeSubTab}
          onClose={() => setDrawerOpen(false)}
          steps={inspectedMessage?.brainSteps ?? []}
          logs={inspectedMessage?.brainLogs ?? []}
          artifacts={allSessionArtifacts}
          selectedArtifact={selectedArtifact}
          onSelectArtifact={setSelectedArtifact}
          workspacePath={workspacePath}
          onApplyWorkspacePath={(p) => refreshSystem(p)}
          onPickWorkspaceFolder={handlePickFolder}
          workspaceFiles={workspaceFiles}
          onRefreshFiles={() => void refreshSystem(workspacePath || undefined, true)}
          batchArtifacts={inspectedMessage?.artifacts ?? []}
          diffRefreshKey={diffRefreshKey}
          checkpoints={checkpoints}
          onApplyArtifact={handleApplyFile}
          onApplyBatch={handleApplyBatch}
          onUndoCheckpoint={handleUndo}
          onUndoBatch={handleUndoBatch}
          onVerifyWorkspace={handleVerifyProject}
          verifyingWorkspace={verifying}
          verifyOutput={verifyOutput}
          pendingMcpApproval={pendingMcpApproval}
          onResolveMcpApproval={handleResolveMcpApproval}
          projectEnv={projectEnv}
          onOpenDesktopApp={handleOpenDesktopApp}
          mcpServers={mcpServers}
          mcpStatuses={mcpStatuses}
          enabledMcpServers={enabledMcpServers}
          onToggleEnabledMcpServer={(id) =>
            setEnabledMcpServers((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          onSaveMcpServer={async (cfg) => {
            const next = await saveMcpServer(cfg);
            setMcpServers(next);
          }}
          onDeleteMcpServer={async (id) => {
            const next = await deleteMcpServer(id);
            setMcpServers(next);
            setMcpStatuses((prev) => prev.filter((s) => s.id !== id));
            setEnabledMcpServers((prev) => prev.filter((x) => x !== id));
          }}
          onConnectMcpServer={async (id) => {
            const st = await connectMcpServer(id);
            setMcpStatuses((prev) => [
              ...prev.filter((s) => s.id !== id),
              st,
            ]);
            setEnabledMcpServers((prev) =>
              prev.includes(id) ? prev : [...prev, id]
            );
          }}
          onDisconnectMcpServer={async (id) => {
            await disconnectMcpServer(id);
            setMcpStatuses((prev) => prev.filter((s) => s.id !== id));
            setEnabledMcpServers((prev) => prev.filter((x) => x !== id));
          }}
          onCallMcpTool={callMcpTool}
        />
      </div>

      {/* Global Dismissible Typed Toast (always visible regardless of drawer state) */}
      {toast && (
        <div
          role={toast.kind === "error" ? "alert" : "status"}
          aria-live={toast.kind === "error" ? "assertive" : "polite"}
          className={`fixed right-4 bottom-4 z-50 flex max-w-md items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[12px] font-medium shadow-2xl backdrop-blur-xs ${
            toast.kind === "error"
              ? "border-lane-err/70 bg-surface/95 text-lane-err"
              : "border-lane-build/60 bg-surface/95 text-lane-build"
          }`}
        >
          <span className="shrink-0 font-mono">
            {toast.kind === "error" ? "⚠" : "✓"}
          </span>
          <span className="min-w-0 flex-1 break-words leading-snug">
            {toast.text}
          </span>
          <button
            type="button"
            onClick={() => {
              if (toastTimerRef.current !== null) {
                window.clearTimeout(toastTimerRef.current);
                toastTimerRef.current = null;
              }
              setToast(null);
            }}
            aria-label={lang === "tr" ? "Bildirimi kapat" : "Dismiss notification"}
            className="shrink-0 rounded px-1 text-ink-muted hover:text-ink-primary"
          >
            ×
          </button>
        </div>
      )}

      {/* 100 Professions Modal */}
      <ProfessionModal
        lang={lang}
        open={profModalOpen}
        activeId={activeProfession.id}
        onClose={() => setProfModalOpen(false)}
        onSelect={handleSelectProfession}
      />

      {/* Cmd+O Workspace Switcher Modal */}
      <WorkspaceHub
        lang={lang}
        mode="modal"
        open={workspaceModalOpen}
        activeWorkspace={workspacePath}
        recentWorkspaces={recentWorkspaces}
        onPickFolder={handlePickFolder}
        onSelectRecent={(ws) => refreshSystem(ws)}
        onClose={() => setWorkspaceModalOpen(false)}
      />

      {/* Cmd+K Universal Command Palette */}
      <CommandPalette
        lang={lang}
        open={paletteOpen}
        commands={paletteCommands}
        onClose={() => setPaletteOpen(false)}
      />
    </div>
  );
}
