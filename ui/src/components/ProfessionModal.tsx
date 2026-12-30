import { useEffect, useMemo, useState } from "react";
import { UI_TEXT, type Lang } from "../lib/i18n";
import {
  ALL_PROFESSIONS,
  SECTORS,
  type ProfessionOption,
} from "../lib/professions";
import { normalizeSearchText } from "../lib/v4Helpers";

interface ProfessionModalProps {
  lang: Lang;
  open: boolean;
  activeId: string;
  onClose: () => void;
  onSelect: (prof: ProfessionOption) => void;
}

export function ProfessionModal({
  lang,
  open,
  activeId,
  onClose,
  onSelect,
}: ProfessionModalProps) {
  const t = UI_TEXT[lang];
  const [query, setQuery] = useState("");
  const [sectorId, setSectorId] = useState<string>("ALL");

  useEffect(() => {
    if (open) {
      setQuery("");
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(query.trim());
    return ALL_PROFESSIONS.filter((p) => {
      if (sectorId !== "ALL" && p.sectorId !== sectorId) return false;
      if (!q) return true;
      return (
        normalizeSearchText(p.name).includes(q) ||
        normalizeSearchText(p.sectorLabelTr).includes(q) ||
        normalizeSearchText(p.sectorLabelEn).includes(q)
      );
    });
  }, [query, sectorId]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.profModalTitle}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[84vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-strong bg-surface"
      >
        <div className="flex items-center justify-between border-b border-subtle bg-canvas px-4 py-3">
          <div>
            <h2 className="text-[15px] font-semibold text-ink-primary">
              {t.profModalTitle}
            </h2>
            <p className="mt-0.5 text-[12px] text-ink-secondary">
              {t.profModalSub}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-subtle bg-surface px-2.5 py-1 text-[11.5px] text-ink-secondary hover:border-strong hover:text-ink-primary"
          >
            ESC ×
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-subtle bg-input px-4 py-2.5">
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.profSearch}
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <span className="font-mono text-[11.5px] text-ink-muted">
            {filtered.length}/100
          </span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="flex shrink-0 overflow-x-auto border-b border-subtle bg-canvas md:w-56 md:flex-col md:overflow-y-auto md:border-r md:border-b-0">
            <button
              type="button"
              onClick={() => setSectorId("ALL")}
              className={`flex shrink-0 items-center justify-between px-3.5 py-2.5 text-left text-[12px] ${
                sectorId === "ALL"
                  ? "bg-elevated font-semibold text-lane-plan"
                  : "text-ink-secondary hover:bg-surface"
              }`}
            >
              <span>{t.allSectors}</span>
              <span className="ml-2 font-mono text-[11px] text-ink-muted">100</span>
            </button>
            {SECTORS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSectorId(s.id)}
                className={`flex shrink-0 items-center justify-between px-3.5 py-2.5 text-left text-[12px] ${
                  sectorId === s.id
                    ? "bg-elevated font-semibold text-ink-primary"
                    : "text-ink-secondary hover:bg-surface"
                }`}
              >
                <span className="truncate">
                  {lang === "tr" ? s.nameTr : s.nameEn}
                </span>
                <span className="ml-2 font-mono text-[11px] text-ink-muted">
                  10
                </span>
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((p) => {
                const isActive = p.id === activeId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelect(p);
                      onClose();
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      isActive
                        ? "border-lane-plan bg-elevated"
                        : "border-subtle bg-canvas/70 hover:border-strong hover:bg-elevated/60"
                    }`}
                  >
                    <div className="text-[13px] font-semibold text-ink-primary">
                      {p.name}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-ink-muted">
                      {lang === "tr" ? p.sectorLabelTr : p.sectorLabelEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
