"use client";

import { useEffect, useRef, useState } from "react";
import {
  LANE_META,
  type LineKind,
  type MicroAgent,
} from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface TerminalPaneProps {
  lang: Lang;
  agent: MicroAgent;
  allAgents: MicroAgent[];
  focused: boolean;
  zoomed: boolean;
  onFocus: () => void;
  onToggleZoom: () => void;
  onTogglePause: () => void;
  onKill: () => void;
  onSendStdin: (text: string) => void;
  onPipeNow: (targetAgentId: string) => void;
  onTogglePipeRoute: (targetAgentId: string) => void;
  onPushToMaster: () => void;
  onSpeakNow: () => void;
}

function lineColorClass(kind: LineKind): string {
  switch (kind) {
    case "sys":
      return "text-ink-muted";
    case "thought":
      return "text-lane-think";
    case "tool":
      return "text-lane-plan";
    case "diff_add":
      return "rounded bg-lane-build/10 px-1 text-lane-build";
    case "diff_del":
      return "rounded bg-lane-err/10 px-1 text-lane-err";
    case "diff_hunk":
      return "text-lane-think";
    case "warn":
      return "text-lane-plan";
    case "err":
      return "text-lane-err";
    case "pipe_in":
      return "text-lane-think";
    case "pipe_out":
      return "text-lane-voice";
    case "voice":
      return "text-lane-voice";
    case "stdin":
      return "rounded bg-elevated px-1.5 py-0.5 text-ink-primary";
    case "ok":
      return "text-lane-build";
    default:
      return "text-ink-primary";
  }
}

