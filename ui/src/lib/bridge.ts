import type {
  BatchApplyItem,
  CheckpointRecord,
  EngineEvent,
  ExecutionMode,
  FileDiffPreview,
  GitStatusSummary,
  McpServerConfig,
  McpServerStatus,
  McpToolCallResult,
  ProjectEnvironment,
  ProjectVerificationResult,
  RunStrategy,
  StageModelConfig,
  SystemSnapshot,
  WorkspaceFileEntry,
} from "./types";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

export async function discoverSystem(
  workspace?: string,
  forceRefresh = false
): Promise<SystemSnapshot> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<SystemSnapshot>("cmd_discover_system", {
      workspace: workspace ?? null,
      forceRefresh,
    });
  }

  // Clean browser-dev fallback
  return {
    runtimes: [
      {
        id: "ollama:qwen3.5:9b",
        name: "Ollama · qwen3.5:9b",
        command: "ollama",
        category: "ollama",
        version: "7.6 GB · mlx",
        status: "READY",
        capabilities: ["completion", "vision", "tools", "thinking"],
        note: "Apple Silicon MLX model (native Rust streaming)",
      },
      {
        id: "ollama:gemma4:12b",
        name: "Ollama · gemma4:12b",
        command: "ollama",
        category: "ollama",
        version: "7.7 GB · mlx",
        status: "READY",
        capabilities: ["completion", "thinking"],
        note: "Apple Silicon deep critic model",
      },
      {
        id: "cli:opencode",
        name: "OpenCode",
        command: "opencode",
        category: "cli",
        version: "2.6.7",
        status: "READY",
        capabilities: ["cli", "code"],
        note: "Open-source local coding agent",
      },
      {
        id: "voice:macos",
        name: "macOS Native Voice",
        command: "say",
        category: "voice",
        version: "native",
        status: "READY",
        capabilities: ["tts", "en", "tr"],
        note: "Zero-API-key Apple voice synthesis",
      },
    ],
    ollamaModels: ["qwen3.5:9b", "gemma4:12b"],
    ollamaOnline: true,
    workspacePath: "./workspace",
    cpuCores: 10,
    memoryGb: 24,
    arch: "aarch64",
    osName: "macos",
  };
}

export async function subscribeEngineEvents(
  handler: (event: EngineEvent) => void
): Promise<() => void> {
  if (isTauriRuntime()) {
    const { listen } = await import("@tauri-apps/api/event");
    const unlisten = await listen<EngineEvent>("plm:event", (ev) => {
      handler(ev.payload);
    });
    return unlisten;
  }
  const listener = (e: Event) => {
    const custom = e as CustomEvent<EngineEvent>;
    handler(custom.detail);
  };
  window.addEventListener("plm-browser-event", listener);
  return () => window.removeEventListener("plm-browser-event", listener);
}

function emitBrowserEvent(ev: EngineEvent) {
  window.dispatchEvent(new CustomEvent("plm-browser-event", { detail: ev }));
}

