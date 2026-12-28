"use client";

import { useState } from "react";
import {
  LANE_META,
  type Lane,
  type MasterBlock,
  type MicroAgent,
} from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface MasterOutputBusProps {
  lang: Lang;
  blocks: MasterBlock[];
  agents: MicroAgent[];
  expanded: boolean;
  onToggleExpand: () => void;
  onDispatchBlockToAgent: (block: MasterBlock, targetAgentId: string) => void;
  onSpeakBlock: (block: MasterBlock) => void;
  onForkAgentFromBlock: (block: MasterBlock) => void;
  onClearBlocks: () => void;
}

export function MasterOutputBus({
  lang,
  blocks,
  agents,
  expanded,
  onToggleExpand,
  onDispatchBlockToAgent,
  onSpeakBlock,
  onForkAgentFromBlock,
  onClearBlocks,
}: MasterOutputBusProps) {
  const t = DICT[lang];
  const [filterLane, setFilterLane] = useState<Lane | "ALL">("ALL");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dispatchOpenId, setDispatchOpenId] = useState<string | null>(null);

  const visible =
    filterLane === "ALL"
      ? blocks
      : blocks.filter((b) => b.lane === filterLane);

  const handleExportMarkdown = () => {
    const md = [
      `# Portfolio Local Manager — ${t.master.title}`,
      `${new Date().toLocaleString()}`,
      "",
      ...blocks.map(
        (b) =>
          `## #${String(b.seq).padStart(2, "0")} [${t.lanes[b.lane]} · ${b.title}] (${b.ts})\n\n${b.summary}\n\n${b.content}\n`
      ),
    ].join("\n---\n\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "portfolio-local-manager-master-output.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label={t.master.title}
      className={`flex shrink-0 flex-col border-t border-strong bg-canvas transition-all ${
        expanded ? "h-[48vh] min-h-[260px]" : "h-[176px]"
      }`}
    >
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline bg-header px-3.5 py-2 text-[12px]">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-ink-primary">
            {t.master.title}
          </span>
          <span className="rounded bg-lane-plan/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-lane-plan tabular-nums">
            {blocks.length} {t.master.blocks}
          </span>

          <div className="hidden items-center gap-1 md:flex">
            {(["ALL", "PLAN", "THINK", "BUILD", "VERIFY", "VOICE"] as const).map(
              (lane) => (
                <button
                  key={lane}
                  type="button"
                  onClick={() => setFilterLane(lane)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    filterLane === lane
                      ? "bg-elevated text-ink-primary"
                      : "text-ink-muted hover:text-ink-primary"
                  }`}
                >
                  {lane === "ALL" ? t.master.all : t.lanes[lane]}
                </button>
              )
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-[11.5px]">
          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={blocks.length === 0}
            className="rounded-md border border-hairline bg-pane px-2.5 py-1 text-ink-secondary hover:border-lane-build hover:text-lane-build disabled:opacity-40"
          >
            {t.master.exportMd}
          </button>
          <button
            type="button"
            onClick={onClearBlocks}
            disabled={blocks.length === 0}
            className="rounded-md border border-hairline bg-pane px-2.5 py-1 text-ink-muted hover:border-lane-err hover:text-lane-err disabled:opacity-40"
          >
            {t.master.clear}
          </button>
          <button
            type="button"
            onClick={onToggleExpand}
            className="rounded-md border border-hairline bg-pane px-2.5 py-1 font-medium text-ink-primary hover:border-lane-plan"
          >
            {expanded ? t.master.collapse : t.master.expand}
          </button>
        </div>
      </div>

      {/* Blocks Stream */}
      <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-hairline">
        {visible.length === 0 ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-[12.5px] text-ink-muted">
            {t.master.empty}
          </div>
        ) : (
          visible.map((block) => {
            const meta = LANE_META[block.lane];
            const isDispatchOpen = dispatchOpenId === block.id;
            return (
              <div
                key={block.id}
                className="flex flex-col gap-2 px-3.5 py-2.5 hover:bg-pane/70 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                    <span className="font-mono text-[11px] text-ink-muted">
                      #{String(block.seq).padStart(2, "0")}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        backgroundColor: `${meta.hex}20`,
                        color: meta.hex,
                      }}
                    >
                      {t.lanes[block.lane]}
                    </span>
                    <span className="font-semibold text-ink-primary">
                      {block.title}
                    </span>
                    <span className="font-mono text-[10.5px] text-ink-muted">
                      {block.ts}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[12.5px] text-ink-secondary">
                    {block.summary}
                  </p>
                </div>

                {/* Bi-directional Re-Dispatch Actions */}
                <div className="relative flex shrink-0 flex-wrap items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setDispatchOpenId(isDispatchOpen ? null : block.id)
                    }
                    className="rounded-md border border-lane-build/50 bg-lane-build/10 px-2.5 py-1 font-medium text-lane-build hover:bg-lane-build/20"
                  >
                    {t.master.sendToAgent} ▾
                  </button>

                  {isDispatchOpen && (
                    <div className="absolute right-0 bottom-full z-30 mb-1.5 w-60 rounded-lg border border-strong bg-header p-1.5">
                      <div className="border-b border-hairline px-2 py-1 text-[10.5px] font-medium text-ink-muted">
                        {t.master.pickTarget}
                      </div>
                      {agents.map((ag) => (
                        <button
                          key={ag.id}
                          type="button"
                          onClick={() => {
                            onDispatchBlockToAgent(block, ag.id);
                            setDispatchOpenId(null);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] hover:bg-elevated"
                        >
                          <span className="truncate font-medium text-ink-primary">
                            {ag.title}
                          </span>
                          <span
                            className="shrink-0 font-mono text-[10px]"
                            style={{ color: LANE_META[ag.lane].hex }}
                          >
                            {t.lanes[ag.lane]}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onSpeakBlock(block)}
                    className="rounded-md border border-hairline bg-pane px-2 py-1 text-lane-voice hover:border-lane-voice"
                  >
                    {t.master.speak}
                  </button>

                  <button
                    type="button"
                    onClick={() => onForkAgentFromBlock(block)}
                    className="rounded-md border border-hairline bg-pane px-2 py-1 text-lane-think hover:border-lane-think"
                  >
                    {t.master.forkAgent}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(`${block.title}\n\n${block.content}`)
                        .catch(() => {});
                      setCopiedId(block.id);
                      setTimeout(() => setCopiedId(null), 1200);
                    }}
                    className="rounded-md border border-hairline bg-pane px-2 py-1 text-ink-secondary hover:border-strong hover:text-ink-primary"
                  >
                    {copiedId === block.id ? t.master.copied : t.master.copy}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
