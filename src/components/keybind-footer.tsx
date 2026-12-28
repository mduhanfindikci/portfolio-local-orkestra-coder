"use client";

import type { ViewportMode } from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface KeybindFooterProps {
  lang: Lang;
  viewport: ViewportMode;
  onViewportChange: (v: ViewportMode) => void;
  onOpenCommandPalette: () => void;
  onOpenProfessions: () => void;
  onOpenForge: () => void;
  onToggleMasterExpand: () => void;
  onToggleVoiceMute: () => void;
  runningCount: number;
  masterCount: number;
  pipeFireCount: number;
}

export function KeybindFooter({
  lang,
  viewport,
  onViewportChange,
  onOpenCommandPalette,
  onOpenProfessions,
  onOpenForge,
  onToggleMasterExpand,
  onToggleVoiceMute,
  runningCount,
  masterCount,
  pipeFireCount,
}: KeybindFooterProps) {
  const t = DICT[lang];
  const hints: Array<{ key: string; label: string; onClick: () => void }> = [
    { key: "⌘K", label: t.footer.cmd, onClick: onOpenCommandPalette },
    { key: "G", label: t.footer.professions, onClick: onOpenProfessions },
    { key: "N", label: t.footer.newAgent, onClick: onOpenForge },
    { key: "M", label: t.footer.master, onClick: onToggleMasterExpand },
    { key: "V", label: t.footer.voice, onClick: onToggleVoiceMute },
  ];

  return (
    <footer className="flex h-8 shrink-0 items-center justify-between gap-2 border-t border-hairline bg-header px-3 text-[11px] text-ink-secondary">
      {/* Desktop shortcuts */}
      <div className="hidden items-center gap-3 overflow-x-auto md:flex">
        {hints.map((h) => (
          <button
            key={h.key}
            type="button"
            onClick={h.onClick}
            className="flex items-center gap-1.5 whitespace-nowrap hover:text-ink-primary"
          >
            <kbd className="rounded border border-hairline bg-pane px-1.5 py-0.5 font-mono text-[10px] text-ink-primary">
              {h.key}
            </kbd>
            <span>{h.label}</span>
          </button>
        ))}
      </div>

      {/* Mobile compact view switcher */}
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto md:hidden">
        {(["MATRIX", "PATCHBAY", "ARTIFACT", "TIMELINE"] as ViewportMode[]).map(
          (v) => (
            <button
              key={v}
              type="button"
              onClick={() => onViewportChange(v)}
              className={`shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                viewport === v
                  ? "border-lane-plan bg-lane-plan/15 text-lane-plan"
                  : "border-hairline text-ink-muted"
              }`}
            >
              {t.views[v]}
            </button>
          )
        )}
      </div>

      {/* Live Status Counters */}
      <div className="flex shrink-0 items-center gap-2.5 font-mono text-[10.5px] text-ink-muted tabular-nums">
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              runningCount > 0 ? "bg-lane-build" : "bg-ink-muted"
            }`}
          />
          <span className="text-ink-secondary">
            {t.footer.streams}: {runningCount}
          </span>
        </span>
        <span className="hidden sm:inline">
          {t.footer.routed}: {pipeFireCount}
        </span>
        <span className="hidden sm:inline">
          {t.footer.outputs}: {masterCount}
        </span>
      </div>
    </footer>
  );
}
