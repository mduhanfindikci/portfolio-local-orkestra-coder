import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrainDrawer } from "./components/BrainDrawer";
import { MessageContent } from "./components/MessageContent";
import { ProfessionModal } from "./components/ProfessionModal";
import {
  applyVibecodeFile,
  cancelRun,
  discoverSystem,
  isTauriRuntime,
  listCheckpoints,
  listWorkspaceFiles,
  loadSessions,
  saveSessions,
  setWorkspace,
  speakText,
  startRun,
  stopVoice,
  subscribeEngineEvents,
  undoCheckpoint,
  verifyWorkspace,
} from "./lib/bridge";
import { UI_TEXT, type Lang } from "./lib/i18n";
import {
  getProfessionById,
  type ProfessionOption,
} from "./lib/professions";
import {
  LANE_COLORS,
  type ChatMessage,
  type ChatSession,
  type CheckpointRecord,
  type EngineEvent,
  type RunStrategy,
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
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<"brain" | "vibecoder">("brain");
  const [inspectedMsgId, setInspectedMsgId] = useState<string | null>(null);
  const [selectedArtifact, setSelectedArtifact] =
    useState<VibecoderArtifact | null>(null);
  const [profModalOpen, setProfModalOpen] = useState<boolean>(false);

  const [workspacePath, setWorkspacePath] = useState<string>("");
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileEntry[]>([]);
  const [checkpoints, setCheckpoints] = useState<CheckpointRecord[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [verifyOutput, setVerifyOutput] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<boolean>(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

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

  // Load saved sessions + discover local Mac AI on boot
  const refreshSystem = useCallback(async (ws?: string) => {
    setScanning(true);
    try {
      let activeWs = ws;
      if (ws) {
        activeWs = await setWorkspace(ws);
        setWorkspacePath(activeWs);
      }
      const snap = await discoverSystem(activeWs, Boolean(ws));
      setSystem(snap);
      const resolvedWs = activeWs ?? snap.workspacePath;
      if (resolvedWs && !ws) {
        setWorkspacePath(resolvedWs);
        await setWorkspace(resolvedWs).catch(() => {});
      }
      if (resolvedWs) {
        const files = await listWorkspaceFiles(resolvedWs).catch(() => []);
        setWorkspaceFiles(files);
      }
      const cps = await listCheckpoints().catch(() => []);
      setCheckpoints(cps);
    } catch (err) {
      setToast(String(err));
      setTimeout(() => setToast(null), 3500);
    } finally {
      setScanning(false);
    }
  }, []);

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
      .catch(() => {});
  }, [refreshSystem]);

  // Save sessions cleanly whenever updated (debounced)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const compact = sessions.slice(0, 20).map((s) => ({
        ...s,
        messages: s.messages.map((m) => ({ ...m, streaming: false })),
      }));
      saveSessions(JSON.stringify(compact)).catch(() => {});
    }, 500);
    return () => window.clearTimeout(timer);
  }, [sessions]);

  // Subscribe to real-time Rust engine events
  useEffect(() => {
    let cleanup: (() => void) | null = null;

    subscribeEngineEvents((ev: EngineEvent) => {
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

              if (ev.type === "chat_delta") {
                return {
                  ...msg,
                  content: msg.content + ev.delta,
                };
              }

              if (ev.type === "artifact_ready") {
                const nextArts = [...(msg.artifacts ?? []), ev.artifact];
                if (ev.artifact.previewHtml) {
                  setSelectedArtifact(ev.artifact);
                  setDrawerTab("vibecoder");
                  setDrawerOpen(true);
                }
                return { ...msg, artifacts: nextArts };
              }

              if (ev.type === "run_finished") {
                setActiveRunId((cur) => (cur === ev.run_id ? null : cur));
                return {
                  ...msg,
                  streaming: false,
                  elapsedMs: ev.elapsed_ms,
                };
              }

              if (ev.type === "run_error") {
                setActiveRunId((cur) => (cur === ev.run_id ? null : cur));
                return {
                  ...msg,
                  streaming: false,
                  content:
                    msg.content ||
                    `⚠️ ${ev.message}`,
                };
              }

              return msg;
            }),
          };
        })
      );
    }).then((fn) => {
      cleanup = fn;
    });

    return () => {
      if (cleanup) cleanup();
    };
  }, []);

  // Auto-scroll chat while streaming
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession.messages.length, activeRunId]);

  // Keyboard shortcuts: ⌘E (Brain Drawer), G (100 Professions)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        setDrawerOpen((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        setProfModalOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "g") {
        e.preventDefault();
        setProfModalOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSend = useCallback(
    async (
      customPrompt?: string,
      overrideStrategy?: RunStrategy,
      overrideProfessionId?: string
    ) => {
      const text = (customPrompt ?? input).trim();
      if (!text || activeRunId) return;

      const useStrategy = overrideStrategy ?? strategy;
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

      setInput("");
      setActiveRunId(runId);
      setInspectedMsgId(assistantMsg.id);
      if (useStrategy === "vibecoder") {
        setDrawerTab("vibecoder");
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
                      ? { ...m, streaming: false, content: `Error: ${String(err)}` }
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
      input,
      lang,
      preferredModel,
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
    try {
      const cp = await applyVibecodeFile(workspacePath, relPath, content, label);
      setCheckpoints((prev) => [cp, ...prev]);
      const files = await listWorkspaceFiles(workspacePath).catch(() => []);
      setWorkspaceFiles(files);
      setToast(`${t.appliedToast}: ${relPath} (${cp.id})`);
      setTimeout(() => setToast(null), 3200);
    } catch (err) {
      setToast(String(err));
      setTimeout(() => setToast(null), 3200);
    }
  };

  const handleVerifyProject = async (confirmed: boolean) => {
    if (!workspacePath || !confirmed) return;
    setVerifying(true);
    setVerifyOutput(null);
    try {
      const res = await verifyWorkspace(workspacePath, confirmed);
      setVerifyOutput(
        `[${res.passed ? "PASS" : "FAIL"} · exit ${res.exitCode} · ${(res.elapsedMs / 1000).toFixed(1)}s] ${res.commandDisplay}\n${res.output}`
      );
    } catch (err) {
      setVerifyOutput(`ERROR: ${String(err)}`);
    } finally {
      setVerifying(false);
    }
  };

  const handleUndo = async (cpId: string) => {
    try {
      const restored = await undoCheckpoint(cpId);
      setCheckpoints((prev) => prev.filter((c) => c.id !== cpId));
      const files = await listWorkspaceFiles(workspacePath).catch(() => []);
      setWorkspaceFiles(files);
      setToast(`Restored: ${restored}`);
      setTimeout(() => setToast(null), 3000);
    } catch (err) {
      setToast(String(err));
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
            aria-label="Toggle sidebar"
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

          <button
            type="button"
            onClick={() => setProfModalOpen(true)}
            className="hidden h-8 min-w-0 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 text-[12px] font-medium text-ink-primary hover:border-lane-plan/70 sm:flex"
            title={`${t.professionsBtn} (G)`}
          >
            <span className="max-w-[140px] truncate lg:max-w-[190px]">
              {activeProfession.name}
            </span>
            <span className="text-[10px] text-ink-muted">▾</span>
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-2">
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
            {checkpoints.length > 0 && (
              <span
                title={t.vibeTabs.checkpoints}
                className="rounded border border-lane-build/40 bg-lane-build/15 px-1 font-mono text-[10px] text-lane-build"
              >
                {checkpoints.length}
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
              onClick={() => setProfModalOpen(true)}
              className="mt-2 flex w-full items-center justify-between rounded-xl border border-subtle bg-canvas px-3 py-2 text-[12px] font-medium text-ink-secondary hover:border-lane-plan/70 hover:text-ink-primary"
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
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSessionId(s.id)}
                    className={`block w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isCur
                        ? "bg-elevated text-ink-primary"
                        : "text-ink-secondary hover:bg-canvas/70 hover:text-ink-primary"
                    }`}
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
                );
              })}
            </div>

            {/* Detected Local Mac AI Engine Summary */}
            <div className="mt-3 rounded-xl border border-subtle bg-canvas p-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-ink-secondary">
                <span>{t.localEngine}</span>
                <button
                  type="button"
                  onClick={() => refreshSystem(workspacePath)}
                  className="text-lane-think hover:underline"
                >
                  {scanning ? "..." : t.rescan}
                </button>
              </div>
              {system && (
                <div className="mt-1 font-mono text-[10.5px] text-ink-muted">
                  {system.arch} · {system.cpuCores} cores · {system.memoryGb} GB RAM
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
                        : "Native Rust Core Ready"}
                    </span>
                  </div>

                  <h1 className="mt-4 text-[26px] font-bold tracking-tight text-ink-primary sm:text-[32px]">
                    {t.emptyTitle}
                  </h1>
                  <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-ink-secondary">
                    {t.emptySubtitle}
                  </p>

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
                                  {msg.elapsedMs && (
                                    <span className="font-mono text-[11px] text-ink-muted">
                                      ({(msg.elapsedMs / 1000).toFixed(1)}s)
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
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
                              onPreviewArtifact={(art) => {
                                setSelectedArtifact(art);
                                setDrawerTab("vibecoder");
                                setDrawerOpen(true);
                              }}
                              onApplyCode={(code, codeLang, suggestedPath) => {
                                const art: VibecoderArtifact = {
                                  id: uid("art"),
                                  title:
                                    suggestedPath ?? `vibecode.${codeLang}`,
                                  language: codeLang,
                                  filePath:
                                    suggestedPath ?? `vibecode.${codeLang}`,
                                  content: code,
                                  previewHtml:
                                    codeLang === "html" ? code : null,
                                };
                                setSelectedArtifact(art);
                                setDrawerTab("vibecoder");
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
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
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

                  <select
                    aria-label="Local model override"
                    value={preferredModel}
                    onChange={(e) => setPreferredModel(e.target.value)}
                    className="h-7 max-w-[190px] rounded-lg border border-subtle bg-canvas px-2 font-mono text-[11px] text-ink-secondary focus:border-lane-plan focus:outline-none"
                  >
                    <option value="">{t.modelAuto}</option>
                    {readyModels.map((m) => {
                      const isExternal = m.capabilities.includes("external_api");
                      const tag = isExternal
                        ? lang === "tr"
                          ? " [HARİCİ/CLI]"
                          : " [EXTERNAL CLI]"
                        : lang === "tr"
                          ? " [YEREL]"
                          : " [LOCAL]";
                      return (
                        <option key={m.id} value={m.id}>
                          {m.name}
                          {tag}
                        </option>
                      );
                    })}
                  </select>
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
          onClose={() => setDrawerOpen(false)}
          steps={inspectedMessage?.brainSteps ?? []}
          logs={inspectedMessage?.brainLogs ?? []}
          artifacts={allSessionArtifacts}
          selectedArtifact={selectedArtifact}
          onSelectArtifact={setSelectedArtifact}
          workspacePath={workspacePath}
          onWorkspacePathChange={setWorkspacePath}
          workspaceFiles={workspaceFiles}
          onRefreshFiles={() => refreshSystem(workspacePath)}
          checkpoints={checkpoints}
          onApplyArtifact={handleApplyFile}
          onUndoCheckpoint={handleUndo}
          onVerifyWorkspace={handleVerifyProject}
          verifyingWorkspace={verifying}
          verifyOutput={verifyOutput}
          toast={toast}
        />
      </div>

      {/* 100 Professions Modal */}
      <ProfessionModal
        lang={lang}
        open={profModalOpen}
        activeId={activeProfession.id}
        onClose={() => setProfModalOpen(false)}
        onSelect={handleSelectProfession}
      />
    </div>
  );
}