export async function startRun(payload: {
  runId: string;
  prompt: string;
  lang: "en" | "tr";
  strategy: RunStrategy;
  professionName: string;
  professionRolePrompt: string;
  preferredModel?: string | null;
  voiceEnabled: boolean;
  workspacePath?: string | null;
  history: Array<{ role: string; content: string }>;
  stageModels?: StageModelConfig;
  executionMode?: ExecutionMode;
  attachedFiles?: string[];
  maxTurns?: number;
  autoBuildCheckConfirmed?: boolean;
  enabledMcpServers?: string[];
  contextWindow?: number | null;
}): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("cmd_start_run", {
      request: {
        runId: payload.runId,
        prompt: payload.prompt,
        lang: payload.lang,
        strategy: payload.strategy,
        professionName: payload.professionName,
        professionRolePrompt: payload.professionRolePrompt,
        preferredModel: payload.preferredModel ?? null,
        voiceEnabled: payload.voiceEnabled,
        workspacePath: payload.workspacePath ?? null,
        history: payload.history,
        stageModels: payload.stageModels ?? {},
        executionMode: payload.executionMode ?? "approved",
        attachedFiles: payload.attachedFiles ?? [],
        maxTurns: payload.maxTurns ?? null,
        autoBuildCheckConfirmed: payload.autoBuildCheckConfirmed ?? false,
        enabledMcpServers: payload.enabledMcpServers ?? [],
        contextWindow: payload.contextWindow ?? null,
      },
    });
  }

  // Browser preview simulation when testing UI in Vite dev server outside Tauri
  const rid = payload.runId;
  const isTr = payload.lang === "tr";
  const isVibe = payload.strategy === "vibecoder";
  emitBrowserEvent({
    type: "run_started",
    run_id: rid,
    resolved_strategy: isVibe ? "vibecoder_swarm" : "background_swarm",
    primary_model: "qwen3.5:9b",
  });

  setTimeout(() => {
    emitBrowserEvent({
      type: "brain_step",
      run_id: rid,
      step: {
        id: "plan",
        lane: "PLAN",
        title: isTr ? "Planlama Ajanı" : "Planner Agent",
        model: "qwen3.5:9b",
        status: "DONE",
        summary: isTr
          ? "Mimari plan ve adım listesi oluşturuldu"
          : "Drafted architecture & step blueprint",
        detail: `• Goal: ${payload.prompt}\n• Role: ${payload.professionName}\n• Strategy: ${payload.strategy}`,
        elapsedMs: 620,
      },
    });
  }, 300);

  setTimeout(() => {
    emitBrowserEvent({
      type: "brain_step",
      run_id: rid,
      step: {
        id: "think",
        lane: "THINK",
        title: isTr ? "Düşünme & Kritik Ajanı" : "Think & Critic Agent",
        model: "gemma4:12b",
        status: "DONE",
        summary: isTr
          ? "Kenar durumlar ve erişilebilirlik kontrol edildi"
          : "Checked edge cases & UX clarity",
        detail:
          "• Verified clean keyboard focus & contrast\n• Confirmed zero external CDN dependency",
        elapsedMs: 740,
      },
    });
  }, 650);

  setTimeout(() => {
    const sampleHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0b0d11; color:#f0f3f7; font-family:-apple-system,system-ui,sans-serif; }
  .card { width:320px; padding:28px; border-radius:16px; background:#12151c; border:1px solid #232936; text-align:center; }
  .time { font-size:54px; font-weight:700; letter-spacing:-0.03em; margin:16px 0; font-variant-numeric:tabular-nums; }
  .row { display:flex; gap:10px; justify-content:center; }
  button { padding:10px 18px; border-radius:8px; border:1px solid #363f52; background:#191d27; color:#f0f3f7; font-weight:600; cursor:pointer; }
  button.primary { background:#4ade80; color:#0b0d11; border-color:#4ade80; }
</style>
</head>
<body>
  <div class="card">
    <div style="font-size:12px;color:#e8b04b;font-weight:600;letter-spacing:0.08em;">FOCUS TIMER</div>
    <div class="time" id="t">25:00</div>
    <div class="row">
      <button class="primary" onclick="toggle()">Start / Pause</button>
      <button onclick="reset()">Reset</button>
    </div>
  </div>
  <script>
    let sec = 1500, id = null;
    const render = () => {
      const m = String(Math.floor(sec/60)).padStart(2,'0');
      const s = String(sec%60).padStart(2,'0');
      document.getElementById('t').textContent = m + ':' + s;
    };
    function toggle(){ if(id){ clearInterval(id); id=null; } else { id=setInterval(()=>{ if(sec>0){ sec--; render(); } },1000); } }
    function reset(){ clearInterval(id); id=null; sec=1500; render(); }
  </script>
</body>
</html>`;

    const responseText = isVibe
      ? `${isTr ? "Arka plan planlayıcı ve eleştirmen onayından geçen canlı Focus Timer hazır. Sağdaki **Vibecoder → Canlı Önizleme** panelinde hemen test edebilir veya klasörüne güvenle kaydedebilirsin." : "Your interactive Focus Timer is built and verified by the background Planner and Critic. Test it live in the **Vibecoder → Live Preview** panel or save it safely to your folder."}\n\n\`\`\`html focus-timer.html\n${sampleHtml}\n\`\`\``
      : isTr
        ? `### ${payload.professionName} Özeti\n\nArka planda **qwen3.5:9b** planı çıkardı, **gemma4:12b** riskleri ve kalite kriterlerini denetledi.\n\n- **Odak:** ${payload.prompt}\n- **Yaklaşım:** Adım adım uygulanabilir, sade ve ölçülebilir teslimat.\n- **Sonraki Adım:** İstersen sağ üstten **Beyin (⌘E)** çekmecesini açarak ajanların iç notlarını görebilirsin.`
        : `### ${payload.professionName} Summary\n\nIn the background, **qwen3.5:9b** mapped the blueprint and **gemma4:12b** reviewed edge cases.\n\n- **Goal:** ${payload.prompt}\n- **Approach:** Clean, high-craft, immediately actionable deliverable.\n- **Next:** Open **Brain (⌘E)** anytime to inspect each background agent's reasoning.`;

    emitBrowserEvent({
      type: "chat_delta",
      run_id: rid,
      delta: responseText,
    });

    if (isVibe) {
      emitBrowserEvent({
        type: "artifact_ready",
        run_id: rid,
        artifact: {
          id: `art-${Date.now()}`,
          title: "focus-timer.html",
          language: "html",
          filePath: "focus-timer.html",
          content: sampleHtml,
          previewHtml: sampleHtml,
        },
      });
    }

    emitBrowserEvent({
      type: "brain_step",
      run_id: rid,
      step: {
        id: "build",
        lane: "BUILD",
        title: isVibe ? "Vibecoder Builder" : isTr ? "Üretim Ajanı" : "Builder Agent",
        model: "qwen3.5:9b",
        status: "DONE",
        summary: isVibe ? "1 live preview artifact" : "1.1s",
        detail: "Completed clean final response.",
        elapsedMs: 1120,
      },
    });
    emitBrowserEvent({
      type: "brain_step",
      run_id: rid,
      step: {
        id: "format-check",
        lane: "VERIFY",
        title: isTr ? "Biçim Kontrolü" : "Format Check",
        model: "local-parser",
        status: "DONE",
        summary: isTr
          ? "Kod blokları dengeli · Derleme testi değil"
          : "Markdown fences balanced · Not a build check",
        detail: "Markdown fence check only. Use Build Check for real compilation.",
        elapsedMs: 1,
      },
    });
    emitBrowserEvent({
      type: "run_finished",
      run_id: rid,
      elapsed_ms: 1450,
      cancelled: false,
    });
  }, 1050);

  return rid;
}

export async function cancelRun(runId?: string): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("cmd_cancel_run", { runId: runId ?? null });
  }
}

