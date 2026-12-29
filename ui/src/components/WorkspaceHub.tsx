import { useEffect, useRef } from "react";
import type { Lang } from "../lib/i18n";

interface WorkspaceHubProps {
  lang: Lang;
  mode: "inline" | "modal";
  open?: boolean;
  activeWorkspace: string;
  recentWorkspaces: string[];
  onPickFolder: () => Promise<void>;
  onSelectRecent: (path: string) => Promise<void>;
  onClose?: () => void;
}

export function workspaceBasename(fullPath: string): string {
  const cleaned = fullPath.replace(/\/+$/, "");
  const idx = cleaned.lastIndexOf("/");
  return idx >= 0 ? cleaned.slice(idx + 1) || cleaned : cleaned;
}

function shortenPath(fullPath: string): string {
  const parts = fullPath.split("/").filter(Boolean);
  if (parts.length <= 3) return fullPath;
  return `…/${parts.slice(-3).join("/")}`;
}

export function WorkspaceHub({
  lang,
  mode,
  open = true,
  activeWorkspace,
  recentWorkspaces,
  onPickFolder,
  onSelectRecent,
  onClose,
}: WorkspaceHubProps) {
  const primaryBtnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (mode !== "modal" || !open) return;
    const frame = window.requestAnimationFrame(() => {
      primaryBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mode, open]);

  if (mode === "modal" && !open) return null;
  const isTr = lang === "tr";

  const body = (
    <div className="rounded-2xl border border-strong bg-surface p-5 shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-lane-build" />
            <h2 className="text-[15px] font-semibold text-ink-primary">
              {isTr
                ? "Çalışma Klasörü Seç (Masaüstü / Finder)"
                : "Select Project Workspace (Desktop / Finder)"}
            </h2>
          </div>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-secondary">
            {isTr
              ? "Güvenli başlangıç: Açıkça klasör seçilmeden hiçbir yerel dosyaya erişim verilmez. Masaüstünden veya Finder'dan proje klasörünü seç."
              : "Workspace Trust: No local folder is authorized on boot until you explicitly choose one from Desktop or Finder."}
          </p>
        </div>

        {mode === "modal" && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-subtle bg-canvas px-2.5 py-1 text-[12px] text-ink-secondary hover:border-strong hover:text-ink-primary"
          >
            Esc
          </button>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          ref={primaryBtnRef}
          type="button"
          onClick={() => {
            void onPickFolder();
            if (mode === "modal" && onClose) onClose();
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-lane-build px-4 py-2.5 text-[13px] font-semibold text-canvas transition-opacity hover:opacity-90"
        >
          <span>
            {isTr
              ? "Masaüstünden / Finder'dan Klasör Seç"
              : "Choose Folder from Desktop / Finder"}
          </span>
          <kbd className="rounded bg-canvas/20 px-1.5 py-0.5 font-mono text-[10.5px] font-bold">
            ⌘O
          </kbd>
        </button>

        {activeWorkspace && (
          <span
            className="truncate rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-[11.5px] text-ink-secondary"
            title={activeWorkspace}
          >
            {isTr ? "Aktif: " : "Active: "}
            <strong className="text-ink-primary">
              {workspaceBasename(activeWorkspace)}
            </strong>
          </span>
        )}
      </div>

      {recentWorkspaces.length > 0 && (
        <div className="mt-4 border-t border-subtle pt-3.5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
            {isTr ? "Son Çalışma Klasörleri" : "Recent Workspaces"}
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {recentWorkspaces.map((ws) => {
              const isActive = ws === activeWorkspace;
              return (
                <button
                  key={ws}
                  type="button"
                  onClick={() => {
                    void onSelectRecent(ws);
                    if (mode === "modal" && onClose) onClose();
                  }}
                  title={ws}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                    isActive
                      ? "border-lane-build/70 bg-lane-build/10 text-ink-primary"
                      : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink-primary"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-semibold">
                      {workspaceBasename(ws)}
                    </div>
                    <div className="truncate font-mono text-[10.5px] text-ink-muted">
                      {shortenPath(ws)}
                    </div>
                  </div>
                  {isActive && (
                    <span className="shrink-0 rounded bg-lane-build/20 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-lane-build">
                      {isTr ? "AKTİF" : "ACTIVE"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-muted">
        <span>
          •{" "}
          {isTr
            ? "Atomik SHA-256 yedek + tek tık geri alma"
            : "Atomic SHA-256 backup & 1-click rollback"}
        </span>
        <span>
          •{" "}
          {isTr
            ? "Proje kuralları: .orkestra/rules.md veya CLAUDE.md"
            : "Auto-loads .orkestra/rules.md or CLAUDE.md"}
        </span>
      </div>
    </div>
  );

  if (mode === "inline") {
    return <div className="mt-6">{body}</div>;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isTr ? "Çalışma Klasörü Seçici" : "Workspace Switcher"}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-xs"
    >
      <div className="w-full max-w-[600px]">{body}</div>
    </div>
  );
}
