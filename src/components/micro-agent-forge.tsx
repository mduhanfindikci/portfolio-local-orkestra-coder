"use client";

import { useState } from "react";
import {
  LANE_META,
  type Lane,
  type LocalRuntime,
  type MicroAgent,
  type PermissionMode,
} from "@/lib/engine/types";
import { DICT, type Lang } from "@/lib/i18n/dict";

interface MicroAgentForgeProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  runtimes: LocalRuntime[];
  existingAgents: MicroAgent[];
  initialRuntimeId?: string;
  initialPrompt?: string;
  onCreateAgent: (spec: {
    name: string;
    title: string;
    lane: Lane;
    laneAlias?: string;
    runtimeId: string;
    permission: PermissionMode;
    scope: string;
    systemPrompt: string;
    pipeTo: string[];
    autoMaster: boolean;
    autoVoice: boolean;
  }) => void;
}

const LANES: Lane[] = ["PLAN", "THINK", "BUILD", "VERIFY", "VOICE"];
const PERMISSIONS: PermissionMode[] = [
  "READ_ONLY",
  "WORKTREE_WRITE",
  "FULL_WRITE",
  "AUDIO_OUT",
];

export function MicroAgentForge({
  lang,
  open,
  onClose,
  runtimes,
  existingAgents,
  initialRuntimeId,
  initialPrompt,
  onCreateAgent,
}: MicroAgentForgeProps) {
  const t = DICT[lang];
  const [name, setName] = useState("specialist-agent");
  const [title, setTitle] = useState(
    lang === "tr" ? "Uzman Mikro-Ajan" : "Custom Specialist Agent"
  );
  const [lane, setLane] = useState<Lane>("THINK");
  const [laneAlias, setLaneAlias] = useState("");
  const [runtimeId, setRuntimeId] = useState(
    initialRuntimeId || runtimes[0]?.id || "claude-code"
  );
  const [permission, setPermission] = useState<PermissionMode>("READ_ONLY");
  const [scope, setScope] = useState("./workspace/**");
  const [systemPrompt, setSystemPrompt] = useState(
    initialPrompt ||
      (lang === "tr"
        ? "Gelen çıktıyı derinlemesine incele, kör noktaları bul ve somut iyileştirme öner."
        : "Analyze incoming outputs carefully, find blind spots, and propose concrete improvements.")
  );
  const [pipeTo, setPipeTo] = useState<string[]>([]);
  const [autoMaster, setAutoMaster] = useState(true);
  const [autoVoice, setAutoVoice] = useState(false);

  if (!open) return null;

  const toggleTarget = (id: string) => {
    setPipeTo((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.forge.title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onCreateAgent({
            name: name.trim().replace(/\s+/g, "-").toLowerCase() || "micro-agent",
            title: title.trim() || "Specialist Agent",
            lane,
            laneAlias: laneAlias.trim() || undefined,
            runtimeId,
            permission: lane === "VOICE" ? "AUDIO_OUT" : permission,
            scope: scope.trim() || "./**",
            systemPrompt: systemPrompt.trim(),
            pipeTo,
            autoMaster,
            autoVoice,
          });
          onClose();
        }}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-strong bg-header text-[12.5px]"
      >
        <div className="flex items-center justify-between border-b border-hairline bg-canvas px-4 py-3">
          <h2 className="text-[14px] font-semibold text-ink-primary">
            {t.forge.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-hairline bg-pane px-2 py-0.5 text-[11px] text-ink-secondary hover:border-strong"
          >
            ESC ×
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11.5px] font-medium text-ink-secondary">
                {t.forge.roleLabel}
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-md border border-hairline bg-input px-2.5 py-2 text-ink-primary focus:border-lane-plan focus:outline-none"
                required
              />
            </label>

            <label className="block">
              <span className="text-[11.5px] font-medium text-ink-secondary">
                {t.forge.nameLabel}
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-hairline bg-input px-2.5 py-2 font-mono text-[12px] text-ink-primary focus:border-lane-plan focus:outline-none"
                required
              />
            </label>
          </div>

          <div>
            <span className="text-[11.5px] font-medium text-ink-secondary">
              {t.forge.laneLabel}
            </span>
            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
              {LANES.map((l) => {
                const meta = LANE_META[l];
                const active = lane === l;
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      setLane(l);
                      if (l === "VOICE") setRuntimeId("local-tts");
                    }}
                    style={{
                      borderColor: active ? meta.hex : undefined,
                      color: active ? meta.hex : undefined,
                    }}
                    className={`rounded-md border py-2 text-center text-[12px] font-semibold ${
                      active
                        ? "bg-elevated"
                        : "border-hairline bg-pane text-ink-secondary hover:border-strong"
                    }`}
                  >
                    {t.lanes[l]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-[11.5px] font-medium text-ink-secondary">
                {t.forge.runtimeLabel}
              </span>
              <select
                value={runtimeId}
                onChange={(e) => setRuntimeId(e.target.value)}
                className="mt-1 w-full rounded-md border border-hairline bg-input px-2 py-2 text-ink-primary focus:border-lane-plan focus:outline-none"
              >
                {runtimes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.name} ({rt.status})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[11.5px] font-medium text-ink-secondary">
                {t.forge.permissionLabel}
              </span>
              <select
                value={permission}
                onChange={(e) =>
                  setPermission(e.target.value as PermissionMode)
                }
                className="mt-1 w-full rounded-md border border-hairline bg-input px-2 py-2 text-ink-primary focus:border-lane-plan focus:outline-none"
              >
                {PERMISSIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[11.5px] font-medium text-ink-secondary">
                {t.forge.badgeLabel}
              </span>
              <input
                type="text"
                value={laneAlias}
                onChange={(e) => setLaneAlias(e.target.value)}
                placeholder="CODE / LEGAL / AUDIO"
                className="mt-1 w-full rounded-md border border-hairline bg-input px-2.5 py-2 font-mono text-[12px] text-ink-primary placeholder:text-ink-muted focus:border-lane-plan focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[11.5px] font-medium text-ink-secondary">
              {t.forge.scopeLabel}
            </span>
            <input
              type="text"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="mt-1 w-full rounded-md border border-hairline bg-input px-2.5 py-2 font-mono text-[12px] text-ink-primary focus:border-lane-plan focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-[11.5px] font-medium text-ink-secondary">
              {t.forge.instructionsLabel}
            </span>
            <textarea
              rows={3}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="mt-1 w-full rounded-md border border-hairline bg-input p-2.5 text-ink-primary focus:border-lane-plan focus:outline-none"
            />
          </label>

          <div>
            <span className="text-[11.5px] font-medium text-ink-secondary">
              {t.forge.autoPipeLabel}
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {existingAgents.map((ag) => {
                const checked = pipeTo.includes(ag.id);
                return (
                  <button
                    key={ag.id}
                    type="button"
                    onClick={() => toggleTarget(ag.id)}
                    className={`rounded-md border px-2.5 py-1 text-[11.5px] ${
                      checked
                        ? "border-lane-voice bg-lane-voice/15 font-medium text-lane-voice"
                        : "border-hairline bg-pane text-ink-secondary hover:border-strong"
                    }`}
                  >
                    {checked ? "✓ " : ""}
                    {ag.title}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 border-t border-hairline pt-3 text-[12px]">
            <label className="flex cursor-pointer items-center gap-2 text-ink-primary">
              <input
                type="checkbox"
                checked={autoMaster}
                onChange={(e) => setAutoMaster(e.target.checked)}
                className="accent-[#E8B04B]"
              />
              {t.forge.autoMasterLabel}
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-ink-primary">
              <input
                type="checkbox"
                checked={autoVoice}
                onChange={(e) => setAutoVoice(e.target.checked)}
                className="accent-[#F29457]"
              />
              {t.forge.autoVoiceLabel}
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-hairline bg-canvas px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-hairline bg-pane px-3.5 py-1.5 text-ink-secondary hover:border-strong"
          >
            {t.forge.cancel}
          </button>
          <button
            type="submit"
            className="rounded-md bg-lane-build px-4 py-1.5 font-semibold text-canvas hover:opacity-90"
          >
            {t.forge.createBtn} ↵
          </button>
        </div>
      </form>
    </div>
  );
}
