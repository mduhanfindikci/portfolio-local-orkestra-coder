"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CommandBar } from "@/components/command-bar";
import { CommandPalette } from "@/components/command-palette";
import { KeybindFooter } from "@/components/keybind-footer";
import { LeftAgentRail } from "@/components/left-agent-rail";
import { MasterOutputBus } from "@/components/master-output-bus";
import { MicroAgentForge } from "@/components/micro-agent-forge";
import { ProfessionPickerModal } from "@/components/profession-picker-modal";
import { TerminalPane } from "@/components/terminal-pane";
import { TopTelemetryBar } from "@/components/top-telemetry-bar";
import { ViewportArtifactRoom } from "@/components/viewport-artifact-room";
import { ViewportPatchbay } from "@/components/viewport-patchbay";
import { ViewportTimeline } from "@/components/viewport-timeline";
import { VoiceMonitorBar } from "@/components/voice-monitor-bar";
import { getAudioEngine } from "@/lib/audio/synth";
import { buildAgentScript, formatClock } from "@/lib/engine/demo-engine";
import {
  LANE_META,
  type Lane,
  type LocalRuntime,
  type MasterBlock,
  type MicroAgent,
  type OrchestrationMode,
  type PermissionMode,
  type ProfessionEntry,
  type SwarmRecipe,
  type SystemTelemetry,
  type TimelineSegment,
  type VoiceQueueItem,
  type ViewportMode,
} from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";
import {
  SWARM_RECIPES,
  hydrateRecipeAgents,
} from "@/lib/playbooks/recipes";
import {
  createMicroAgentsForProfession,
  getSectorById,
} from "@/lib/professions/catalog";

const DEFAULT_RECIPE = SWARM_RECIPES[0];

const INITIAL_RUNTIMES: LocalRuntime[] = [
  {
    id: "ollama-deepseek-r1",
    name: "Ollama · deepseek-r1:14b",
    command: "ollama",
    category: "ollama",
    version: "local",
    status: "DEMO",
    note: "Deep reasoning local model",
  },
  {
    id: "claude-code",
    name: "Claude Code",
    command: "claude",
    category: "cli",
    version: "scanning...",
    status: "DEMO",
    note: "Coding & architecture",
  },
  {
    id: "gemini-cli",
    name: "Gemini CLI",
    command: "gemini",
    category: "cli",
    version: "scanning...",
    status: "DEMO",
    note: "Planning & strategy",
  },
  {
    id: "codex",
    name: "OpenAI Codex",
    command: "codex",
    category: "cli",
    version: "scanning...",
    status: "DEMO",
    note: "Parallel creation",
  },
  {
    id: "local-tts",
    name: "macOS Native Voice + Web TTS",
    command: "say",
    category: "tts",
    version: "live",
    status: "READY",
    note: "Zero-API-key EN & TR narration",
  },
];

const INITIAL_TELEMETRY: SystemTelemetry = {
  cpuPct: 24,
  vramPct: 48,
  ramPct: 46,
  tokPerSec: 74.2,
  mode: "LOCAL_RUNTIME",
  workspacePath: "~/Projeler/01-portfolio",
  gitBranch: "master",
  gitDirty: false,
};

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildInitialSeedState(): {
  agents: MicroAgent[];
  masterBlocks: MasterBlock[];
  segments: TimelineSegment[];
} {
  const baseAgents = hydrateRecipeAgents(DEFAULT_RECIPE);
  const seedNow = "00:05:00";
  const seedBlocks: MasterBlock[] = [];
  const seedSegments: TimelineSegment[] = [];

  const populated = baseAgents.map((ag, idx) => {
    const plan = buildAgentScript(
      ag,
      DEFAULT_RECIPE.defaultPrompt,
      DEFAULT_RECIPE.mode,
      1
    );
    const totalTok = plan.steps.reduce((acc, s) => acc + (s.tokensDelta ?? 0), 0);
    seedBlocks.push({
      id: `seed-mb-${ag.id}`,
      seq: idx + 1,
      ts: seedNow,
      agentId: ag.id,
      agentCode: ag.code,
      agentName: ag.name,
      lane: ag.lane,
      title: ag.title,
      summary: plan.summary,
      content: plan.artifact.content,
      pipedTo: ag.pipeTo
        .map((id) => baseAgents.find((x) => x.id === id)?.code ?? "")
        .filter(Boolean),
    });
    seedSegments.push({
      id: `seed-seg-${ag.id}`,
      agentId: ag.id,
      agentCode: ag.code,
      agentName: ag.name,
      lane: ag.lane,
      label: `${ag.laneAlias ?? ag.lane} · ${ag.name}`,
      startMs: idx * 320,
      durationMs: 1400 + idx * 240,
      kind:
        ag.lane === "PLAN"
          ? "plan"
          : ag.lane === "THINK"
            ? "think"
            : ag.lane === "BUILD"
              ? "build"
              : ag.lane === "VERIFY"
                ? "verify"
                : "voice",
    });

    return {
      ...ag,
      status: "DONE" as const,
      tokens: totalTok,
      elapsedMs: 1600 + idx * 310,
      artifact: plan.artifact,
      lines: [
        ...ag.lines,
        ...plan.steps.map((s, sIdx) => ({
          id: `seed-ln-${ag.id}-${sIdx}`,
          ts: seedNow,
          kind: s.kind,
          text: s.text,
        })),
      ],
    };
  });

  return {
    agents: populated,
    masterBlocks: seedBlocks.reverse(),
    segments: seedSegments,
  };
}

