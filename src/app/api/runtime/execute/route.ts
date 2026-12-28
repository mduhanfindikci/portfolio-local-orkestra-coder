import { spawn } from "node:child_process";
import { NextResponse } from "next/server";
import { getEnrichedEnv } from "@/lib/engine/discovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_COMMANDS: Record<
  string,
  { bin: string; buildArgs: (prompt: string) => string[] }
> = {
  "claude-code": {
    bin: "claude",
    buildArgs: (prompt) => ["-p", prompt],
  },
  "gemini-cli": {
    bin: "gemini",
    buildArgs: (prompt) => ["-p", prompt],
  },
  codex: {
    bin: "codex",
    buildArgs: (prompt) => ["exec", prompt],
  },
  opencode: {
    bin: "opencode",
    buildArgs: (prompt) => ["run", prompt],
  },
};

export async function POST(request: Request) {
  if (process.env.VERCEL === "1") {
    return NextResponse.json(
      { ok: false, mode: "CLOUD_DEMO", reason: "Cloud preview mode." },
      { status: 200 }
    );
  }

  let body: { runtimeId?: string; prompt?: string; systemPrompt?: string };
  try {
    body = (await request.json()) as {
      runtimeId?: string;
      prompt?: string;
      systemPrompt?: string;
    };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const runtimeId = body.runtimeId ?? "";
  const prompt = (body.prompt ?? "").trim();
  if (!prompt) {
    return NextResponse.json({ ok: false, error: "Empty prompt" }, { status: 400 });
  }

  const encoder = new TextEncoder();

  // Direct blazing-fast HTTP streaming for local Ollama on Apple Silicon!
  if (runtimeId.startsWith("ollama:") || runtimeId.startsWith("ollama-")) {
    const modelName = runtimeId.startsWith("ollama:")
      ? runtimeId.slice("ollama:".length)
      : runtimeId.replace(/^ollama-/, "").replace("deepseek-r1", "deepseek-r1:14b");

    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: Record<string, unknown>) => {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        };
        try {
          const res = await fetch("http://127.0.0.1:11434/api/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: modelName,
              system: body.systemPrompt || undefined,
              prompt,
              stream: true,
            }),
          });
          if (!res.ok || !res.body) {
            send("fallback", { reason: `Ollama HTTP ${res.status}` });
            controller.close();
            return;
          }
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let lineBuf = "";
          let chunkBuf = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            chunkBuf += decoder.decode(value, { stream: true });
            const parts = chunkBuf.split("\n");
            chunkBuf = parts.pop() ?? "";
            for (const part of parts) {
              if (!part.trim()) continue;
              const obj = JSON.parse(part) as { response?: string; done?: boolean };
              if (obj.response) {
                lineBuf += obj.response;
                if (lineBuf.includes("\n")) {
                  const lines = lineBuf.split("\n");
                  lineBuf = lines.pop() ?? "";
                  for (const ln of lines) {
                    if (ln.trim()) send("line", { kind: "info", text: ln });
                  }
                }
              }
            }
          }
          if (lineBuf.trim()) {
            send("line", { kind: "info", text: lineBuf.trim() });
          }
          send("done", { exitCode: 0 });
          controller.close();
        } catch (err) {
          send("fallback", {
            reason: err instanceof Error ? err.message : "ollama_unreachable",
          });
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  const spec = ALLOWED_COMMANDS[runtimeId];
  if (!spec) {
    return NextResponse.json(
      { ok: false, mode: "FALLBACK_SIM", reason: `Unsupported runtime: ${runtimeId}` },
      { status: 200 }
    );
  }

  const combinedPrompt = body.systemPrompt
    ? `[ROLE]: ${body.systemPrompt}\n\n[TASK]: ${prompt}`
    : prompt;
  const args = spec.buildArgs(combinedPrompt);
  const env = getEnrichedEnv();

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: Record<string, unknown>) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        const child = spawn(spec.bin, args, {
          cwd: process.env.PLM_WORKSPACE || process.cwd(),
          shell: false,
          env,
        });

        const killTimer = setTimeout(() => {
          child.kill("SIGTERM");
          send("line", { kind: "warn", text: "Timed out after 60s." });
        }, 60000);

        send("meta", { pid: child.pid ?? 0, bin: spec.bin });

        child.stdout.on("data", (chunk: Buffer) => {
          const lines = chunk.toString("utf8").split(/\r?\n/).filter(Boolean);
          for (const line of lines) {
            send("line", { kind: "info", text: line });
          }
        });

        child.stderr.on("data", (chunk: Buffer) => {
          const lines = chunk.toString("utf8").split(/\r?\n/).filter(Boolean);
          for (const line of lines) {
            send("line", { kind: "warn", text: line });
          }
        });

        child.on("error", (err) => {
          clearTimeout(killTimer);
          send("fallback", { reason: err.message });
          controller.close();
        });

        child.on("close", (code) => {
          clearTimeout(killTimer);
          send("done", { exitCode: code ?? 0 });
          controller.close();
        });
      } catch (err) {
        send("fallback", {
          reason: err instanceof Error ? err.message : "spawn_failed",
        });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
