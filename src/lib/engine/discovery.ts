import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { LocalRuntime, SystemTelemetry } from "@/lib/engine/types";

const execFileAsync = promisify(execFile);

export function getEnrichedEnv(): NodeJS.ProcessEnv {
  const home = os.homedir();
  const extraPaths = [
    "/opt/homebrew/bin",
    "/opt/homebrew/sbin",
    "/usr/local/bin",
    path.join(home, ".opencode/bin"),
    path.join(home, ".local/bin"),
    path.join(home, ".npm-global/bin"),
    path.join(home, ".bun/bin"),
    path.join(home, ".cargo/bin"),
  ];
  const current = process.env.PATH ?? "/usr/bin:/bin:/usr/sbin:/sbin";
  const merged = Array.from(
    new Set([...extraPaths, ...current.split(":").filter(Boolean)])
  ).join(":");
  return { ...process.env, PATH: merged };
}

interface CliProbe {
  id: string;
  name: string;
  command: string;
  versionArgs: string[];
  note: string;
  category: LocalRuntime["category"];
}

const CLI_PROBES: CliProbe[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    command: "claude",
    versionArgs: ["--version"],
    note: "Anthropic CLI · Coding & architecture",
    category: "cli",
  },
  {
    id: "gemini-cli",
    name: "Gemini CLI",
    command: "gemini",
    versionArgs: ["--version"],
    note: "Google CLI · Long-context planning",
    category: "cli",
  },
  {
    id: "codex",
    name: "OpenAI Codex",
    command: "codex",
    versionArgs: ["--version"],
    note: "OpenAI CLI · Fast parallel creation",
    category: "cli",
  },
  {
    id: "opencode",
    name: "OpenCode",
    command: "opencode",
    versionArgs: ["--version"],
    note: "Open-source local terminal agent",
    category: "cli",
  },
  {
    id: "aider",
    name: "Aider",
    command: "aider",
    versionArgs: ["--version"],
    note: "Git-diff focused local pair coder",
    category: "cli",
  },
];

async function probeBinary(
  probe: CliProbe,
  env: NodeJS.ProcessEnv
): Promise<LocalRuntime> {
  const start = Date.now();
  try {
    const { stdout } = await execFileAsync(probe.command, probe.versionArgs, {
      timeout: 1500,
      env,
    });
    const firstLine = stdout.trim().split("\n")[0]?.slice(0, 26) || "installed";
    return {
      id: probe.id,
      name: probe.name,
      command: probe.command,
      category: probe.category,
      version: firstLine,
      status: "READY",
      latencyMs: Date.now() - start,
      note: probe.note,
    };
  } catch {
    return {
      id: probe.id,
      name: probe.name,
      command: probe.command,
      category: probe.category,
      version: "not installed",
      status: "OFFLINE",
      note: probe.note,
    };
  }
}

async function probeOllama(env: NodeJS.ProcessEnv): Promise<LocalRuntime[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1100);
  try {
    const res = await fetch("http://127.0.0.1:11434/api/tags", {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error("Ollama offline");
    const data = (await res.json()) as {
      models?: Array<{ name: string; details?: { parameter_size?: string } }>;
    };
    const models = data.models ?? [];
    if (models.length === 0) throw new Error("No Ollama models");
    return models.slice(0, 6).map((m) => ({
      id: `ollama:${m.name}`,
      name: `Ollama · ${m.name}`,
      command: "ollama",
      category: "ollama" as const,
      version: m.details?.parameter_size ?? "local",
      status: "READY" as const,
      note: "Apple Silicon local model (streaming)",
    }));
  } catch {
    // Check if ollama binary is installed even when daemon isn't running
    let installed = false;
    try {
      await execFileAsync("ollama", ["--version"], { timeout: 1000, env });
      installed = true;
    } catch {
      installed = false;
    }
    return [
      {
        id: "ollama-deepseek-r1",
        name: "Ollama · deepseek-r1:14b",
        command: "ollama",
        category: "ollama",
        version: installed ? "start ollama" : "14B",
        status: installed ? "DEMO" : "DEMO",
        note: installed
          ? "Ollama installed — run 'ollama serve' for live GPU inference"
          : "Deep reasoning local model",
      },
      {
        id: "ollama-qwen-coder",
        name: "Ollama · qwen2.5-coder:32b",
        command: "ollama",
        category: "ollama",
        version: "32B",
        status: "DEMO",
        note: "Local coding & verification model",
      },
    ];
  } finally {
    clearTimeout(timer);
  }
}

async function probeGit(env: NodeJS.ProcessEnv): Promise<{
  branch: string;
  dirty: boolean;
}> {
  try {
    const [{ stdout: branchOut }, { stdout: statusOut }] = await Promise.all([
      execFileAsync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
        timeout: 1000,
        env,
      }),
      execFileAsync("git", ["status", "--porcelain"], { timeout: 1000, env }),
    ]);
    return {
      branch: branchOut.trim() || "main",
      dirty: statusOut.trim().length > 0,
    };
  } catch {
    return { branch: "main", dirty: false };
  }
}