export async function speakText(text: string, lang: "en" | "tr"): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("cmd_speak_text", { text, lang, rate: 1.08 });
    return;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "tr" ? "tr-TR" : "en-US";
    u.rate = 1.06;
    window.speechSynthesis.speak(u);
  }
}

export async function stopVoice(): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("cmd_stop_voice");
    return;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export async function setWorkspace(workspace: string): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("cmd_set_workspace", { workspace });
  }
  return workspace;
}

export async function verifyWorkspace(
  workspace: string,
  confirmed: boolean
): Promise<ProjectVerificationResult> {
  if (!confirmed) {
    throw new Error(
      "Build Check requires explicit confirmation before executing project scripts."
    );
  }
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<ProjectVerificationResult>("cmd_verify_workspace", {
      workspace,
      confirmed,
    });
  }
  return {
    commandDisplay: "browser preview (no local shell)",
    exitCode: 0,
    passed: true,
    elapsedMs: 1,
    output: "Run inside the native macOS app to execute real cargo check / npm run build.",
  };
}

export async function listWorkspaceFiles(
  workspace: string
): Promise<WorkspaceFileEntry[]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<WorkspaceFileEntry[]>("cmd_list_workspace_files", {
      workspace,
    });
  }
  return [
    { relPath: "crates/plm-core/src/orchestrator.rs", isDir: false, sizeBytes: 11420 },
    { relPath: "src-tauri/src/lib.rs", isDir: false, sizeBytes: 4120 },
    { relPath: "ui/src/App.tsx", isDir: false, sizeBytes: 8910 },
    { relPath: "README.md", isDir: false, sizeBytes: 4200 },
  ];
}

export async function applyVibecodeFile(
  workspace: string,
  relPath: string,
  content: string,
  label: string
): Promise<CheckpointRecord> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<CheckpointRecord>("cmd_apply_vibecode_file", {
      workspace,
      relPath,
      content,
      label,
    });
  }
  return {
    id: `cp-${Date.now().toString(36).slice(-6)}`,
    createdAt: new Date().toLocaleTimeString(),
    filePath: relPath,
    workspacePath: workspace,
    existedBefore: false,
    label,
  };
}

export async function listCheckpoints(): Promise<CheckpointRecord[]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<CheckpointRecord[]>("cmd_list_checkpoints");
  }
  return [];
}

export async function undoCheckpoint(checkpointId: string): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("cmd_undo_checkpoint", { checkpointId });
  }
  return checkpointId;
}

export async function loadSessions(): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("cmd_load_sessions");
  }
  return window.localStorage.getItem("plm_v2_sessions") ?? "[]";
}

export async function saveSessions(payload: string): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("cmd_save_sessions", { payload });
    return;
  }
  window.localStorage.setItem("plm_v2_sessions", payload);
}

