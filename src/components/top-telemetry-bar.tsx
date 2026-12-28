"use client";

import type { SystemTelemetry, ViewportMode } from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface TopTelemetryBarProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  isDesktopApp: boolean;
  activeProfileLabel: string;
  viewport: ViewportMode;
  onViewportChange: (v: ViewportMode) => void;
  telemetry: SystemTelemetry;
  runningCount: number;
  totalCount: number;
  artifactCount: number;
  voiceMuted: boolean;
  voiceSpeaking: boolean;
  onToggleVoiceMute: () => void;
  onOpenProfessions: () => void;
  onOpenCommandPalette: () => void;
  onKillAll: () => void;
  onToggleMobileRail: () => void;
}

export function TopTelemetryBar({
  lang,
  onLangChange,
  isDesktopApp,
  activeProfileLabel,
  viewport,
  onViewportChange,
  telemetry,
  runningCount,
  totalCount,
  artifactCount,
  voiceMuted,
  voiceSpeaking,
  onToggleVoiceMute,
  onOpenProfessions,
  onOpenCommandPalette,
  onKillAll,
  onToggleMobileRail,
}: TopTelemetryBarProps) {
  const t = DICT[lang];
  const tabs: Array<{ id: ViewportMode; label: string }> = [
    { id: "MATRIX", label: t.views.MATRIX },
    { id: "PATCHBAY", label: t.views.PATCHBAY },
    {
      id: "ARTIFACT",
      label:
        artifactCount > 0
          ? `${t.views.ARTIFACT} (${artifactCount})`
          : t.views.ARTIFACT,
    },
    { id: "TIMELINE", label: t.views.TIMELINE },
  ];

  return (
    <header
      className={`mac-titlebar-drag flex h-12 shrink-0 items-center justify-between gap-3 border-b border-hairline bg-header pr-3 text-[12.5px] ${
        isDesktopApp ? "pl-[82px]" : "pl-3"
      }`}
    >
      {/* Left: Brand & Active Studio/Profession */}
      <div className="mac-no-drag flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleMobileRail}
          className="inline-flex h-8 items-center rounded-md border border-hairline bg-pane px-2.5 text-[12px] font-medium text-ink-primary hover:border-strong lg:hidden"
        >
          {t.menu}
        </button>

        <div className="flex items-center gap-2 whitespace-nowrap">
          <span
            className="flex h-5 w-5 items-center justify-center rounded border border-lane-build/50 bg-lane-build/15 font-mono text-[10px] font-bold text-lane-build"
            aria-hidden="true"
          >
            P
          </span>
          <span className="text-[13.5px] font-semibold tracking-tight text-ink-primary">
            {t.appName}
          </span>
        </div>

        <span className="hidden text-hairline sm:inline">/</span>

        <button
          type="button"
          onClick={onOpenProfessions}
          title={t.top.professionsTitle}
          className="flex h-8 min-w-0 items-center gap-1.5 rounded-md border border-hairline bg-pane px-2.5 text-left text-[12px] font-medium text-lane-plan transition-colors hover:border-lane-plan/70"
        >
          <span className="max-w-[130px] truncate sm:max-w-[200px]">
            {activeProfileLabel}
          </span>
          <span className="text-[10px] text-ink-muted">▾</span>
        </button>
      </div>

      {/* Center: Clean Segmented View Switcher */}
      <nav
        aria-label="Workspace views"
        className="mac-no-drag hidden items-center rounded-lg border border-hairline bg-canvas p-0.5 md:flex"
      >
        {tabs.map((tab) => {
          const active = viewport === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onViewportChange(tab.id)}
              className={`h-7 rounded-md px-3 text-[12px] font-medium transition-colors ${
                active
                  ? "bg-elevated text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Right: Telemetry pill, EN/TR switcher, Voice, Search & Stop */}
      <div className="mac-no-drag flex shrink-0 items-center gap-2">
        <div className="hidden items-center gap-2 rounded-md border border-hairline bg-pane px-2.5 py-1 font-mono text-[11px] text-ink-secondary xl:flex tabular-nums">
          <span>
            <strong className="text-lane-build">{runningCount}</strong>/
            {totalCount} {t.top.activeRatio}
          </span>
          <span className="text-hairline">|</span>
          <span>CPU {telemetry.cpuPct}%</span>
        </div>

        {/* Bilingual EN / TR Toggle */}
        <div
          role="group"
          aria-label="Language"
          className="flex h-8 items-center rounded-md border border-hairline bg-canvas p-0.5 text-[11px] font-semibold"
        >
          <button
            type="button"
            onClick={() => onLangChange("en")}
            className={`h-full rounded px-2 transition-colors ${
              lang === "en"
                ? "bg-elevated text-ink-primary"
                : "text-ink-muted hover:text-ink-primary"
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => onLangChange("tr")}
            className={`h-full rounded px-2 transition-colors ${
              lang === "tr"
                ? "bg-elevated text-ink-primary"
                : "text-ink-muted hover:text-ink-primary"
            }`}
          >
            TR
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleVoiceMute}
          className={`hidden h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors sm:flex ${
            voiceMuted
              ? "border-hairline bg-pane text-ink-muted hover:text-ink-primary"
              : voiceSpeaking
                ? "border-lane-voice bg-lane-voice/15 text-lane-voice"
                : "border-hairline bg-pane text-lane-voice hover:border-lane-voice/70"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              voiceMuted ? "bg-ink-muted" : "bg-lane-voice"
            }`}
          />
          <span>
            {voiceMuted
              ? t.top.voiceOff
              : voiceSpeaking
                ? t.top.voiceLive
                : t.top.voiceOn}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden h-8 items-center gap-1.5 rounded-md border border-hairline bg-pane px-2.5 text-[12px] text-ink-secondary hover:border-strong hover:text-ink-primary md:flex"
          title="⌘K"
        >
          <span>{t.top.commandPalette}</span>
          <kbd className="rounded border border-hairline bg-canvas px-1 font-mono text-[10px] text-ink-muted">
            ⌘K
          </kbd>
        </button>

        {runningCount > 0 && (
          <button
            type="button"
            onClick={onKillAll}
            className="flex h-8 items-center rounded-md border border-lane-err/70 bg-lane-err/15 px-3 text-[12px] font-semibold text-lane-err hover:bg-lane-err/25"
          >
            {t.top.stopAll}
          </button>
        )}
      </div>
    </header>
  );
}
