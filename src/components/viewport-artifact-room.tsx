"use client";

import { useState } from "react";
import { LANE_META, type MicroAgent } from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface ViewportArtifactRoomProps {
  lang: Lang;
  agents: MicroAgent[];
  onPushAgentToMaster: (agentId: string) => void;
  onSpeakAgent: (agentId: string) => void;
}

function renderArtifactContent(content: string) {
  return content.split("\n").map((line, idx) => {
    const cls = line.startsWith("+")
      ? "bg-lane-build/10 text-lane-build"
      : line.startsWith("-")
        ? "bg-lane-err/10 text-lane-err"
        : line.startsWith("@@")
          ? "text-lane-think"
          : line.startsWith("#")
            ? "font-semibold text-lane-plan"
            : "text-ink-primary";
    return (
      <div key={idx} className={`flex gap-3 px-3 py-0.5 ${cls}`}>
        <span className="w-7 shrink-0 select-none text-right font-mono text-[11px] text-ink-muted tabular-nums">
          {idx + 1}
        </span>
        <span className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-[12px]">
          {line || " "}
        </span>
      </div>
    );
  });
}

export function ViewportArtifactRoom({
  lang,
  agents,
  onPushAgentToMaster,
  onSpeakAgent,
}: ViewportArtifactRoomProps) {
  const t = DICT[lang];
  const agentsWithArtifacts = agents.filter((a) => Boolean(a.artifact));
  const [selectedId, setSelectedId] = useState<string>(
    agentsWithArtifacts[0]?.id ?? ""
  );
  const [compareMode, setCompareMode] = useState(false);
  const [compareRightId, setCompareRightId] = useState<string>(
    agentsWithArtifacts[1]?.id ?? ""
  );
  const [acceptedIds, setAcceptedIds] = useState<string[]>([]);

  const primary =
    agentsWithArtifacts.find((a) => a.id === selectedId) ??
    agentsWithArtifacts[0];
  const secondary =
    agentsWithArtifacts.find((a) => a.id === compareRightId) ??
    agentsWithArtifacts[1];

  if (agentsWithArtifacts.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center bg-canvas px-6 text-center">
        <div className="rounded-xl border border-hairline bg-pane p-6">
          <div className="text-[14px] font-semibold text-ink-primary">
            {t.artifacts.emptyTitle}
          </div>
          <p className="mt-2 max-w-md text-[12.5px] text-ink-secondary">
            {t.artifacts.emptyBody}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-canvas md:flex-row">
      {/* Left List */}
      <div className="flex shrink-0 flex-col border-b border-hairline bg-header md:w-72 md:border-r md:border-b-0">
        <div className="flex items-center justify-between border-b border-hairline px-3 py-2.5 text-[12px]">
          <span className="font-semibold text-ink-primary">
            {t.artifacts.listTitle} ({agentsWithArtifacts.length})
          </span>
          {agentsWithArtifacts.length >= 2 && (
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                compareMode
                  ? "border-lane-plan bg-lane-plan/15 text-lane-plan"
                  : "border-hairline bg-pane text-ink-secondary hover:border-strong"
              }`}
            >
              {compareMode ? t.artifacts.compareOn : t.artifacts.compareOff}
            </button>
          )}
        </div>

        <div className="flex overflow-x-auto divide-x divide-hairline md:flex-col md:overflow-y-auto md:divide-x-0 md:divide-y">
          {agentsWithArtifacts.map((ag) => {
            const meta = LANE_META[ag.lane];
            const isSel = primary?.id === ag.id;
            const isAccepted = acceptedIds.includes(ag.id);
            return (
              <button
                key={ag.id}
                type="button"
                onClick={() => setSelectedId(ag.id)}
                className={`shrink-0 px-3 py-2.5 text-left md:w-full ${
                  isSel ? "bg-elevated" : "hover:bg-pane"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span style={{ color: meta.hex }} className="font-semibold">
                    {ag.laneAlias ?? t.lanes[ag.lane]}
                  </span>
                  {isAccepted ? (
                    <span className="font-medium text-lane-build">
                      ✓ {t.artifacts.approved}
                    </span>
                  ) : ag.artifact?.stats?.score ? (
                    <span className="font-mono text-ink-secondary">
                      {ag.artifact.stats.score}/100
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 truncate text-[12.5px] font-semibold text-ink-primary">
                  {ag.artifact?.title}
                </div>
                <div className="mt-0.5 text-[11px] text-ink-muted">
                  {ag.title}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <div
        className={`grid min-h-0 flex-1 ${
          compareMode && secondary
            ? "grid-cols-1 divide-y divide-hairline lg:grid-cols-2 lg:divide-x lg:divide-y-0"
            : "grid-cols-1"
        }`}
      >
        {primary && primary.artifact && (
          <div className="flex min-h-0 flex-col bg-pane">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline bg-header px-3.5 py-2 text-[12px]">
              <div className="flex items-center gap-2">
                <span
                  className="font-semibold"
                  style={{ color: LANE_META[primary.lane].hex }}
                >
                  {primary.title}
                </span>
                <span className="font-mono text-[11.5px] text-ink-secondary">
                  {primary.artifact.filePath ?? primary.artifact.title}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onPushAgentToMaster(primary.id)}
                  className="rounded-md border border-hairline bg-pane px-2.5 py-1 text-lane-plan hover:border-lane-plan"
                >
                  + {t.pane.addToMaster}
                </button>
                <button
                  type="button"
                  onClick={() => onSpeakAgent(primary.id)}
                  className="rounded-md border border-hairline bg-pane px-2.5 py-1 text-lane-voice hover:border-lane-voice"
                >
                  {t.pane.speak}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAcceptedIds((prev) =>
                      prev.includes(primary.id) ? prev : [...prev, primary.id]
                    )
                  }
                  className="rounded-md border border-lane-build bg-lane-build/15 px-2.5 py-1 font-semibold text-lane-build"
                >
                  {acceptedIds.includes(primary.id)
                    ? `✓ ${t.artifacts.approved}`
                    : t.artifacts.approve}
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto py-3 leading-relaxed">
              {renderArtifactContent(primary.artifact.content)}
            </div>
          </div>
        )}

        {compareMode && secondary && secondary.artifact && (
          <div className="flex min-h-0 flex-col bg-pane">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline bg-header px-3.5 py-2 text-[12px]">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-lane-plan">
                  {t.artifacts.arenaRival}:
                </span>
                <select
                  value={secondary.id}
                  onChange={(e) => setCompareRightId(e.target.value)}
                  className="rounded-md border border-hairline bg-pane px-2 py-1 text-[11.5px] text-ink-primary"
                >
                  {agentsWithArtifacts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} — {a.artifact?.title}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  setAcceptedIds((prev) =>
                    prev.includes(secondary.id) ? prev : [...prev, secondary.id]
                  )
                }
                className="rounded-md border border-lane-build bg-lane-build/15 px-2.5 py-1 text-[11px] font-semibold text-lane-build"
              >
                {acceptedIds.includes(secondary.id)
                  ? `✓ ${t.artifacts.winnerPicked}`
                  : t.artifacts.pickWinner}
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto py-3 leading-relaxed">
              {renderArtifactContent(secondary.artifact.content)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
