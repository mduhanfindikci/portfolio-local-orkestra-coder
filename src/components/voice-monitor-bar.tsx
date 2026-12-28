"use client";

import type { VoiceQueueItem } from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface VoiceMonitorBarProps {
  lang: Lang;
  speaking: VoiceQueueItem | null;
  queueLength: number;
  muted: boolean;
  sfxEnabled: boolean;
  rate: number;
  voiceName: string;
  availableVoices: string[];
  level: number;
  onToggleMute: () => void;
  onToggleSfx: () => void;
  onSkip: () => void;
  onChangeRate: (rate: number) => void;
  onChangeVoice: (voiceName: string) => void;
  onTestVoice: () => void;
}

const WAVE_GLYPHS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];

function buildWaveform(active: boolean, level: number): string {
  if (!active) return "▁▁▁▁▁▁▁▁▁▁";
  const bars: string[] = [];
  for (let i = 0; i < 10; i++) {
    const wave = Math.abs(Math.sin((i + 1) * 0.85 + level * 6)) * level;
    const idx = Math.min(
      WAVE_GLYPHS.length - 1,
      Math.max(0, Math.floor(wave * WAVE_GLYPHS.length))
    );
    bars.push(WAVE_GLYPHS[idx]);
  }
  return bars.join("");
}

export function VoiceMonitorBar({
  lang,
  speaking,
  queueLength,
  muted,
  sfxEnabled,
  rate,
  voiceName,
  availableVoices,
  level,
  onToggleMute,
  onToggleSfx,
  onSkip,
  onChangeRate,
  onChangeVoice,
  onTestVoice,
}: VoiceMonitorBarProps) {
  const t = DICT[lang];
  const isSpeaking = Boolean(speaking) && !muted;
  const wave = buildWaveform(isSpeaking, level);

  return (
    <section
      aria-label="Live Voice Narration Bar"
      className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-hairline bg-header px-3.5 py-2 text-[12px]"
    >
      {/* Left: Voice Badge + Waveform + Transcript */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="shrink-0 rounded bg-lane-voice/15 px-2 py-0.5 text-[11px] font-semibold text-lane-voice">
          {t.voice.label}
        </span>
        <span
          className={`shrink-0 font-mono text-[12px] tracking-tight ${
            isSpeaking ? "text-lane-voice" : "text-ink-muted"
          }`}
          aria-hidden="true"
        >
          {wave}
        </span>

        {speaking ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 rounded border border-lane-voice/40 px-1.5 py-0.5 font-mono text-[10.5px] text-lane-voice">
              {speaking.sourceName}
            </span>
            <span className="truncate text-[12.5px] text-ink-primary">
              &ldquo;{speaking.text}&rdquo;
            </span>
          </div>
        ) : (
          <span className="truncate text-[12px] text-ink-secondary">
            {muted ? t.voice.mutedHint : t.voice.idleHint}
          </span>
        )}
      </div>

      {/* Right: Clean Single-Line Audio Controls */}
      <div className="flex shrink-0 items-center gap-1.5 text-[11.5px]">
        {queueLength > 0 && (
          <span className="font-mono text-[11px] text-ink-muted">
            {t.voice.queue}: {queueLength}
          </span>
        )}

        {availableVoices.length > 0 && (
          <select
            aria-label="Voice selection"
            value={voiceName}
            onChange={(e) => onChangeVoice(e.target.value)}
            className="hidden h-7 w-[142px] appearance-none truncate rounded-md border border-hairline bg-pane px-2.5 text-[11.5px] leading-none text-ink-primary focus:border-lane-voice focus:outline-none md:block"
          >
            {availableVoices.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => {
            const next = rate >= 1.3 ? 0.92 : Number((rate + 0.16).toFixed(2));
            onChangeRate(next);
          }}
          className="h-7 rounded-md border border-hairline bg-pane px-2 font-mono text-[11px] text-ink-secondary hover:border-strong hover:text-ink-primary tabular-nums"
        >
          {rate.toFixed(2)}x
        </button>

        <button
          type="button"
          onClick={onToggleSfx}
          className={`hidden h-7 rounded-md border px-2 text-[11px] sm:inline-flex sm:items-center ${
            sfxEnabled
              ? "border-hairline bg-pane text-ink-secondary hover:border-strong"
              : "border-hairline bg-canvas text-ink-muted"
          }`}
        >
          {sfxEnabled ? t.voice.sfxOn : t.voice.sfxOff}
        </button>

        <button
          type="button"
          onClick={onTestVoice}
          className="h-7 rounded-md border border-lane-voice/50 bg-lane-voice/10 px-2.5 text-[11.5px] font-medium text-lane-voice hover:bg-lane-voice/20"
        >
          {t.voice.testVoice}
        </button>

        {isSpeaking && (
          <button
            type="button"
            onClick={onSkip}
            className="h-7 rounded-md border border-hairline bg-pane px-2 text-[11.5px] text-ink-primary hover:border-lane-voice"
          >
            {t.voice.skip}
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          className={`h-7 rounded-md border px-2.5 text-[11.5px] font-medium ${
            muted
              ? "border-lane-err/70 bg-lane-err/15 text-lane-err"
              : "border-hairline bg-pane text-ink-secondary hover:border-strong hover:text-ink-primary"
          }`}
        >
          {muted ? t.voice.unmute : t.voice.mute}
        </button>
      </div>
    </section>
  );
}