export async function pickWorkspaceFolder(
  defaultPath?: string | null
): Promise<string | null> {
  if (isTauriRuntime()) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const selected = await open({
      directory: true,
      multiple: false,
      defaultPath: defaultPath ?? undefined,
    });
    return typeof selected === "string" ? selected : null;
  }
  return null;
}

export async function getDesktopDir(): Promise<string | null> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string | null>("cmd_get_desktop_dir");
  }
  return null;
}

export async function listRecentWorkspaces(): Promise<string[]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string[]>("cmd_list_recent_workspaces");
  }
  return [];
}

export async function getGitStatus(
  workspace: string
): Promise<GitStatusSummary> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<GitStatusSummary>("cmd_get_git_status", { workspace });
  }
  return { isRepo: false, branch: null, detached: false, dirtyCount: 0 };
}

export async function checkProjectRules(
  workspace: string
): Promise<string | null> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string | null>("cmd_check_project_rules", { workspace });
  }
  return null;
}

export async function detectProjectEnv(
  workspace: string
): Promise<ProjectEnvironment> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<ProjectEnvironment>("cmd_detect_project_env", { workspace });
  }
  return {
    kind: "generic",
    unityVersion: null,
    installedApps: ["vscode", "finder"],
  };
}

export async function previewFileDiff(
  workspace: string,
  relPath: string,
  content: string
): Promise<FileDiffPreview> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<FileDiffPreview>("cmd_preview_file_diff", {
      workspace,
      relPath,
      content,
    });
  }
  const lines = content.split("\n");
  return {
    relPath,
    existedBefore: false,
    addedLines: lines.length,
    removedLines: 0,
    truncated: false,
    unifiedDiff: `--- /dev/null\n+++ b/${relPath}\n${lines.map((l) => `+${l}`).join("\n")}\n`,
  };
}

export async function applyBatchFiles(
  workspace: string,
  items: BatchApplyItem[],
  label: string
): Promise<[string, CheckpointRecord[]]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<[string, CheckpointRecord[]]>("cmd_apply_batch_files", {
      workspace,
      items,
      label,
    });
  }
  const batchId = `batch-${Date.now().toString(36).slice(-6)}`;
  return [
    batchId,
    items.map((it, i) => ({
      id: `cp-${i}-${Date.now().toString(36).slice(-4)}`,
      createdAt: new Date().toLocaleTimeString(),
      filePath: it.relPath,
      workspacePath: workspace,
      existedBefore: false,
      batchId,
      label,
    })),
  ];
}

export async function undoBatch(batchId: string): Promise<string[]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string[]>("cmd_undo_batch", { batchId });
  }
  return [];
}

export async function openInDesktopApp(
  workspace: string,
  appId: "vscode" | "cursor" | "unity" | "finder",
  relPath?: string,
  line?: number
): Promise<string> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("cmd_open_in_desktop_app", {
      workspace,
      appId,
      relPath: relPath ?? null,
      line: line ?? null,
    });
  }
  return `Preview: open ${appId}`;
}

export async function listMcpServers(): Promise<McpServerConfig[]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<McpServerConfig[]>("cmd_list_mcp_servers");
  }
  return [];
}

export async function listMcpStatuses(): Promise<McpServerStatus[]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<McpServerStatus[]>("cmd_list_mcp_statuses");
  }
  return [];
}

export async function saveMcpServer(
  server: McpServerConfig
): Promise<McpServerConfig[]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<McpServerConfig[]>("cmd_save_mcp_server", { server });
  }
  return [server];
}

export async function deleteMcpServer(
  serverId: string
): Promise<McpServerConfig[]> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<McpServerConfig[]>("cmd_delete_mcp_server", { serverId });
  }
  return [];
}

export async function connectMcpServer(
  serverId: string
): Promise<McpServerStatus> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<McpServerStatus>("cmd_connect_mcp_server", { serverId });
  }
  throw new Error("MCP stdio servers require native macOS app runtime.");
}

export async function disconnectMcpServer(serverId: string): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("cmd_disconnect_mcp_server", { serverId });
  }
}

export async function callMcpTool(
  serverId: string,
  toolName: string,
  argumentsJson: string,
  confirmed: boolean
): Promise<McpToolCallResult> {
  if (!confirmed) {
    throw new Error("Manual MCP tool call requires explicit confirmation.");
  }
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<McpToolCallResult>("cmd_call_mcp_tool", {
      serverId,
      toolName,
      argumentsJson,
      confirmed,
    });
  }
  throw new Error("MCP stdio servers require native macOS app runtime.");
}

export async function resolveMcpApproval(
  runId: string,
  callId: string,
  approved: boolean
): Promise<void> {
  if (isTauriRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("cmd_resolve_mcp_approval", { runId, callId, approved });
  }
}
