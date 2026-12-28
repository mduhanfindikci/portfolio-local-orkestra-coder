"use client";

import {
  LANE_META,
  type MicroAgent,
  type TimelineSegment,
} from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface ViewportTimelineProps {
  lang: Lang;
  agents: MicroAgent[];
  segments: TimelineSegment[];
}

export function ViewportTimeline({
  lang,
  agents,
  segments,
}: ViewportTimelineProps) {
  const t = DICT[lang];
  const maxMs = Math.max(
    4000,
    ...segments.map((s) => s.startMs + s.durationMs)
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-canvas">
      <div className="flex shrink-0 items-center justify-between border-b border-hairline bg-header px-3.5 py-2 text-[12px]">
        <span className="font-semibold text-ink-primary">
          {t.timeline.title}
        </span>
        <span className="font-mono text-[11.5px] text-ink-secondary tabular-nums">
          {t.timeline.windowLabel}: {(maxMs / 1000).toFixed(1)}s ·{" "}
          {t.timeline.eventsLabel}: {segments.length}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-3.5">
        <div className="min-w-[640px] overflow-hidden rounded-xl border border-hairline bg-pane">
          <div className="grid grid-cols-[220px_1fr] border-b border-hairline bg-header text-[11px] font-medium text-ink-muted">
            <div className="border-r border-hairline px-3 py-2">
              {t.timeline.agentCol}
            </div>
            <div className="grid grid-cols-5 px-3 py-2 font-mono tabular-nums">
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => (
                <span key={ratio}>
                  {((maxMs * ratio) / 1000).toFixed(1)}s
                </span>
              ))}
            </div>
          </div>

          <div className="divide-y divide-hairline">
            {agents.map((ag) => {
              const meta = LANE_META[ag.lane];
              const agSegs = segments.filter((s) => s.agentId === ag.id);
              return (
                <div
                  key={ag.id}
                  className="grid grid-cols-[220px_1fr] items-center"
                >
                  <div className="border-r border-hairline px-3 py-2.5 text-[12px]">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.hex }}
                      />
                      <span className="truncate font-semibold text-ink-primary">
                        {ag.title}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10.5px] text-ink-muted tabular-nums">
                      {t.lanes[ag.lane]} · {(ag.elapsedMs / 1000).toFixed(1)}s
                    </div>
                  </div>

                  <div className="relative h-11 bg-canvas/40 px-2">
                    {agSegs.length === 0 ? (
                      <div className="flex h-full items-center px-2 text-[11.5px] text-ink-muted">
                        {t.timeline.waiting}
                      </div>
                    ) : (
                      agSegs.map((seg) => {
                        const leftPct = Math.min(
                          95,
                          (seg.startMs / maxMs) * 100
                        );
                        const widthPct = Math.max(
                          6,
                          Math.min(100 - leftPct, (seg.durationMs / maxMs) * 100)
                        );
                        return (
                          <div
                            key={seg.id}
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                              borderColor: meta.hex,
                              backgroundColor: `${meta.hex}22`,
                              color: meta.hex,
                            }}
                            className="absolute top-2 flex h-7 items-center overflow-hidden rounded-md border px-2 font-mono text-[10.5px] font-medium whitespace-nowrap"
                          >
                            {seg.label}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
