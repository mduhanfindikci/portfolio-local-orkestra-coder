"use client";

import { useMemo, useState } from "react";
import {
  ALL_PROFESSIONS,
  SECTORS,
  getSectorById,
} from "@/lib/professions/catalog";
import type { ProfessionEntry, SectorId } from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface ProfessionPickerModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  onLoadProfessionSwarm: (profession: ProfessionEntry) => void;
  onAddProfessionToCurrentSwarm: (profession: ProfessionEntry) => void;
}

export function ProfessionPickerModal({
  lang,
  open,
  onClose,
  onLoadProfessionSwarm,
  onAddProfessionToCurrentSwarm,
}: ProfessionPickerModalProps) {
  const t = DICT[lang];
  const [query, setQuery] = useState("");
  const [activeSector, setActiveSector] = useState<SectorId | "ALL">("ALL");
  const [selected, setSelected] = useState<ProfessionEntry>(ALL_PROFESSIONS[3]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_PROFESSIONS.filter((p) => {
      if (activeSector !== "ALL" && p.sectorId !== activeSector) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sectorName.toLowerCase().includes(q) ||
        p.buildAlias.toLowerCase().includes(q)
      );
    });
  }, [query, activeSector]);

  if (!open) return null;

  const activeSelected =
    filtered.find((p) => p.id === selected.id) ?? filtered[0] ?? selected;
  const selectedSector = getSectorById(activeSelected.sectorId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.professions.title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-strong bg-header text-[13px]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-hairline bg-canvas px-4 py-3">
          <div>
            <h2 className="text-[14.5px] font-semibold text-ink-primary">
              {t.professions.title}
            </h2>
            <p className="mt-0.5 text-[12px] text-ink-secondary">
              {t.professions.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-hairline bg-pane px-2.5 py-1 text-[11.5px] text-ink-secondary hover:border-strong hover:text-ink-primary"
          >
            ESC ×
          </button>
        </div>

        {/* Search */}
        <div className="flex shrink-0 items-center gap-2 border-b border-hairline bg-input px-4 py-2.5">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.professions.searchPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <span className="font-mono text-[11.5px] text-ink-muted tabular-nums">
            {filtered.length} / 100
          </span>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="flex shrink-0 overflow-x-auto border-b border-hairline bg-canvas md:w-60 md:flex-col md:overflow-y-auto md:border-r md:border-b-0">
            <button
              type="button"
              onClick={() => setActiveSector("ALL")}
              className={`flex shrink-0 items-center justify-between border-r border-hairline px-3.5 py-2.5 text-left text-[12px] md:border-r-0 md:border-b ${
                activeSector === "ALL"
                  ? "bg-elevated font-semibold text-lane-plan"
                  : "text-ink-secondary hover:bg-pane"
              }`}
            >
              <span>{t.professions.allSectors}</span>
              <span className="ml-2 font-mono text-[11px] text-ink-muted">
                100
              </span>
            </button>

            {SECTORS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveSector(s.id)}
                className={`flex shrink-0 items-center justify-between border-r border-hairline px-3.5 py-2.5 text-left text-[12px] md:border-r-0 md:border-b ${
                  activeSector === s.id
                    ? "bg-elevated font-semibold text-ink-primary"
                    : "text-ink-secondary hover:bg-pane"
                }`}
              >
                <span className="truncate">{s.shortName}</span>
                <span className="ml-2 font-mono text-[11px] text-ink-muted">
                  {s.professions.length}
                </span>
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto bg-pane p-3.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((prof) => {
                const isSel = activeSelected.id === prof.id;
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() => setSelected(prof)}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      isSel
                        ? "border-lane-plan bg-elevated text-ink-primary"
                        : "border-hairline bg-canvas/70 text-ink-secondary hover:border-strong hover:text-ink-primary"
                    }`}
                  >
                    <div className="text-[13px] font-semibold text-ink-primary">
                      {prof.name}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-ink-muted">
                      <span className="truncate">{prof.sectorName}</span>
                      <span className="ml-1 shrink-0 font-mono text-[10px] text-lane-build">
                        {prof.buildAlias}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-col gap-3 border-t border-strong bg-canvas px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <span className="font-semibold text-ink-primary">
                {activeSelected.name}
              </span>
              <span className="text-ink-muted">·</span>
              <span className="text-lane-plan">{t.lanes.PLAN}</span>
              <span className="text-ink-muted">→</span>
              <span className="text-lane-think">{t.lanes.THINK}</span>
              <span className="text-ink-muted">→</span>
              <span className="text-lane-build">
                {activeSelected.buildAlias}
              </span>
              <span className="text-ink-muted">→</span>
              <span className="text-lane-voice">{t.lanes.VOICE}</span>
            </div>
            <div className="mt-0.5 truncate text-[11.5px] text-ink-secondary">
              {t.professions.sampleTask}: {selectedSector.sampleTask}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-[12px]">
            <button
              type="button"
              onClick={() => {
                onAddProfessionToCurrentSwarm(activeSelected);
                onClose();
              }}
              className="rounded-md border border-hairline bg-pane px-3 py-1.5 font-medium text-lane-think hover:border-lane-think"
            >
              {t.professions.addToCurrent}
            </button>
            <button
              type="button"
              onClick={() => {
                onLoadProfessionSwarm(activeSelected);
                onClose();
              }}
              className="rounded-md bg-lane-build px-3.5 py-1.5 font-semibold text-canvas hover:opacity-90"
            >
              {t.professions.loadStudio} ↵
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
