"use client";

import { useState } from "react";
import { LANE_META, type MicroAgent } from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface ViewportPatchbayProps {
  lang: Lang;
  agents: MicroAgent[];
  onTogglePipeRoute: (fromId: string, toId: string) => void;
  onFirePipe: (fromId: string, toId: string) => void;
  onFocusAgentInMatrix: (agentId: string) => void;
}

const NODE_W = 192;
const NODE_H = 112;
const COL_STEP = 220;
const PAD_X = 22;

export function ViewportPatchbay({
  lang,
  agents,
  onTogglePipeRoute,
  onFirePipe,
  onFocusAgentInMatrix,
}: ViewportPatchbayProps) {
  const t = DICT[lang];
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);

  const laneOrder: Record<MicroAgent["lane"], number> = {
    PLAN: 0,
    THINK: 1,
    BUILD: 2,
    VERIFY: 3,
    VOICE: 4,
  };

  const colBuckets = new Map<number, MicroAgent[]>();
  for (const ag of agents) {
    const col = laneOrder[ag.lane];
    const list = colBuckets.get(col) ?? [];
    list.push(ag);
    colBuckets.set(col, list);
  }

  const activeCols = Array.from(colBuckets.keys()).sort((a, b) => a - b);
  const positions = new Map<string, { x: number; y: number }>();

  activeCols.forEach((colKey, colIdx) => {
    const bucket = colBuckets.get(colKey) ?? [];
    bucket.forEach((ag, rowIdx) => {
      positions.set(ag.id, {
        x: PAD_X + colIdx * COL_STEP,
        y: 36 + rowIdx * 144,
      });
    });
  });

  const maxRows = Math.max(
    1,
    ...Array.from(colBuckets.values()).map((b) => b.length)
  );
  const canvasW = Math.max(
    760,
    PAD_X * 2 + Math.max(0, activeCols.length - 1) * COL_STEP + NODE_W
  );
  const canvasH = Math.max(360, maxRows * 144 + 76);

  const cables: Array<{
    from: MicroAgent;
    to: MicroAgent;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    color: string;
    active: boolean;
  }> = [];

  for (const ag of agents) {
    const p1 = positions.get(ag.id);
    if (!p1) continue;
    for (const targetId of ag.pipeTo) {
      const target = agents.find((a) => a.id === targetId);
      const p2 = positions.get(targetId);
      if (!target || !p2) continue;
      cables.push({
        from: ag,
        to: target,
        x1: p1.x + NODE_W,
        y1: p1.y + NODE_H / 2,
        x2: p2.x,
        y2: p2.y + NODE_H / 2,
        color: LANE_META[ag.lane].hex,
        active: ag.status === "RUNNING" || target.status === "RUNNING",
      });
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-canvas">
      {/* Guide Strip */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline bg-header px-3.5 py-2 text-[12px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-lane-voice">
            {t.patchbay.title}
          </span>
          <span className="text-ink-secondary">
            {selectedSourceId ? t.patchbay.hintSelected : t.patchbay.hintIdle}
          </span>
        </div>
        {selectedSourceId && (
          <button
            type="button"
            onClick={() => setSelectedSourceId(null)}
            className="rounded-md border border-hairline bg-pane px-2.5 py-1 text-[11.5px] text-ink-primary hover:border-lane-err"
          >
            {t.patchbay.cancel}
          </button>
        )}
      </div>

      {/* Interactive Canvas */}
      <div className="patchbay-grid relative min-h-0 flex-1 overflow-auto">
        <div
          className="relative"
          style={{ width: `${canvasW}px`, height: `${canvasH}px` }}
        >
          <svg
            width={canvasW}
            height={canvasH}
            className="pointer-events-none absolute inset-0"
          >
            {cables.map((c) => {
              const isBackLoop = c.x2 <= c.x1;
              const dx = isBackLoop
                ? 85
                : Math.max(55, Math.abs(c.x2 - c.x1) * 0.45);
              const d = isBackLoop
                ? `M ${c.x1} ${c.y1} C ${c.x1 + dx} ${c.y1 + 82}, ${c.x2 - dx} ${c.y2 + 82}, ${c.x2} ${c.y2}`
                : `M ${c.x1} ${c.y1} C ${c.x1 + dx} ${c.y1}, ${c.x2 - dx} ${c.y2}, ${c.x2} ${c.y2}`;

              return (
                <g key={`${c.from.id}-${c.to.id}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke={c.color}
                    strokeWidth={c.active ? 2.4 : 1.75}
                    strokeOpacity={c.active ? 0.95 : 0.65}
                    className={c.active ? "cable-animated" : ""}
                  />
                  <circle cx={c.x2} cy={c.y2} r={3.8} fill={c.color} />
                </g>
              );
            })}
          </svg>

          {agents.map((ag) => {
            const pos = positions.get(ag.id);
            if (!pos) return null;
            const meta = LANE_META[ag.lane];
            const isSelectedSource = selectedSourceId === ag.id;
            const isWiredFromSelected =
              selectedSourceId !== null &&
              agents
                .find((a) => a.id === selectedSourceId)
                ?.pipeTo.includes(ag.id);

            return (
              <div
                key={ag.id}
                style={{
                  left: `${pos.x}px`,
                  top: `${pos.y}px`,
                  width: `${NODE_W}px`,
                  height: `${NODE_H}px`,
                  borderTop: `3px solid ${meta.hex}`,
                }}
                className={`absolute flex flex-col justify-between rounded-xl border bg-pane p-2.5 text-[11.5px] ${
                  isSelectedSource
                    ? "border-lane-voice bg-elevated"
                    : "border-strong"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                    style={{
                      backgroundColor: `${meta.hex}20`,
                      color: meta.hex,
                    }}
                  >
                    {ag.laneAlias ?? t.lanes[ag.lane]}
                  </span>
                  <span className="font-mono text-[10px] text-ink-muted">
                    {ag.status}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onFocusAgentInMatrix(ag.id)}
                  className="truncate text-left text-[12.5px] font-semibold text-ink-primary hover:underline"
                >
                  {ag.title}
                </button>

                <div className="flex items-center justify-between gap-1 border-t border-hairline pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedSourceId && selectedSourceId !== ag.id) {
                        onTogglePipeRoute(selectedSourceId, ag.id);
                        setSelectedSourceId(null);
                      }
                    }}
                    disabled={!selectedSourceId || selectedSourceId === ag.id}
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] font-medium ${
                      selectedSourceId && selectedSourceId !== ag.id
                        ? isWiredFromSelected
                          ? "border-lane-err bg-lane-err/15 text-lane-err"
                          : "border-lane-build bg-lane-build/15 text-lane-build"
                        : "border-hairline bg-canvas text-ink-muted"
                    }`}
                  >
                    {selectedSourceId && selectedSourceId !== ag.id
                      ? isWiredFromSelected
                        ? t.patchbay.disconnectIn
                        : t.patchbay.connectIn
                      : "IN"}
                  </button>

                  {selectedSourceId &&
                    selectedSourceId !== ag.id &&
                    isWiredFromSelected && (
                      <button
                        type="button"
                        onClick={() => {
                          onFirePipe(selectedSourceId, ag.id);
                          setSelectedSourceId(null);
                        }}
                        className="rounded-md border border-lane-voice bg-lane-voice/15 px-1.5 py-0.5 text-[10px] font-semibold text-lane-voice"
                      >
                        {t.patchbay.fireNow}
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() =>
                      setSelectedSourceId(isSelectedSource ? null : ag.id)
                    }
                    className={`rounded-md border px-2 py-0.5 text-[10.5px] font-medium ${
                      isSelectedSource
                        ? "border-lane-voice bg-lane-voice/20 text-lane-voice"
                        : "border-hairline bg-canvas text-ink-primary hover:border-lane-voice hover:text-lane-voice"
                    }`}
                  >
                    OUT ({ag.pipeTo.length})
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Links Strip */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-hairline bg-header px-3.5 py-2 text-[11px]">
        <span className="font-medium text-ink-muted">
          {t.patchbay.activeLinks} ({cables.length}):
        </span>
        {cables.length === 0 ? (
          <span className="text-ink-muted">{t.patchbay.noLinks}</span>
        ) : (
          cables.map((c) => (
            <button
              key={`${c.from.id}-${c.to.id}`}
              type="button"
              onClick={() => onFirePipe(c.from.id, c.to.id)}
              className="flex items-center gap-1 rounded-md border border-hairline bg-pane px-2 py-0.5 font-mono text-[10.5px] text-ink-secondary hover:border-lane-voice hover:text-ink-primary"
              title={t.patchbay.fireNow}
            >
              <span style={{ color: c.color }}>{c.from.code}</span>
              <span className="text-ink-muted">→</span>
              <span style={{ color: LANE_META[c.to.lane].hex }}>
                {c.to.code}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
