"use client";

import type {
  MicroAgent,
  OrchestrationMode,
  SystemTelemetry,
} from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface CommandBarProps {
  lang: Lang;
  prompt: string;
  onPromptChange: (value: string) => void;
  mode: OrchestrationMode;
  onModeChange: (mode: OrchestrationMode) => void;
  maxHops: number;
  onMaxHopsChange: (hops: number) => void;
  currentHop: number;
  useRealLocalCli: boolean;
  onToggleRealLocalCli: () => void;
  telemetryMode: SystemTelemetry["mode"];
  agents: MicroAgent[];
  isRunning: boolean;
  onRunSwarm: () => void;
  onBroadcastAll: (message: string) => void;
}

const MODE_ORDER: OrchestrationMode[] = [
  "PARALLEL",
  "PIPELINE",
  "RELAY",
  "ARENA",
];

export function CommandBar({
  lang,
  prompt,
  onPromptChange,
  mode,
  onModeChange,
  maxHops,
  onMaxHopsChange,
  currentHop,
  useRealLocalCli,
  onToggleRealLocalCli,
  telemetryMode,
  agents,
  isRunning,
  onRunSwarm,
  onBroadcastAll,
}: CommandBarProps) {
  const t = DICT[lang];
  const activeModeInfo = t.command.modes[mode];

  return (
    <section
      aria-label="Goal and orchestration controls"
      className="shrink-0 border-b border-hairline bg-header px-3.5 py-3"
    >
      {/* Main Goal Input Row */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunSwarm();
        }}
        className="flex items-center gap-2 rounded-lg border border-strong bg-input px-3 py-2 focus-within:border-lane-plan"
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder={t.command.placeholder}
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
        />
        {prompt.trim().startsWith("@all ") ? (
          <button
            type="button"
            onClick={() => {
              const msg = prompt.trim().slice(5).trim();
              if (msg) onBroadcastAll(msg);
            }}
            className="shrink-0 rounded-md bg-lane-think px-3.5 py-1.5 text-[12.5px] font-semibold text-canvas hover:opacity-90"
          >
            {t.command.broadcastBtn}
          </button>
        ) : (
          <button
            type="submit"
            disabled={!prompt.trim()}
            className="shrink-0 rounded-md bg-lane-build px-4 py-1.5 text-[12.5px] font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {isRunning ? t.command.restartTeam : t.command.runTeam} ↵
          </button>
        )}
      </form>

      {/* Plain-Language Mode Bar & Engine Selector */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center rounded-lg border border-hairline bg-canvas p-0.5">
            {MODE_ORDER.map((m) => {
              const active = mode === m;
              const info = t.command.modes[m];
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onModeChange(m)}
                  title={info.desc}
                  className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                    active
                      ? "bg-elevated text-lane-plan"
                      : "text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {info.label}
                </button>
              );
            })}
          </div>

          <span className="hidden text-[11.5px] text-ink-muted xl:inline">
            {activeModeInfo.desc}
          </span>

          {mode === "RELAY" && (
            <div className="flex items-center gap-1.5 rounded-md border border-hairline bg-pane px-2 py-1 font-mono text-[11px] text-ink-secondary tabular-nums">
              <span className="text-ink-muted">{t.command.hops}:</span>
              <span className="font-semibold text-lane-voice">
                {currentHop}/{maxHops}
              </span>
              <button
                type="button"
                onClick={() => onMaxHopsChange(Math.max(2, maxHops - 1))}
                className="rounded px-1 hover:bg-elevated hover:text-ink-primary"
                aria-label="Decrease rounds"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => onMaxHopsChange(Math.min(12, maxHops + 1))}
                className="rounded px-1 hover:bg-elevated hover:text-ink-primary"
                aria-label="Increase rounds"
              >
                +
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
          <span className="hidden text-ink-muted sm:inline">
            <strong className="text-ink-primary">{agents.length}</strong>{" "}
            {t.command.readyAgents}
          </span>

          {telemetryMode === "LOCAL_RUNTIME" ? (
            <button
              type="button"
              onClick={onToggleRealLocalCli}
              className={`rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                useRealLocalCli
                  ? "border-lane-build/70 bg-lane-build/15 text-lane-build"
                  : "border-hairline bg-pane text-ink-secondary hover:border-strong hover:text-ink-primary"
              }`}
            >
              {useRealLocalCli ? t.command.engineLocal : t.command.enginePreview}
            </button>
          ) : (
            <span className="rounded-md border border-hairline bg-pane px-2.5 py-1 text-[11.5px] text-lane-plan">
              {t.command.engineCloud}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