export function Workbench() {
  const initialSeed = useMemo(() => buildInitialSeedState(), []);

  const [lang, setLang] = useState<Lang>("en");
  const [isDesktopApp, setIsDesktopApp] = useState(false);

  const [runtimes, setRuntimes] = useState<LocalRuntime[]>(INITIAL_RUNTIMES);
  const [telemetry, setTelemetry] = useState<SystemTelemetry>(INITIAL_TELEMETRY);
  const [refreshingRuntimes, setRefreshingRuntimes] = useState(false);

  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(
    DEFAULT_RECIPE.id
  );
  const [activeProfileLabel, setActiveProfileLabel] = useState<string>(
    "Game Studio Swarm"
  );

  const [agents, setAgents] = useState<MicroAgent[]>(initialSeed.agents);
  const [masterBlocks, setMasterBlocks] = useState<MasterBlock[]>(
    initialSeed.masterBlocks
  );
  const [segments, setSegments] = useState<TimelineSegment[]>(
    initialSeed.segments
  );

  const [prompt, setPrompt] = useState<string>(DEFAULT_RECIPE.defaultPrompt);
  const [mode, setMode] = useState<OrchestrationMode>(DEFAULT_RECIPE.mode);
  const [maxHops, setMaxHops] = useState<number>(DEFAULT_RECIPE.maxHops);
  const [currentHop, setCurrentHop] = useState<number>(2);
  const [useRealLocalCli, setUseRealLocalCli] = useState<boolean>(false);

  const [viewport, setViewport] = useState<ViewportMode>("MATRIX");
  const [focusedAgentId, setFocusedAgentId] = useState<string | null>(
    initialSeed.agents[0]?.id ?? null
  );
  const [zoomedAgentId, setZoomedAgentId] = useState<string | null>(null);
  const [mobileActiveAgentId, setMobileActiveAgentId] = useState<string>(
    initialSeed.agents[0]?.id ?? ""
  );
  const [mobileRailOpen, setMobileRailOpen] = useState<boolean>(false);
  const [masterExpanded, setMasterExpanded] = useState<boolean>(false);
  const [pipeFireCount, setPipeFireCount] = useState<number>(6);

  // Modals
  const [professionsOpen, setProfessionsOpen] = useState(false);
  const [forgeOpen, setForgeOpen] = useState(false);
  const [forgePresetRuntimeId, setForgePresetRuntimeId] = useState<
    string | undefined
  >(undefined);
  const [forgePresetPrompt, setForgePresetPrompt] = useState<
    string | undefined
  >(undefined);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [audioState, setAudioState] = useState<{
    speaking: VoiceQueueItem | null;
    queueLength: number;
    muted: boolean;
    sfxEnabled: boolean;
    rate: number;
    voiceName: string;
    availableVoices: string[];
    level: number;
  }>({
    speaking: null,
    queueLength: 0,
    muted: false,
    sfxEnabled: true,
    rate: 1.08,
    voiceName: "System Default",
    availableVoices: [],
    level: 0,
  });

  const timersRef = useRef<number[]>([]);
  const masterSeqRef = useRef<number>(initialSeed.masterBlocks.length);
  const agentsRef = useRef<MicroAgent[]>(agents);

  useEffect(() => {
    agentsRef.current = agents;
  }, [agents]);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  // Hydrate saved language & detect native Electron macOS shell
  useEffect(() => {
    const saved = window.localStorage.getItem("plm_lang");
    if (saved === "en" || saved === "tr") {
      // Deferred microtask avoids cascading sync setState warning
      queueMicrotask(() => setLang(saved));
    }
    const desktop = Boolean(
      (window as unknown as { plmDesktop?: { isMac?: boolean } }).plmDesktop
        ?.isMac
    );
    if (desktop) {
      queueMicrotask(() => setIsDesktopApp(true));
    }
  }, []);

  const handleLangChange = useCallback((next: Lang) => {
    setLang(next);
    window.localStorage.setItem("plm_lang", next);
    document.documentElement.lang = next;
  }, []);

  useEffect(() => {
    const engine = getAudioEngine();
    return engine.subscribe((snap) => setAudioState(snap));
  }, []);

  const discoverRuntime = useCallback(async () => {
    setRefreshingRuntimes(true);
    try {
      const res = await fetch("/api/runtime/discover", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        runtimes?: LocalRuntime[];
        telemetry?: SystemTelemetry;
      };
      if (data.runtimes) setRuntimes(data.runtimes);
      if (data.telemetry) setTelemetry(data.telemetry);
    } catch {
      // Keep default state
    } finally {
      setRefreshingRuntimes(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/runtime/discover", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            runtimes?: LocalRuntime[];
            telemetry?: SystemTelemetry;
          } | null
        ) => {
          if (cancelled || !data) return;
          if (data.runtimes) setRuntimes(data.runtimes);
          if (data.telemetry) setTelemetry(data.telemetry);
        }
      )
      .catch(() => {});
    return () => {
      cancelled = true;
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const appendLine = useCallback(
    (
      agentId: string,
      kind: MicroAgent["lines"][number]["kind"],
      text: string,
      tokensDelta = 0
    ) => {
      const ts = formatClock();
      setAgents((prev) =>
        prev.map((a) =>
          a.id === agentId
            ? {
                ...a,
                tokens: a.tokens + tokensDelta,
                elapsedMs: a.elapsedMs + (tokensDelta > 0 ? 310 : 120),
                lines: [...a.lines.slice(-140), { id: uid("ln"), ts, kind, text }],
              }
            : a
        )
      );
    },
    []
  );

  const pushMasterBlock = useCallback(
    (
      agent: Pick<MicroAgent, "id" | "code" | "name" | "lane" | "title" | "pipeTo">,
      summary: string,
      content: string,
      pipedFrom?: string
    ) => {
      masterSeqRef.current += 1;
      const seq = masterSeqRef.current;
      const block: MasterBlock = {
        id: uid("mb"),
        seq,
        ts: formatClock(),
        agentId: agent.id,
        agentCode: agent.code,
        agentName: agent.name,
        lane: agent.lane,
        title: agent.title,
        summary,
        content,
        pipedFrom,
        pipedTo: agent.pipeTo
          .map((id) => agentsRef.current.find((a) => a.id === id)?.code ?? "")
          .filter(Boolean),
      };
      setMasterBlocks((prev) => [block, ...prev.slice(0, 59)]);
    },
    []
  );

  const enqueueVoice = useCallback(
    (
      sourceCode: string,
      sourceName: string,
      lane: Lane,
      text: string,
      priority: VoiceQueueItem["priority"] = "SUMMARY"
    ) => {
      getAudioEngine().enqueue({
        id: uid("vc"),
        sourceCode,
        sourceName,
        lane,
        text,
        priority,
        ts: formatClock(),
      });
    },
    []
  );

  const runSingleAgent = useCallback(
    (
      agentSnapshot: MicroAgent,
      taskPrompt: string,
      runMode: OrchestrationMode,
      hop: number,
      incomingContext?: string,
      startDelayMs = 0,
      onComplete?: (payload: string) => void
    ) => {
      const startTimer = window.setTimeout(() => {
        const current =
          agentsRef.current.find((a) => a.id === agentSnapshot.id) ??
          agentSnapshot;

        setAgents((prev) =>
          prev.map((a) =>
            a.id === current.id
              ? { ...a, status: "RUNNING", elapsedMs: 0 }
              : a
          )
        );

        const segStart = Date.now();
        const plan = buildAgentScript(
          current,
          taskPrompt,
          runMode,
          hop,
          incomingContext
        );

        const runSimulated = () => {
          plan.steps.forEach((step) => {
            const tId = window.setTimeout(() => {
              appendLine(current.id, step.kind, step.text, step.tokensDelta ?? 28);
            }, step.delayMs);
            timersRef.current.push(tId);
          });

          const lastDelay =
            (plan.steps[plan.steps.length - 1]?.delayMs ?? 1200) + 320;
          const finishTimer = window.setTimeout(() => {
            const dur = Math.max(850, Date.now() - segStart);
            setAgents((prev) =>
              prev.map((a) =>
                a.id === current.id
                  ? {
                      ...a,
                      status: "DONE",
                      elapsedMs: dur,
                      artifact: plan.artifact,
                    }
                  : a
              )
            );
            setSegments((prev) => [
              ...prev.slice(-30),
              {
                id: uid("seg"),
                agentId: current.id,
                agentCode: current.code,
                agentName: current.name,
                lane: current.lane,
                label: `${current.laneAlias ?? current.lane} (R${hop})`,
                startMs: startDelayMs,
                durationMs: dur,
                kind:
                  current.lane === "PLAN"
                    ? "plan"
                    : current.lane === "THINK"
                      ? "think"
                      : current.lane === "BUILD"
                        ? "build"
                        : current.lane === "VERIFY"
                          ? "verify"
                          : "voice",
              },
            ]);

            if (current.autoMaster) {
              pushMasterBlock(
                current,
                plan.summary,
                plan.artifact.content,
                incomingContext ? "PIPE" : undefined
              );
            }

            if (current.lane === "VOICE" || current.autoVoice) {
              enqueueVoice(
                current.code,
                current.title,
                current.lane,
                plan.voiceLine,
                current.lane === "VOICE" ? "SUMMARY" : "DEBATE"
              );
            } else {
              getAudioEngine().playDoneChime();
            }

            if (onComplete) onComplete(plan.relayPayload);
          }, lastDelay);
          timersRef.current.push(finishTimer);
        };

        if (
          useRealLocalCli &&
          telemetry.mode === "LOCAL_RUNTIME" &&
          current.lane !== "VOICE"
        ) {
          appendLine(
            current.id,
            "sys",
            `Launching local runtime: ${current.runtimeId}...`
          );
          fetch("/api/runtime/execute", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              runtimeId: current.runtimeId,
              prompt: incomingContext
                ? `${taskPrompt}\n\n[ROUTED CONTEXT]: ${incomingContext}`
                : taskPrompt,
              systemPrompt: current.systemPrompt,
            }),
          })
            .then(async (res) => {
              const ct = res.headers.get("content-type") ?? "";
              if (!ct.includes("text/event-stream") || !res.body) {
                appendLine(
                  current.id,
                  "warn",
                  "Local runtime unavailable — switching cleanly to interactive preview."
                );
                runSimulated();
                return;
              }
              const reader = res.body.getReader();
              const decoder = new TextDecoder();
              let buffer = "";
              let collected = "";
              let fellBack = false;

              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const chunks = buffer.split("\n\n");
                buffer = chunks.pop() ?? "";
                for (const chunk of chunks) {
                  const eventMatch = chunk.match(/^event:\s*(.+)$/m);
                  const dataMatch = chunk.match(/^data:\s*(.+)$/m);
                  if (!eventMatch || !dataMatch) continue;
                  const ev = eventMatch[1].trim();
                  const payload = JSON.parse(dataMatch[1]) as Record<
                    string,
                    string | number
                  >;
                  if (ev === "fallback") {
                    fellBack = true;
                    appendLine(
                      current.id,
                      "warn",
                      `Local runtime note (${payload.reason}) — running interactive stream.`
                    );
                    runSimulated();
                    return;
                  }
                  if (ev === "line") {
                    const txt = String(payload.text ?? "");
                    collected += `${txt}\n`;
                    appendLine(
                      current.id,
                      payload.kind === "warn" ? "warn" : "info",
                      txt,
                      18
                    );
                  }
                }
              }

              if (!fellBack) {
                const summary =
                  collected.trim().split("\n")[0]?.slice(0, 140) ||
                  "Local agent completed task.";
                setAgents((prev) =>
                  prev.map((a) =>
                    a.id === current.id
                      ? {
                          ...a,
                          status: "DONE",
                          artifact: {
                            title: `${current.name}_output.md`,
                            format: "markdown",
                            content: collected || summary,
                          },
                        }
                      : a
                  )
                );
                if (current.autoMaster) {
                  pushMasterBlock(current, summary, collected || summary);
                }
                if (onComplete) onComplete(summary);
              }
            })
            .catch(() => {
              runSimulated();
            });
        } else {
          runSimulated();
        }
      }, startDelayMs);

      timersRef.current.push(startTimer);
    },
    [
      appendLine,
      enqueueVoice,
      pushMasterBlock,
      telemetry.mode,
      useRealLocalCli,
    ]
  );

  const handleFirePipe = useCallback(
    (fromId: string, toId: string, customPayload?: string) => {
      const from = agentsRef.current.find((a) => a.id === fromId);
      const to = agentsRef.current.find((a) => a.id === toId);
      if (!from || !to) return;

      getAudioEngine().playPipeSnap();
      setPipeFireCount((c) => c + 1);

      const latestText =
        customPayload ||
        from.artifact?.title ||
        from.lines[from.lines.length - 1]?.text ||
        from.title;

      appendLine(
        from.id,
        "pipe_out",
        `→ Sent to ${to.title}: "${latestText.slice(0, 68)}"`
      );
      appendLine(
        to.id,
        "pipe_in",
        `← Received from ${from.title}: "${latestText.slice(0, 74)}"`
      );

      runSingleAgent(
        to,
        prompt,
        mode,
        Math.min(maxHops, currentHop + 1),
        `[${from.title}] -> ${latestText}`,
        180
      );
    },
    [appendLine, currentHop, maxHops, mode, prompt, runSingleAgent]
  );

  const handleRunSwarm = useCallback(() => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) return;

    clearAllTimers();
    getAudioEngine().clearAll();
    getAudioEngine().playBootTick();
    setSegments([]);
    setCurrentHop(1);

    const list = agentsRef.current;
    setAgents((prev) =>
      prev.map((a) => ({
        ...a,
        status: "IDLE",
        tokens: 0,
        elapsedMs: 0,
        lines: [
          {
            id: uid("boot"),
            ts: formatClock(),
            kind: "sys",
            text: `${a.title} started [${mode}]...`,
          },
        ],
      }))
    );

    if (mode === "PARALLEL" || mode === "ARENA") {
      list.forEach((ag, idx) => {
        runSingleAgent(
          ag,
          mode === "ARENA"
            ? `[COMPARE CANDIDATE ${idx + 1}] ${cleanPrompt}`
            : cleanPrompt,
          mode,
          1,
          undefined,
          idx * 140
        );
      });
      return;
    }

    const laneRank: Record<Lane, number> = {
      PLAN: 0,
      THINK: 1,
      BUILD: 2,
      VERIFY: 3,
      VOICE: 4,
    };
    const ordered = [...list].sort(
      (a, b) => laneRank[a.lane] - laneRank[b.lane]
    );

    let hopCounter = 1;
    const launchStage = (index: number, carriedContext?: string) => {
      const ag = ordered[index];
      if (!ag) return;

      runSingleAgent(
        ag,
        cleanPrompt,
        mode,
        hopCounter,
        carriedContext,
        120,
        (payload) => {
          setPipeFireCount((c) => c + 1);
          getAudioEngine().playPipeSnap();

          if (
            mode === "RELAY" &&
            ag.lane === "BUILD" &&
            hopCounter < maxHops
          ) {
            const critic = ordered.find((x) => x.lane === "THINK");
            if (critic && hopCounter === 2) {
              hopCounter += 1;
              setCurrentHop(hopCounter);
              appendLine(
                ag.id,
                "pipe_out",
                `⇄ Debate Round ${hopCounter}/${maxHops} → sent to ${critic.title} for review`
              );
              runSingleAgent(
                critic,
                `[DEBATE ROUND ${hopCounter}] Review and refine output: ${cleanPrompt}`,
                "RELAY",
                hopCounter,
                payload,
                160,
                (criticReply) => {
                  hopCounter += 1;
                  setCurrentHop(Math.min(maxHops, hopCounter));
                  launchStage(index + 1, criticReply);
                }
              );
              return;
            }
          }

          if (index + 1 < ordered.length) {
            hopCounter = Math.min(maxHops, hopCounter + 1);
            setCurrentHop(hopCounter);
            launchStage(index + 1, payload);
          }
        }
      );
    };

    launchStage(0);
  }, [appendLine, clearAllTimers, maxHops, mode, prompt, runSingleAgent]);

  const handleKillAll = useCallback(() => {
    clearAllTimers();
    getAudioEngine().clearAll();
    getAudioEngine().playAlertPulse();
    setAgents((prev) =>
      prev.map((a) =>
        a.status === "RUNNING" || a.status === "PAUSED"
          ? {
              ...a,
              status: "IDLE",
              lines: [
                ...a.lines,
                {
                  id: uid("kill"),
                  ts: formatClock(),
                  kind: "err",
                  text: "Stopped by user.",
                },
              ],
            }
          : a
      )
    );
  }, [clearAllTimers]);

  const handleBroadcastAll = useCallback(
    (message: string) => {
      getAudioEngine().playPipeSnap();
      agentsRef.current.forEach((ag) => {
        appendLine(ag.id, "stdin", `@all > ${message}`);
      });
      pushMasterBlock(
        {
          id: "user",
          code: "USR",
          name: "operator",
          lane: "PLAN",
          title: "@all Broadcast",
          pipeTo: [],
        },
        `@all: "${message}"`,
        message
      );
      setPrompt("");
    },
    [appendLine, pushMasterBlock]
  );

  const handleSelectRecipe = useCallback(
    (recipe: SwarmRecipe) => {
      clearAllTimers();
      getAudioEngine().clearAll();
      getAudioEngine().playBootTick();
      const hydrated = hydrateRecipeAgents(recipe);
      setActiveRecipeId(recipe.id);
      setActiveProfileLabel(recipe.name);
      setAgents(hydrated);
      setPrompt(recipe.defaultPrompt);
      setMode(recipe.mode);
      setMaxHops(recipe.maxHops);
      setFocusedAgentId(hydrated[0]?.id ?? null);
      setMobileActiveAgentId(hydrated[0]?.id ?? "");
      setZoomedAgentId(null);
      setMobileRailOpen(false);
    },
    [clearAllTimers]
  );

  const handleLoadProfessionSwarm = useCallback(
    (prof: ProfessionEntry) => {
      clearAllTimers();
      getAudioEngine().clearAll();
      getAudioEngine().playBootTick();
      const sector = getSectorById(prof.sectorId);
      const created = createMicroAgentsForProfession(prof, 1);
      setActiveRecipeId(null);
      setActiveProfileLabel(prof.name);
      setAgents(created);
      setPrompt(sector.sampleTask);
      setMode("PIPELINE");
      setFocusedAgentId(created[0]?.id ?? null);
      setMobileActiveAgentId(created[0]?.id ?? "");
      setZoomedAgentId(null);
      setMobileRailOpen(false);
    },
    [clearAllTimers]
  );

  const handleAddProfessionToCurrentSwarm = useCallback(
    (prof: ProfessionEntry) => {
      const nextNum = agentsRef.current.length + 1;
      const code = String(nextNum).padStart(2, "0");
      const sector = getSectorById(prof.sectorId);
      const id = uid("cross");
      const newAgent: MicroAgent = {
        id,
        code,
        name: prof.name.toLowerCase().replace(/[^a-z0-9ğüşıöç]+/gi, "-").slice(0, 14),
        title: prof.name,
        lane: "BUILD",
        laneAlias: sector.buildAlias,
        runtimeId: "claude-code",
        permission: "FULL_WRITE",
        scope: `./${sector.id}/**`,
        systemPrompt: `Act as an expert ${prof.name} collaborating across disciplines with the rest of this team.`,
        status: "IDLE",
        pid: 5100 + nextNum * 7,
        tokens: 0,
        elapsedMs: 0,
        autoMaster: true,
        autoVoice: false,
        pipeTo: agentsRef.current
          .filter((a) => a.lane === "VOICE")
          .map((a) => a.id),
        incomingFrom: [],
        lines: [
          {
            id: uid("init"),
            ts: formatClock(),
            kind: "sys",
            text: `Added specialist to team: ${prof.name}`,
          },
        ],
      };
      setAgents((prev) => [...prev, newAgent]);
      setFocusedAgentId(id);
      setMobileActiveAgentId(id);
      getAudioEngine().playPipeSnap();
    },
    []
  );

  const handleCreateCustomAgent = useCallback(
    (spec: {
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
    }) => {
      const nextNum = agentsRef.current.length + 1;
      const code = String(nextNum).padStart(2, "0");
      const id = uid("custom");
      const newAgent: MicroAgent = {
        id,
        code,
        name: spec.name,
        title: spec.title,
        lane: spec.lane,
        laneAlias: spec.laneAlias,
        runtimeId: spec.runtimeId,
        permission: spec.permission,
        scope: spec.scope,
        systemPrompt: spec.systemPrompt,
        status: "IDLE",
        pid: 5300 + nextNum * 5,
        tokens: 0,
        elapsedMs: 0,
        autoMaster: spec.autoMaster,
        autoVoice: spec.autoVoice,
        pipeTo: spec.pipeTo,
        incomingFrom: [],
        lines: [
          {
            id: uid("init"),
            ts: formatClock(),
            kind: spec.lane === "VOICE" ? "voice" : "sys",
            text: `${spec.title} ready (${spec.runtimeId})`,
          },
        ],
      };
      setAgents((prev) => [...prev, newAgent]);
      setFocusedAgentId(id);
      setMobileActiveAgentId(id);
      getAudioEngine().playPipeSnap();
    },
    []
  );

  const handleTogglePipeRoute = useCallback((fromId: string, toId: string) => {
    if (fromId === toId) return;
    getAudioEngine().playPipeSnap();
    setAgents((prev) =>
      prev.map((a) => {
        if (a.id !== fromId) return a;
        const exists = a.pipeTo.includes(toId);
        return {
          ...a,
          pipeTo: exists
            ? a.pipeTo.filter((x) => x !== toId)
            : [...a.pipeTo, toId],
        };
      })
    );
  }, []);

  const handleDispatchMasterBlock = useCallback(
    (block: MasterBlock, targetAgentId: string) => {
      const target = agentsRef.current.find((a) => a.id === targetAgentId);
      if (!target) return;
      getAudioEngine().playPipeSnap();
      setPipeFireCount((c) => c + 1);

      appendLine(
        target.id,
        "pipe_in",
        `← Master Output #${String(block.seq).padStart(2, "0")} (${block.title}): ${block.summary}`
      );
      setMasterBlocks((prev) =>
        prev.map((b) =>
          b.id === block.id
            ? {
                ...b,
                pipedTo: Array.from(new Set([...b.pipedTo, target.code])),
              }
            : b
        )
      );
      runSingleAgent(
        target,
        `Continue from Master Output #${block.seq}: ${block.summary}`,
        mode,
        Math.min(maxHops, currentHop + 1),
        block.content,
        120
      );
      setFocusedAgentId(target.id);
      setMobileActiveAgentId(target.id);
      setViewport("MATRIX");
    },
    [appendLine, currentHop, maxHops, mode, runSingleAgent]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT";

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      if (e.key === "Escape") {
        setPaletteOpen(false);
        setProfessionsOpen(false);
        setForgeOpen(false);
        setZoomedAgentId(null);
        setMobileRailOpen(false);
        return;
      }

      if (isTyping) return;

      if (e.key === "F1") {
        e.preventDefault();
        setViewport("MATRIX");
      } else if (e.key === "F2") {
        e.preventDefault();
        setViewport("PATCHBAY");
      } else if (e.key === "F3") {
        e.preventDefault();
        setViewport("ARTIFACT");
      } else if (e.key === "F4") {
        e.preventDefault();
        setViewport("TIMELINE");
      } else if (e.key.toLowerCase() === "g") {
        e.preventDefault();
        setProfessionsOpen(true);
      } else if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setForgePresetRuntimeId(undefined);
        setForgePresetPrompt(undefined);
        setForgeOpen(true);
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        setMasterExpanded((v) => !v);
      } else if (e.key.toLowerCase() === "v") {
        e.preventDefault();
        getAudioEngine().setMuted(!audioState.muted);
      } else if (e.key.toLowerCase() === "z" && focusedAgentId) {
        e.preventDefault();
        setZoomedAgentId((prev) =>
          prev === focusedAgentId ? null : focusedAgentId
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [audioState.muted, focusedAgentId]);

  const runningCount = agents.filter((a) => a.status === "RUNNING").length;
  const artifactCount = agents.filter((a) => Boolean(a.artifact)).length;
  const zoomedAgent = zoomedAgentId
    ? agents.find((a) => a.id === zoomedAgentId) ?? null
    : null;
  const t = DICT[lang];

  const gridColsClass =
    agents.length <= 2
      ? "lg:grid-cols-2"
      : agents.length === 4
        ? "lg:grid-cols-2"
        : "lg:grid-cols-2 2xl:grid-cols-3";

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-canvas text-ink-primary">
      <TopTelemetryBar
        lang={lang}
        onLangChange={handleLangChange}
        isDesktopApp={isDesktopApp}
        activeProfileLabel={activeProfileLabel}
        viewport={viewport}
        onViewportChange={setViewport}
        telemetry={telemetry}
        runningCount={runningCount}
        totalCount={agents.length}
        artifactCount={artifactCount}
        voiceMuted={audioState.muted}
        voiceSpeaking={Boolean(audioState.speaking)}
        onToggleVoiceMute={() => getAudioEngine().setMuted(!audioState.muted)}
        onOpenProfessions={() => setProfessionsOpen(true)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onKillAll={handleKillAll}
        onToggleMobileRail={() => setMobileRailOpen((v) => !v)}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Left Rail */}
        <div className="hidden w-[280px] shrink-0 lg:block">
          <LeftAgentRail
            lang={lang}
            runtimes={runtimes}
            agents={agents}
            recipes={SWARM_RECIPES}
            activeRecipeId={activeRecipeId}
            focusedAgentId={focusedAgentId}
            onSelectRecipe={handleSelectRecipe}
            onFocusAgent={(id) => {
              setFocusedAgentId(id);
              setMobileActiveAgentId(id);
              setViewport("MATRIX");
            }}
            onRemoveAgent={(id) =>
              setAgents((prev) => prev.filter((a) => a.id !== id))
            }
            onQuickSpawnFromRuntime={(rt) => {
              setForgePresetRuntimeId(rt.id);
              setForgePresetPrompt(undefined);
              setForgeOpen(true);
            }}
            onOpenForge={() => {
              setForgePresetRuntimeId(undefined);
              setForgePresetPrompt(undefined);
              setForgeOpen(true);
            }}
            onOpenProfessions={() => setProfessionsOpen(true)}
            onRefreshRuntimes={discoverRuntime}
            refreshing={refreshingRuntimes}
          />
        </div>

        {/* Mobile Slide-Over Drawer */}
        {mobileRailOpen && (
          <div
            onClick={() => setMobileRailOpen(false)}
            className="fixed inset-0 z-40 flex bg-black/70 lg:hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="h-full w-[290px] max-w-[85vw]"
            >
              <LeftAgentRail
                lang={lang}
                runtimes={runtimes}
                agents={agents}
                recipes={SWARM_RECIPES}
                activeRecipeId={activeRecipeId}
                focusedAgentId={focusedAgentId}
                onSelectRecipe={handleSelectRecipe}
                onFocusAgent={(id) => {
                  setFocusedAgentId(id);
                  setMobileActiveAgentId(id);
                  setViewport("MATRIX");
                  setMobileRailOpen(false);
                }}
                onRemoveAgent={(id) =>
                  setAgents((prev) => prev.filter((a) => a.id !== id))
                }
                onQuickSpawnFromRuntime={(rt) => {
                  setForgePresetRuntimeId(rt.id);
                  setForgePresetPrompt(undefined);
                  setForgeOpen(true);
                  setMobileRailOpen(false);
                }}
                onOpenForge={() => {
                  setForgePresetRuntimeId(undefined);
                  setForgePresetPrompt(undefined);
                  setForgeOpen(true);
                  setMobileRailOpen(false);
                }}
                onOpenProfessions={() => {
                  setProfessionsOpen(true);
                  setMobileRailOpen(false);
                }}
                onRefreshRuntimes={discoverRuntime}
                refreshing={refreshingRuntimes}
              />
            </div>
          </div>
        )}

        {/* Main Center Workspace */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <CommandBar
            lang={lang}
            prompt={prompt}
            onPromptChange={setPrompt}
            mode={mode}
            onModeChange={setMode}
            maxHops={maxHops}
            onMaxHopsChange={setMaxHops}
            currentHop={currentHop}
            useRealLocalCli={useRealLocalCli}
            onToggleRealLocalCli={() => setUseRealLocalCli((v) => !v)}
            telemetryMode={telemetry.mode}
            agents={agents}
            isRunning={runningCount > 0}
            onRunSwarm={handleRunSwarm}
            onBroadcastAll={handleBroadcastAll}
          />

          {viewport === "MATRIX" && (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* Mobile Agent Tab Bar */}
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-hairline bg-canvas px-3 py-2 lg:hidden">
                {agents.map((ag) => {
                  const meta = LANE_META[ag.lane];
                  const active =
                    (mobileActiveAgentId || agents[0]?.id) === ag.id;
                  return (
                    <button
                      key={ag.id}
                      type="button"
                      onClick={() => {
                        setMobileActiveAgentId(ag.id);
                        setFocusedAgentId(ag.id);
                      }}
                      style={{
                        borderColor: active ? meta.hex : undefined,
                        color: active ? meta.hex : undefined,
                      }}
                      className={`flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium ${
                        active
                          ? "bg-elevated"
                          : "border-hairline bg-pane text-ink-secondary"
                      }`}
                    >
                      <span>{ag.laneAlias ?? t.lanes[ag.lane]}</span>
                      {ag.status === "RUNNING" && (
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.hex }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {zoomedAgent ? (
                <div className="flex min-h-0 flex-1 flex-col p-3">
                  <TerminalPane
                    lang={lang}
                    agent={zoomedAgent}
                    allAgents={agents}
                    focused
                    zoomed
                    onFocus={() => setFocusedAgentId(zoomedAgent.id)}
                    onToggleZoom={() => setZoomedAgentId(null)}
                    onTogglePause={() =>
                      setAgents((prev) =>
                        prev.map((a) =>
                          a.id === zoomedAgent.id
                            ? {
                                ...a,
                                status:
                                  a.status === "PAUSED" ? "RUNNING" : "PAUSED",
                              }
                            : a
                        )
                      )
                    }
                    onKill={() =>
                      setAgents((prev) =>
                        prev.map((a) =>
                          a.id === zoomedAgent.id
                            ? { ...a, status: "IDLE" }
                            : a
                        )
                      )
                    }
                    onSendStdin={(txt) => {
                      appendLine(zoomedAgent.id, "stdin", `> ${txt}`);
                      runSingleAgent(
                        zoomedAgent,
                        txt,
                        mode,
                        currentHop,
                        txt,
                        120
                      );
                    }}
                    onPipeNow={(targetId) =>
                      handleFirePipe(zoomedAgent.id, targetId)
                    }
                    onTogglePipeRoute={(targetId) =>
                      handleTogglePipeRoute(zoomedAgent.id, targetId)
                    }
                    onPushToMaster={() => {
                      const last =
                        zoomedAgent.lines[zoomedAgent.lines.length - 1]?.text ??
                        zoomedAgent.title;
                      pushMasterBlock(
                        zoomedAgent,
                        last,
                        zoomedAgent.artifact?.content ?? last
                      );
                      getAudioEngine().playPipeSnap();
                    }}
                    onSpeakNow={() => {
                      const last =
                        zoomedAgent.lines[zoomedAgent.lines.length - 1]?.text ??
                        zoomedAgent.title;
                      enqueueVoice(
                        zoomedAgent.code,
                        zoomedAgent.title,
                        zoomedAgent.lane,
                        `${zoomedAgent.title}: ${last}`,
                        "ALERT"
                      );
                    }}
                  />
                </div>
              ) : (
                <div
                  className={`grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 ${gridColsClass}`}
                >
                  {agents.map((ag) => {
                    const isMobileShown =
                      (mobileActiveAgentId || agents[0]?.id) === ag.id;
                    return (
                      <div
                        key={ag.id}
                        className={`${
                          isMobileShown ? "flex" : "hidden lg:flex"
                        } min-h-0 flex-col`}
                      >
                        <TerminalPane
                          lang={lang}
                          agent={ag}
                          allAgents={agents}
                          focused={focusedAgentId === ag.id}
                          zoomed={false}
                          onFocus={() => setFocusedAgentId(ag.id)}
                          onToggleZoom={() => setZoomedAgentId(ag.id)}
                          onTogglePause={() =>
                            setAgents((prev) =>
                              prev.map((a) =>
                                a.id === ag.id
                                  ? {
                                      ...a,
                                      status:
                                        a.status === "PAUSED"
                                          ? "RUNNING"
                                          : "PAUSED",
                                    }
                                  : a
                              )
                            )
                          }
                          onKill={() =>
                            setAgents((prev) =>
                              prev.map((a) =>
                                a.id === ag.id ? { ...a, status: "IDLE" } : a
                              )
                            )
                          }
                          onSendStdin={(txt) => {
                            appendLine(ag.id, "stdin", `> ${txt}`);
                            runSingleAgent(ag, txt, mode, currentHop, txt, 120);
                          }}
                          onPipeNow={(targetId) =>
                            handleFirePipe(ag.id, targetId)
                          }
                          onTogglePipeRoute={(targetId) =>
                            handleTogglePipeRoute(ag.id, targetId)
                          }
                          onPushToMaster={() => {
                            const last =
                              ag.lines[ag.lines.length - 1]?.text ?? ag.title;
                            pushMasterBlock(
                              ag,
                              last,
                              ag.artifact?.content ?? last
                            );
                            getAudioEngine().playPipeSnap();
                          }}
                          onSpeakNow={() => {
                            const last =
                              ag.lines[ag.lines.length - 1]?.text ?? ag.title;
                            enqueueVoice(
                              ag.code,
                              ag.title,
                              ag.lane,
                              `${ag.title}: ${last}`,
                              "ALERT"
                            );
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {viewport === "PATCHBAY" && (
            <ViewportPatchbay
              lang={lang}
              agents={agents}
              onTogglePipeRoute={handleTogglePipeRoute}
              onFirePipe={(fromId, toId) => handleFirePipe(fromId, toId)}
              onFocusAgentInMatrix={(id) => {
                setFocusedAgentId(id);
                setMobileActiveAgentId(id);
                setViewport("MATRIX");
              }}
            />
          )}

          {viewport === "ARTIFACT" && (
            <ViewportArtifactRoom
              lang={lang}
              agents={agents}
              onPushAgentToMaster={(agentId) => {
                const ag = agents.find((a) => a.id === agentId);
                if (!ag || !ag.artifact) return;
                pushMasterBlock(
                  ag,
                  ag.artifact.title,
                  ag.artifact.content
                );
                getAudioEngine().playPipeSnap();
              }}
              onSpeakAgent={(agentId) => {
                const ag = agents.find((a) => a.id === agentId);
                if (!ag) return;
                enqueueVoice(
                  ag.code,
                  ag.title,
                  ag.lane,
                  `${ag.title}: ${ag.artifact?.title ?? ag.title}`,
                  "ALERT"
                );
              }}
            />
          )}

          {viewport === "TIMELINE" && (
            <ViewportTimeline lang={lang} agents={agents} segments={segments} />
          )}

          <VoiceMonitorBar
            lang={lang}
            speaking={audioState.speaking}
            queueLength={audioState.queueLength}
            muted={audioState.muted}
            sfxEnabled={audioState.sfxEnabled}
            rate={audioState.rate}
            voiceName={audioState.voiceName}
            availableVoices={audioState.availableVoices}
            level={audioState.level}
            onToggleMute={() => getAudioEngine().setMuted(!audioState.muted)}
            onToggleSfx={() =>
              getAudioEngine().setSfxEnabled(!audioState.sfxEnabled)
            }
            onSkip={() => getAudioEngine().skip()}
            onChangeRate={(r) => getAudioEngine().setRate(r)}
            onChangeVoice={(v) => getAudioEngine().setVoice(v)}
            onTestVoice={() => {
              getAudioEngine().setMuted(false);
              getAudioEngine().playPipeSnap();
              enqueueVoice(
                "06",
                "Voice Studio",
                "VOICE",
                t.voice.testUtterance,
                "ALERT"
              );
            }}
          />

          <MasterOutputBus
            lang={lang}
            blocks={masterBlocks}
            agents={agents}
            expanded={masterExpanded}
            onToggleExpand={() => setMasterExpanded((v) => !v)}
            onDispatchBlockToAgent={handleDispatchMasterBlock}
            onSpeakBlock={(block) => {
              getAudioEngine().setMuted(false);
              enqueueVoice(
                block.agentCode,
                block.title,
                block.lane,
                block.summary,
                "ALERT"
              );
            }}
            onForkAgentFromBlock={(block) => {
              setForgePresetRuntimeId("claude-code");
              setForgePresetPrompt(
                `Build on Master Output #${block.seq} (${block.title}):\n${block.summary}`
              );
              setForgeOpen(true);
            }}
            onClearBlocks={() => setMasterBlocks([])}
          />
        </main>
      </div>

      <KeybindFooter
        lang={lang}
        viewport={viewport}
        onViewportChange={setViewport}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenProfessions={() => setProfessionsOpen(true)}
        onOpenForge={() => {
          setForgePresetRuntimeId(undefined);
          setForgePresetPrompt(undefined);
          setForgeOpen(true);
        }}
        onToggleMasterExpand={() => setMasterExpanded((v) => !v)}
        onToggleVoiceMute={() => getAudioEngine().setMuted(!audioState.muted)}
        runningCount={runningCount}
        masterCount={masterBlocks.length}
        pipeFireCount={pipeFireCount}
      />

      <ProfessionPickerModal
        lang={lang}
        open={professionsOpen}
        onClose={() => setProfessionsOpen(false)}
        onLoadProfessionSwarm={handleLoadProfessionSwarm}
        onAddProfessionToCurrentSwarm={handleAddProfessionToCurrentSwarm}
      />

      <MicroAgentForge
        key={`${lang}-${forgePresetRuntimeId ?? "def"}-${forgePresetPrompt?.slice(0, 12) ?? "def"}-${forgeOpen}`}
        lang={lang}
        open={forgeOpen}
        onClose={() => setForgeOpen(false)}
        runtimes={runtimes}
        existingAgents={agents}
        initialRuntimeId={forgePresetRuntimeId}
        initialPrompt={forgePresetPrompt}
        onCreateAgent={handleCreateCustomAgent}
      />

      <CommandPalette
        lang={lang}
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onRunSwarm={handleRunSwarm}
        onOpenProfessions={() => setProfessionsOpen(true)}
        onOpenForge={() => setForgeOpen(true)}
        onSwitchViewport={setViewport}
        onSelectRecipe={handleSelectRecipe}
        onSelectProfession={handleLoadProfessionSwarm}
        onToggleVoiceMute={() => getAudioEngine().setMuted(!audioState.muted)}
        onKillAll={handleKillAll}
      />
    </div>
  );
}
