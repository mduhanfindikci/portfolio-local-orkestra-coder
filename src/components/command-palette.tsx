"use client";

import { useMemo, useState } from "react";
import { ALL_PROFESSIONS } from "@/lib/professions/catalog";
import { SWARM_RECIPES } from "@/lib/playbooks/recipes";
import type {
  ProfessionEntry,
  SwarmRecipe,
  ViewportMode,
} from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface CommandPaletteProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  onRunSwarm: () => void;
  onOpenProfessions: () => void;
  onOpenForge: () => void;
  onSwitchViewport: (v: ViewportMode) => void;
  onSelectRecipe: (r: SwarmRecipe) => void;
  onSelectProfession: (p: ProfessionEntry) => void;
  onToggleVoiceMute: () => void;
  onKillAll: () => void;
}

interface CommandItem {
  id: string;
  group: string;
  label: string;
  meta: string;
  action: () => void;
}

export function CommandPalette({
  lang,
  open,
  onClose,
  onRunSwarm,
  onOpenProfessions,
  onOpenForge,
  onSwitchViewport,
  onSelectRecipe,
  onSelectProfession,
  onToggleVoiceMute,
  onKillAll,
}: CommandPaletteProps) {
  const t = DICT[lang];
  const [query, setQuery] = useState("");

  const items = useMemo<CommandItem[]>(() => {
    const core: CommandItem[] = [
      {
        id: "cmd-run",
        group: lang === "tr" ? "AKSİYON" : "ACTION",
        label: t.command.runTeam,
        meta: "ENTER",
        action: onRunSwarm,
      },
      {
        id: "cmd-forge",
        group: lang === "tr" ? "AKSİYON" : "ACTION",
        label: t.rail.newAgentBtn,
        meta: "N",
        action: onOpenForge,
      },
      {
        id: "cmd-prof",
        group: lang === "tr" ? "AKSİYON" : "ACTION",
        label: t.rail.allProfessionsTitle,
        meta: "G",
        action: onOpenProfessions,
      },
      {
        id: "cmd-f1",
        group: lang === "tr" ? "GÖRÜNÜM" : "VIEW",
        label: t.views.MATRIX,
        meta: "F1",
        action: () => onSwitchViewport("MATRIX"),
      },
      {
        id: "cmd-f2",
        group: lang === "tr" ? "GÖRÜNÜM" : "VIEW",
        label: t.views.PATCHBAY,
        meta: "F2",
        action: () => onSwitchViewport("PATCHBAY"),
      },
      {
        id: "cmd-f3",
        group: lang === "tr" ? "GÖRÜNÜM" : "VIEW",
        label: t.views.ARTIFACT,
        meta: "F3",
        action: () => onSwitchViewport("ARTIFACT"),
      },
      {
        id: "cmd-f4",
        group: lang === "tr" ? "GÖRÜNÜM" : "VIEW",
        label: t.views.TIMELINE,
        meta: "F4",
        action: () => onSwitchViewport("TIMELINE"),
      },
      {
        id: "cmd-voice",
        group: lang === "tr" ? "SES" : "VOICE",
        label: `${t.voice.label} — ${t.voice.mute} / ${t.voice.unmute}`,
        meta: "V",
        action: onToggleVoiceMute,
      },
      {
        id: "cmd-kill",
        group: lang === "tr" ? "AKSİYON" : "ACTION",
        label: t.top.stopAll,
        meta: "STOP",
        action: onKillAll,
      },
    ];

    const recipeItems: CommandItem[] = SWARM_RECIPES.map((r) => ({
      id: `rec-${r.id}`,
      group: lang === "tr" ? "STÜDYO" : "STUDIO",
      label: r.name,
      meta: `${r.agents.length} ${t.rail.agentsCount}`,
      action: () => onSelectRecipe(r),
    }));

    const profItems: CommandItem[] = ALL_PROFESSIONS.map((p) => ({
      id: `prof-${p.id}`,
      group: "100",
      label: p.name,
      meta: p.sectorName,
      action: () => onSelectProfession(p),
    }));

    return [...core, ...recipeItems, ...profItems];
  }, [
    lang,
    onKillAll,
    onOpenForge,
    onOpenProfessions,
    onRunSwarm,
    onSelectProfession,
    onSelectRecipe,
    onSwitchViewport,
    onToggleVoiceMute,
    t,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 22);
    return items
      .filter(
        (i) =>
          i.label.toLowerCase().includes(q) ||
          i.group.toLowerCase().includes(q) ||
          i.meta.toLowerCase().includes(q)
      )
      .slice(0, 28);
  }, [items, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-16"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[70vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-strong bg-header text-[13px]"
      >
        <div className="flex items-center gap-2 border-b border-hairline bg-input px-3.5 py-3">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.palette.placeholder}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-hairline px-2 py-0.5 font-mono text-[10.5px] text-ink-muted hover:text-ink-primary"
          >
            ESC
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-hairline">
          {filtered.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                item.action();
                onClose();
              }}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-elevated"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="w-16 shrink-0 rounded bg-pane px-1.5 py-0.5 text-center font-mono text-[10px] font-semibold text-lane-think">
                  {item.group}
                </span>
                <span className="truncate font-medium text-ink-primary">
                  {item.label}
                </span>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                {item.meta}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
