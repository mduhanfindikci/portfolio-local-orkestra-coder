import { spawn } from "node:child_process";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (process.env.VERCEL === "1" || process.platform !== "darwin") {
    return NextResponse.json(
      { ok: false, engine: "browser-speech" },
      { status: 200 }
    );
  }

  try {
    const { text, rate } = (await request.json()) as {
      text?: string;
      rate?: number;
    };
    const clean = (text ?? "").trim().slice(0, 360);
    if (!clean) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    const wpm = Math.round(Math.min(260, Math.max(140, (rate ?? 1.05) * 185)));
    const child = spawn("say", ["-r", String(wpm), clean], {
      shell: false,
      stdio: "ignore",
      detached: true,
    });
    child.unref();
    return NextResponse.json({ ok: true, engine: "macos-say" }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: false, engine: "browser-speech" }, { status: 200 });
  }
}