export function TerminalPane({
  lang,
  agent,
  allAgents,
  focused,
  zoomed,
  onFocus,
  onToggleZoom,
  onTogglePause,
  onKill,
  onSendStdin,
  onPipeNow,
  onTogglePipeRoute,
  onPushToMaster,
  onSpeakNow,
}: TerminalPaneProps) {
  const t = DICT[lang];
  const [stdinText, setStdinText] = useState("");
  const [pipeMenuOpen, setPipeMenuOpen] = useState(false);
  const [viewTab, setViewTab] = useState<"STREAM" | "ARTIFACT">("STREAM");
  const scrollRef = useRef<HTMLDivElement>(null);

  const laneMeta = LANE_META[agent.lane];
  const otherAgents = allAgents.filter((a) => a.id !== agent.id);

  useEffect(() => {
    if (viewTab === "STREAM" && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [agent.lines.length, viewTab]);

  const routeTargets =
    agent.pipeTo.length > 0
      ? agent.pipeTo
          .map((id) => allAgents.find((a) => a.id === id)?.title.split(" ")[0] ?? "")
          .filter(Boolean)
          .join(", ")
      : t.pane.masterTarget;

  return (
    <article
      onClick={onFocus}
      className={`relative flex min-h-[250px] flex-col rounded-xl border bg-pane transition-colors ${
        focused ? "border-strong" : "border-hairline"
      }`}
    >
      {/* Subtle Top Lane Accent */}
      <div
        className="h-[3px] w-full shrink-0 rounded-t-xl"
        style={{ backgroundColor: laneMeta.hex }}
      />

      {/* Clean Spacious Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10.5px] font-semibold"
            style={{
              backgroundColor: `${laneMeta.hex}20`,
              color: laneMeta.hex,
            }}
          >
            {agent.laneAlias ?? t.lanes[agent.lane]}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[13px] font-semibold leading-tight text-ink-primary">
              {agent.title}
            </h3>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-muted">
              <span className="truncate font-mono text-[10.5px]">
                {agent.runtimeId}
              </span>
              <span>·</span>
              <span className="truncate">
                {t.pane.routesOut}: {routeTargets}
              </span>
            </div>
          </div>
        </div>

        {/* Crisp Action Controls */}
        <div className="flex shrink-0 items-center gap-1">
          {agent.artifact && (
            <div className="hidden rounded-md border border-hairline bg-canvas p-0.5 text-[10.5px] sm:flex">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setViewTab("STREAM");
                }}
                className={`rounded px-1.5 py-0.5 ${
                  viewTab === "STREAM"
                    ? "bg-elevated font-medium text-ink-primary"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                {t.pane.streamTab}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setViewTab("ARTIFACT");
                }}
                className={`rounded px-1.5 py-0.5 ${
                  viewTab === "ARTIFACT"
                    ? "bg-elevated font-medium text-lane-build"
                    : "text-ink-muted hover:text-ink-primary"
                }`}
              >
                {agent.artifact.format === "diff"
                  ? t.pane.diffTab
                  : t.pane.outputTab}
              </button>
            </div>
          )}

          {/* Send Output / Pipe Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPipeMenuOpen((v) => !v);
              }}
              className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                pipeMenuOpen
                  ? "border-lane-voice bg-lane-voice/15 text-lane-voice"
                  : "border-hairline bg-canvas text-lane-voice hover:border-lane-voice/70"
              }`}
            >
              {t.pane.sendToBtn} ▾
            </button>

            {pipeMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute top-full right-0 z-30 mt-1.5 w-64 rounded-lg border border-strong bg-header p-2 text-[12px]"
              >
                <div className="mb-1.5 flex items-center justify-between border-b border-hairline pb-1.5 text-[11px] font-medium text-ink-secondary">
                  <span>{t.pane.pipeMenuTitle}</span>
                  <button
                    type="button"
                    onClick={() => setPipeMenuOpen(false)}
                    className="rounded px-1 text-ink-muted hover:text-ink-primary"
                  >
                    ×
                  </button>
                </div>
                <div className="space-y-1">
                  {otherAgents.map((target) => {
                    const isWired = agent.pipeTo.includes(target.id);
                    const tMeta = LANE_META[target.lane];
                    return (
                      <div
                        key={target.id}
                        className="flex items-center justify-between gap-1.5 rounded-md bg-pane px-2 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => onTogglePipeRoute(target.id)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        >
                          <span
                            className={`font-mono text-[11px] ${
                              isWired ? "text-lane-build" : "text-ink-muted"
                            }`}
                          >
                            {isWired ? "✓" : "○"}
                          </span>
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: tMeta.hex }}
                          />
                          <span className="truncate text-[11.5px] text-ink-primary">
                            {target.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onPipeNow(target.id);
                            setPipeMenuOpen(false);
                          }}
                          className="shrink-0 rounded border border-hairline bg-canvas px-1.5 py-0.5 text-[10.5px] font-medium text-lane-voice hover:border-lane-voice"
                        >
                          {t.pane.sendNow}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-1.5 border-t border-hairline pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onPushToMaster();
                      setPipeMenuOpen(false);
                    }}
                    className="flex-1 rounded-md border border-hairline bg-canvas py-1 text-[11px] font-medium text-lane-plan hover:border-lane-plan"
                  >
                    + {t.pane.addToMaster}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSpeakNow();
                      setPipeMenuOpen(false);
                    }}
                    className="flex-1 rounded-md border border-hairline bg-canvas py-1 text-[11px] font-medium text-lane-voice hover:border-lane-voice"
                  >
                    {t.pane.speak}
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSpeakNow();
            }}
            className="hidden rounded-md border border-hairline bg-canvas px-2 py-1 text-[11px] text-ink-secondary hover:border-lane-voice hover:text-lane-voice sm:inline-block"
          >
            {t.pane.speak}
          </button>

          {(agent.status === "RUNNING" || agent.status === "PAUSED") && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePause();
              }}
              className="rounded-md border border-hairline bg-canvas px-2 py-1 text-[11px] text-ink-secondary hover:border-strong hover:text-ink-primary"
            >
              {agent.status === "PAUSED" ? t.pane.resume : t.pane.pause}
            </button>
          )}

          {agent.status === "RUNNING" && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onKill();
              }}
              className="rounded-md border border-hairline bg-canvas px-2 py-1 text-[11px] text-lane-err hover:border-lane-err"
            >
              {t.pane.stop}
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleZoom();
            }}
            className={`rounded-md border px-2 py-1 text-[11px] ${
              zoomed
                ? "border-lane-plan bg-lane-plan/15 text-lane-plan"
                : "border-hairline bg-canvas text-ink-secondary hover:border-strong hover:text-ink-primary"
            }`}
            title="Z"
          >
            {zoomed ? t.pane.collapse : t.pane.expand}
          </button>
        </div>
      </div>

      {/* Scrollable Output Area */}
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-3.5 py-2.5 font-mono text-[12px] leading-[1.65]"
      >
        {viewTab === "STREAM" ? (
          <div className="space-y-1">
            {agent.lines.map((line) => (
              <div
                key={line.id}
                className={`flex gap-2.5 break-words ${lineColorClass(line.kind)}`}
              >
                <span className="shrink-0 select-none text-[10.5px] text-ink-muted tabular-nums">
                  {line.ts}
                </span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap">
                  {line.text}
                </span>
              </div>
            ))}
            {agent.status === "RUNNING" && (
              <div className="flex items-center gap-2 pt-1 text-ink-secondary">
                <span
                  className="terminal-cursor"
                  style={{ color: laneMeta.hex }}
                />
              </div>
            )}
          </div>
        ) : agent.artifact ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b border-hairline pb-1.5 text-[11px] text-ink-secondary">
              <span>{agent.artifact.filePath ?? agent.artifact.title}</span>
              {agent.artifact.stats?.added !== undefined && (
                <span>
                  <span className="text-lane-build">
                    +{agent.artifact.stats.added}
                  </span>{" "}
                  <span className="text-lane-err">
                    -{agent.artifact.stats.removed ?? 0}
                  </span>
                </span>
              )}
            </div>
            <pre className="whitespace-pre-wrap text-[11.5px] leading-relaxed text-ink-primary">
              {agent.artifact.content.split("\n").map((row, idx) => {
                const cls = row.startsWith("+")
                  ? "block rounded bg-lane-build/10 px-1.5 text-lane-build"
                  : row.startsWith("-")
                    ? "block rounded bg-lane-err/10 px-1.5 text-lane-err"
                    : row.startsWith("@@")
                      ? "block px-1.5 text-lane-think"
                      : "block px-1.5";
                return (
                  <span key={idx} className={cls}>
                    {row}
                  </span>
                );
              })}
            </pre>
          </div>
        ) : null}
      </div>

      {/* Clean Bottom Interactive Guidance Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const val = stdinText.trim();
          if (!val) return;
          onSendStdin(val);
          setStdinText("");
        }}
        onClick={(e) => e.stopPropagation()}
        className="flex h-9 shrink-0 items-center gap-2 rounded-b-xl border-t border-hairline bg-input px-3 text-[12px]"
      >
        <input
          type="text"
          value={stdinText}
          onChange={(e) => setStdinText(e.target.value)}
          placeholder={t.pane.guidePlaceholder}
          className="min-w-0 flex-1 bg-transparent text-[12px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
        />
        {stdinText.trim() && (
          <button
            type="submit"
            className="rounded bg-lane-plan px-2 py-0.5 text-[11px] font-semibold text-canvas"
          >
            {t.pane.send} ↵
          </button>
        )}
      </form>
    </article>
  );
}
