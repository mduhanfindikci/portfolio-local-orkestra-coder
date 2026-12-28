"use client";

import { useState } from "react";
import {
  LANE_META,
  type LocalRuntime,
  type MicroAgent,
  type SwarmRecipe,
} from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface LeftAgentRailProps {
  lang: Lang;
  runtimes: LocalRuntime[];
  agents: MicroAgent[];
  recipes: SwarmRecipe[];
  activeRecipeId: string | null;
  focusedAgentId: string | null;
  onSelectRecipe: (recipe: SwarmRecipe) => void;
  onFocusAgent: (agentId: string) => void;
  onRemoveAgent: (agentId: string) => void;
  onQuickSpawnFromRuntime: (runtime: LocalRuntime) => void;
  onOpenForge: () => void;
  onOpenProfessions: () => void;
  onRefreshRuntimes: () => void;
  refreshing: boolean;
}

export function LeftAgentRail({
  lang,
  runtimes,
  agents,
  recipes,
  activeRecipeId,
  focusedAgentId,
  onSelectRecipe,
  onFocusAgent,
  onRemoveAgent,
  onQuickSpawnFromRuntime,
  onOpenForge,
  onOpenProfessions,
  onRefreshRuntimes,
  refreshing,
}: LeftAgentRailProps) {
  const t = DICT[lang];
  const [section, setSection] = useState<"RECIPES" | "AGENTS" | "RUNTIMES">(
    "RECIPES"
  );

  return (
    <aside className="flex h-full w-full flex-col border-r border-hairline bg-header text-[13px] select-none">
      {/* 100 Professions Directory Highlight Button */}
      <div className="border-b border-hairline p-3">
        <button
          type="button"
          onClick={onOpenProfessions}
          className="flex w-full items-center justify-between rounded-lg border border-hairline bg-pane px-3 py-2.5 text-left transition-colors hover:border-lane-plan/70 hover:bg-elevated"
        >
          <div className="min-w-0 pr-2">
            <div className="text-[13px] font-semibold text-ink-primary">
              {t.rail.allProfessionsTitle}
            </div>
            <div className="mt-0.5 text-[11.5px] text-ink-secondary">
              {t.rail.allProfessionsSub}
            </div>
          </div>
          <kbd className="shrink-0 rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10.5px] text-lane-plan">
            G
          </kbd>
        </button>

        {/* Clean Segmented Tabs */}
        <div className="mt-2.5 grid grid-cols-3 rounded-lg border border-hairline bg-canvas p-0.5 text-[11.5px] font-medium">
          <button
            type="button"
            onClick={() => setSection("RECIPES")}
            className={`rounded-md py-1.5 text-center transition-colors ${
              section === "RECIPES"
                ? "bg-elevated text-ink-primary"
                : "text-ink-muted hover:text-ink-primary"
            }`}
          >
            {t.rail.tabStudios} ({recipes.length})
          </button>
          <button
            type="button"
            onClick={() => setSection("AGENTS")}
            className={`rounded-md py-1.5 text-center transition-colors ${
              section === "AGENTS"
                ? "bg-elevated text-ink-primary"
                : "text-ink-muted hover:text-ink-primary"
            }`}
          >
            {t.rail.tabAgents} ({agents.length})
          </button>
          <button
            type="button"
            onClick={() => setSection("RUNTIMES")}
            className={`rounded-md py-1.5 text-center transition-colors ${
              section === "RUNTIMES"
                ? "bg-elevated text-ink-primary"
                : "text-ink-muted hover:text-ink-primary"
            }`}
          >
            {t.rail.tabLocal} ({runtimes.length})
          </button>
        </div>
      </div>

      {/* Scrollable Section Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
        {section === "RECIPES" && (
          <div className="space-y-1.5">
            <div className="px-1.5 py-1 text-[11px] font-medium text-ink-muted">
              {t.rail.studiosHeading}
            </div>
            {recipes.map((recipe) => {
              const active = recipe.id === activeRecipeId;
              return (
                <button
                  key={recipe.id}
                  type="button"
                  onClick={() => onSelectRecipe(recipe)}
                  className={`block w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? "border-lane-plan/60 bg-elevated text-ink-primary"
                      : "border-transparent bg-pane/60 text-ink-secondary hover:border-hairline hover:bg-pane hover:text-ink-primary"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] text-ink-muted">
                      {recipe.code} · {recipe.agents.length} {t.rail.agentsCount}
                    </span>
                    {recipe.flagship && (
                      <span className="rounded bg-lane-plan/15 px-1.5 py-0.5 text-[10px] font-semibold text-lane-plan">
                        {t.rail.flagship}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[12.5px] font-semibold leading-snug text-ink-primary">
                    {recipe.name}
                  </div>
                  <div className="mt-1 truncate text-[11px] text-ink-muted">
                    {recipe.deliverableSummary}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {section === "AGENTS" && (
          <div className="space-y-1.5">
            <div className="px-1.5 py-1 text-[11px] font-medium text-ink-muted">
              {t.rail.agentsHeading}
            </div>
            {agents.map((agent) => {
              const meta = LANE_META[agent.lane];
              const focused = agent.id === focusedAgentId;
              return (
                <div
                  key={agent.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                    focused
                      ? "border-strong bg-elevated"
                      : "border-hairline/60 bg-pane/60 hover:border-hairline hover:bg-pane"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onFocusAgent(agent.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.hex }}
                      />
                      <span className="truncate text-[12.5px] font-semibold text-ink-primary">
                        {agent.title}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-muted">
                      <span
                        className="font-mono text-[10px] font-semibold"
                        style={{ color: meta.hex }}
                      >
                        {t.lanes[agent.lane]}
                      </span>
                      <span>·</span>
                      <span className="truncate font-mono text-[10.5px]">
                        {agent.runtimeId}
                      </span>
                    </div>
                  </button>
                  {agents.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveAgent(agent.id)}
                      className="rounded px-1.5 py-0.5 text-[13px] text-ink-muted hover:bg-lane-err/15 hover:text-lane-err"
                      title={t.rail.removeAgent}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {section === "RUNTIMES" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1.5 py-1 text-[11px] font-medium text-ink-muted">
              <span>{t.rail.localHeading}</span>
              <button
                type="button"
                onClick={onRefreshRuntimes}
                className="text-lane-think hover:underline"
              >
                {refreshing ? t.rail.scanning : t.rail.refresh}
              </button>
            </div>
            {runtimes.map((rt) => (
              <div
                key={rt.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-hairline/60 bg-pane/70 px-2.5 py-2 hover:border-hairline"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        rt.status === "READY"
                          ? "bg-lane-build"
                          : rt.status === "DEMO"
                            ? "bg-lane-plan"
                            : "bg-ink-muted"
                      }`}
                    />
                    <span className="truncate text-[12.5px] font-medium text-ink-primary">
                      {rt.name}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-ink-muted">
                    {rt.version} · {rt.note}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickSpawnFromRuntime(rt)}
                  className="shrink-0 rounded-md border border-hairline bg-canvas px-2 py-1 text-[11px] font-medium text-ink-secondary hover:border-lane-build hover:text-lane-build"
                >
                  {t.rail.addAgentShort}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Create Agent Button */}
      <div className="border-t border-hairline bg-header p-3">
        <button
          type="button"
          onClick={onOpenForge}
          className="flex w-full items-center justify-between rounded-lg border border-strong bg-elevated px-3 py-2 text-[12.5px] font-semibold text-ink-primary transition-colors hover:border-lane-build hover:text-lane-build"
        >
          <span>+ {t.rail.newAgentBtn}</span>
          <kbd className="rounded border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
            N
          </kbd>
        </button>
      </div>
    </aside>
  );
}
