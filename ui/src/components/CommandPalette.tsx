import { useEffect, useMemo, useRef, useState } from "react";
import type { Lang } from "../lib/i18n";
import { filterPaletteCommands } from "../lib/v4Helpers";

export interface PaletteCommand {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  shortcut?: string;
  keywords?: string;
  run: () => void;
}

interface CommandPaletteProps {
  lang: Lang;
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
}

export function CommandPalette({
  lang,
  open,
  commands,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isTr = lang === "tr";

  const filtered = useMemo(
    () => filterPaletteCommands(commands, query),
    [commands, query]
  );

  const clampedIndex =
    filtered.length === 0 ? 0 : Math.min(selectedIndex, filtered.length - 1);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIndex(0);
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[clampedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, clampedIndex]);

  if (!open) return null;

  const executeAt = (idx: number) => {
    const target = filtered[idx];
    if (!target) return;
    onClose();
    target.run();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTr ? "Komut Paleti" : "Command Palette"}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[11vh] backdrop-blur-xs"
    >
      <div className="w-full max-w-[580px] overflow-hidden rounded-2xl border border-strong bg-surface shadow-2xl">
        <div className="flex items-center gap-2 border-b border-subtle bg-canvas px-3.5 py-2.5">
          <span className="font-mono text-[12px] font-bold text-lane-plan">
            ⌘K
          </span>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls="command-palette-listbox"
            aria-activedescendant={
              filtered[clampedIndex]
                ? `palette-opt-${filtered[clampedIndex].id}`
                : undefined
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                if (filtered.length > 0) {
                  setSelectedIndex((prev) => (prev + 1) % filtered.length);
                }
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                if (filtered.length > 0) {
                  setSelectedIndex(
                    (prev) => (prev - 1 + filtered.length) % filtered.length
                  );
                }
              } else if (e.key === "Enter") {
                e.preventDefault();
                executeAt(clampedIndex);
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder={
              isTr
                ? "Klasör aç, model değiştir, VS Code/Unity, geri al..."
                : "Open folder, switch model, VS Code/Unity, rollback..."
            }
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <kbd className="rounded border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
            ESC
          </kbd>
        </div>

        <div
          id="command-palette-listbox"
          role="listbox"
          aria-label={isTr ? "Komut listesi" : "Commands list"}
          className="max-h-[58vh] overflow-y-auto p-1.5"
        >
          {filtered.length === 0 ? (
            <div className="px-3 py-8 text-center text-[12.5px] text-ink-muted">
              {isTr ? "Eşleşen komut bulunamadı." : "No matching commands."}
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const active = idx === clampedIndex;
              return (
                <button
                  key={cmd.id}
                  id={`palette-opt-${cmd.id}`}
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeAt(idx)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                    active
                      ? "bg-elevated text-ink-primary"
                      : "text-ink-secondary hover:bg-canvas/70"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="shrink-0 rounded bg-canvas px-1.5 py-0.5 font-mono text-[9.5px] text-lane-think">
                        {cmd.group}
                      </span>
                      <span className="truncate text-[13px] font-medium text-ink-primary">
                        {cmd.label}
                      </span>
                    </div>
                    {cmd.subtitle && (
                      <div className="mt-0.5 truncate pl-0.5 font-mono text-[10.5px] text-ink-muted">
                        {cmd.subtitle}
                      </div>
                    )}
                  </div>

                  {cmd.shortcut && (
                    <kbd className="shrink-0 rounded border border-subtle bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                      {cmd.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-subtle bg-canvas px-3.5 py-1.5 font-mono text-[10px] text-ink-muted">
          <span>
            {isTr ? "↑↓ Gezin · ↵ Çalıştır" : "↑↓ Navigate · ↵ Run"}
          </span>
          <span>
            {filtered.length} {isTr ? "komut" : "commands"}
          </span>
        </div>
      </div>
    </div>
  );
}