export async function discoverLocalEnvironment(): Promise<{
  runtimes: LocalRuntime[];
  telemetry: SystemTelemetry;
}> {
  const isCloud = process.env.VERCEL === "1";

  if (isCloud) {
    return {
      runtimes: [
        {
          id: "claude-code",
          name: "Claude Code",
          command: "claude",
          category: "cli",
          version: "preview",
          status: "DEMO",
          note: "Coding & architecture",
        },
        {
          id: "gemini-cli",
          name: "Gemini CLI",
          command: "gemini",
          category: "cli",
          version: "preview",
          status: "DEMO",
          note: "Planning & strategy",
        },
        {
          id: "codex",
          name: "OpenAI Codex",
          command: "codex",
          category: "cli",
          version: "preview",
          status: "DEMO",
          note: "Parallel creation",
        },
        {
          id: "ollama-deepseek-r1",
          name: "Ollama · deepseek-r1:14b",
          command: "ollama",
          category: "ollama",
          version: "14B",
          status: "DEMO",
          note: "Deep analysis & critique",
        },
        {
          id: "local-tts",
          name: "Voice Synth (EN / TR)",
          command: "web-speech",
          category: "tts",
          version: "live",
          status: "READY",
          note: "Live browser voice synthesis",
        },
      ],
      telemetry: {
        cpuPct: 32,
        vramPct: 54,
        ramPct: 48,
        tokPerSec: 72.4,
        mode: "CLOUD_DEMO",
        workspacePath: "github.com/mduhanfindikci/portfolio",
        gitBranch: "master",
        gitDirty: false,
      },
    };
  }

  const env = getEnrichedEnv();
  const [cliResults, ollamaResults, git] = await Promise.all([
    Promise.all(CLI_PROBES.map((p) => probeBinary(p, env))),
    probeOllama(env),
    probeGit(env),
  ]);

  const ttsRuntime: LocalRuntime = {
    id: "local-tts",
    name:
      process.platform === "darwin"
        ? "macOS Native Voice + Web TTS"
        : "Browser Voice Synth",
    command: process.platform === "darwin" ? "say" : "web-speech",
    category: "tts",
    version: "live",
    status: "READY",
    note: "Zero-API-key EN & TR narration",
  };

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const ramPct = Math.round(((totalMem - freeMem) / totalMem) * 100);
  const load = os.loadavg()[0] ?? 1.2;
  const cpuCount = Math.max(1, os.cpus().length);
  const cpuPct = Math.min(96, Math.max(8, Math.round((load / cpuCount) * 100)));

  return {
    runtimes: [...ollamaResults, ...cliResults, ttsRuntime],
    telemetry: {
      cpuPct,
      vramPct: Math.min(92, Math.max(20, Math.round(ramPct * 0.8))),
      ramPct,
      tokPerSec: 78.5,
      mode: "LOCAL_RUNTIME",
      workspacePath: process.env.PLM_WORKSPACE || process.cwd(),
      gitBranch: git.branch,
      gitDirty: git.dirty,
    },
  };
}
