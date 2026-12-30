import { useEffect, useRef, useState } from "react";
import type { Lang } from "../lib/i18n";
import type {
  ExecutionMode,
  RuntimeInfo,
  StageModelConfig,
} from "../lib/types";

interface ModelPickerPopoverProps {
  lang: Lang;
  ollamaOnline: boolean;
  memoryGb: number;
  readyModels: RuntimeInfo[];
  preferredModel: string;
  onPreferredModelChange: (modelId: string) => void;
  stageModels: StageModelConfig;
  onStageModelsChange: (next: StageModelConfig) => void;
  executionMode: ExecutionMode;
  onExecutionModeChange: (mode: ExecutionMode) => void;
  maxTurns: number;
  onMaxTurnsChange: (turns: number) => void;
  autoBuildCheckConfirmed: boolean;
  onAutoBuildCheckChange: (confirmed: boolean) => void;
  contextWindow: number | null;
  onContextWindowChange: (ctx: number | null) => void;
}

export function ModelPickerPopover({
  lang,
  ollamaOnline,
  memoryGb,
  readyModels,
  preferredModel,
  onPreferredModelChange,
  stageModels,
  onStageModelsChange,
  executionMode,
  onExecutionModeChange,
  maxTurns,
  onMaxTurnsChange,
  autoBuildCheckConfirmed,
  onAutoBuildCheckChange,
  contextWindow,
  onContextWindowChange,
}: ModelPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [showStages, setShowStages] = useState(false);
  const [confirmAutoBuild, setConfirmAutoBuild] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isTr = lang === "tr";

  useEffect(() => {
    if (!open || executionMode !== "workspace_autonomous") {
      setConfirmAutoBuild(false);
    }
  }, [open, executionMode, autoBuildCheckConfirmed]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const localModels = readyModels.filter((m) => m.category === "ollama");
  const cliModels = readyModels.filter((m) => m.category === "cli");

  const hasCustomStages = Boolean(
    stageModels.planner || stageModels.critic || stageModels.builder
  );
  const selectedExternalCli =
    preferredModel.startsWith("cli:") ||
    Boolean(stageModels.builder?.startsWith("cli:"));

  const fallbackLocal = preferredModel.startsWith("ollama:")
    ? preferredModel
    : null;
  const distinctLocalSelected = new Set(
    [
      stageModels.planner || fallbackLocal,
      stageModels.critic || fallbackLocal,
      stageModels.builder || fallbackLocal,
    ].filter((x): x is string => Boolean(x && x.startsWith("ollama:")))
  ).size;
  const showRamSwapWarning = memoryGb > 0 && memoryGb < 24 && distinctLocalSelected >= 2;
  const showHighCtxRamWarning =
    memoryGb > 0 && memoryGb < 24 && Boolean(contextWindow && contextWindow >= 16384);

  const activeButtonLabel = hasCustomStages
    ? isTr
      ? "Aşama Özel Rota"
      : "Per-Stage Route"
    : preferredModel
      ? (readyModels.find((m) => m.id === preferredModel)?.name ?? preferredModel)
      : isTr
        ? "Oto (Yerel)"
        : "Auto (Local)";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className={`flex h-7 items-center gap-1.5 rounded-lg border px-2 font-mono text-[11px] transition-colors ${
          executionMode === "workspace_autonomous"
            ? "border-lane-plan/70 bg-lane-plan/15 text-lane-plan"
            : selectedExternalCli
              ? "border-lane-voice/60 bg-lane-voice/10 text-lane-voice"
              : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink-primary"
        }`}
        title={isTr ? "Model, aşama rotası ve otonom mod" : "Model, stage routing & autonomous mode"}
      >
        <span className="max-w-[140px] truncate">{activeButtonLabel}</span>
        {contextWindow && (
          <span className="rounded bg-elevated px-1 text-[9.5px] text-lane-think">
            {Math.round(contextWindow / 1024)}K
          </span>
        )}
        {executionMode === "workspace_autonomous" && (
          <span className="rounded bg-lane-plan/20 px-1 text-[9.5px] font-semibold">
            {isTr ? "OTO" : "AUTO"}
          </span>
        )}
        <span className="text-[9px] text-ink-muted">▴</span>
      </button>

      {open && (
        <div className="absolute bottom-9 left-0 z-40 max-h-[75vh] w-[340px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-strong bg-surface p-3 shadow-2xl">
          {/* Quick Single-Model List */}
          <div className="flex items-center justify-between text-[11px] font-semibold text-ink-secondary">
            <span>{isTr ? "Sohbet Modeli Seç" : "Select Chat Model"}</span>
            <span className="font-mono text-[10px] text-ink-muted">
              {ollamaOnline
                ? isTr
                  ? "Ollama Açık"
                  : "Ollama Ready"
                : isTr
                  ? "Ollama Kapalı"
                  : "Ollama Offline"}
            </span>
          </div>

          <div className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-0.5">
            <button
              type="button"
              onClick={() => {
                onPreferredModelChange("");
                onStageModelsChange({});
              }}
              className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11.5px] ${
                !preferredModel && !hasCustomStages
                  ? "border-lane-build/70 bg-lane-build/10 text-ink-primary"
                  : "border-subtle bg-canvas text-ink-secondary hover:border-strong"
              }`}
            >
              <span>{isTr ? "Otomatik (En İyi Yerel Ollama)" : "Auto-Route (Local Ollama)"}</span>
              <span className="font-mono text-[10px] text-lane-build">
                {isTr ? "[YEREL]" : "[LOCAL]"}
              </span>
            </button>

            {localModels.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onPreferredModelChange(m.id);
                  onStageModelsChange({});
                }}
                className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11.5px] ${
                  preferredModel === m.id && !hasCustomStages
                    ? "border-lane-build/70 bg-lane-build/10 text-ink-primary"
                    : "border-subtle bg-canvas text-ink-secondary hover:border-strong"
                }`}
              >
                <span className="truncate pr-2">{m.name}</span>
                <span className="shrink-0 font-mono text-[10px] text-lane-build">
                  {m.version.split("·")[0].trim()} {isTr ? "[YEREL]" : "[LOCAL]"}
                </span>
              </button>
            ))}

            {cliModels.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onPreferredModelChange(m.id);
                  onStageModelsChange({});
                }}
                className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11.5px] ${
                  preferredModel === m.id && !hasCustomStages
                    ? "border-lane-voice/70 bg-lane-voice/15 text-ink-primary"
                    : "border-subtle bg-canvas text-ink-secondary hover:border-strong"
                }`}
              >
                <span className="truncate pr-2">{m.name}</span>
                <span className="shrink-0 font-mono text-[10px] text-lane-voice">
                  {isTr ? "[HARİCİ/CLI]" : "[EXTERNAL CLI]"}
                </span>
              </button>
            ))}

            {!ollamaOnline && localModels.length === 0 && (
              <div className="rounded-lg border border-subtle bg-canvas px-2.5 py-2 text-[11px] text-ink-muted">
                {isTr
                  ? "Yerel Ollama kapalı. Terminal'de `ollama serve` çalıştırıp Yenile'ye basın."
                  : "Local Ollama is offline. Run `ollama serve` in Terminal and click Rescan."}
              </div>
            )}
          </div>

          {/* Expandable Per-Stage Routing */}
          <div className="mt-2.5 border-t border-subtle pt-2.5">
            <button
              type="button"
              onClick={() => setShowStages((v) => !v)}
              className="flex w-full items-center justify-between text-[11.5px] font-semibold text-lane-think hover:underline"
            >
              <span>
                {isTr
                  ? "Aşama Bazlı Model Ata (Plan / Kritik / Üretim)"
                  : "Per-Stage Model Routing (Plan / Critic / Build)"}
              </span>
              <span>{showStages ? "▾" : "▸"}</span>
            </button>

            {showStages && (
              <div className="mt-2 space-y-2 text-[11px]">
                <label className="block">
                  <span className="text-ink-muted">
                    {isTr ? "Planlayıcı (Yalnızca Yerel)" : "Planner (Local Only)"}
                  </span>
                  <select
                    value={stageModels.planner ?? ""}
                    onChange={(e) =>
                      onStageModelsChange({
                        ...stageModels,
                        planner: e.target.value || null,
                      })
                    }
                    className="mt-0.5 w-full rounded-md border border-subtle bg-input px-2 py-1 font-mono text-[11px] text-ink-primary"
                  >
                    <option value="">{isTr ? "Varsayılan Yerel" : "Default Local"}</option>
                    {localModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {isTr ? "[YEREL]" : "[LOCAL]"}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-ink-muted">
                    {isTr ? "Eleştirmen (Yalnızca Yerel)" : "Critic (Local Only)"}
                  </span>
                  <select
                    value={stageModels.critic ?? ""}
                    onChange={(e) =>
                      onStageModelsChange({
                        ...stageModels,
                        critic: e.target.value || null,
                      })
                    }
                    className="mt-0.5 w-full rounded-md border border-subtle bg-input px-2 py-1 font-mono text-[11px] text-ink-primary"
                  >
                    <option value="">{isTr ? "Varsayılan Yerel" : "Default Local"}</option>
                    {localModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {isTr ? "[YEREL]" : "[LOCAL]"}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-ink-muted">
                    {isTr
                      ? "Üretici / Builder (Yerel veya CLI)"
                      : "Builder (Local or External CLI)"}
                  </span>
                  <select
                    value={stageModels.builder ?? ""}
                    onChange={(e) =>
                      onStageModelsChange({
                        ...stageModels,
                        builder: e.target.value || null,
                      })
                    }
                    className="mt-0.5 w-full rounded-md border border-subtle bg-input px-2 py-1 font-mono text-[11px] text-ink-primary"
                  >
                    <option value="">{isTr ? "Planlayıcı ile Aynı" : "Same as Planner"}</option>
                    {localModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {isTr ? "[YEREL]" : "[LOCAL]"}
                      </option>
                    ))}
                    {cliModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {isTr ? "[HARİCİ/CLI]" : "[EXTERNAL CLI]"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {showRamSwapWarning && (
              <div className="mt-2 rounded-md border border-lane-plan/50 bg-lane-plan/10 px-2.5 py-1.5 text-[10.5px] leading-snug text-lane-plan">
                {isTr
                  ? `⚠ ${memoryGb} GB RAM'de 2+ farklı Ollama modeli seçmek model değişimi (swap) gecikmesine yol açabilir.`
                  : `⚠ Selecting 2+ distinct Ollama models on ${memoryGb} GB RAM may trigger model-swap thrashing.`}
              </div>
            )}

            {selectedExternalCli && (
              <div className="mt-2 rounded-md border border-lane-voice/50 bg-lane-voice/10 px-2.5 py-1.5 text-[10.5px] leading-snug text-lane-voice">
                {isTr
                  ? "Harici CLI aracı yetkilendirilmiş klasörde doğrudan dosya düzenleyebilir (ön-diff / SHA-256 yedeğini atlar) ve bulut API kullanabilir."
                  : "External CLI runs directly in the authorized workspace with user OS privileges (may edit files outside pre-apply Diff/SHA-256 checkpoints) and may send data to cloud APIs."}
              </div>
            )}
          </div>

          {/* Ollama Context Window (num_ctx) */}
          <div className="mt-2.5 border-t border-subtle pt-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-ink-secondary">
                {isTr ? "Bağlam Penceresi (num_ctx)" : "Ollama Context (num_ctx)"}
              </span>
              <span className="font-mono text-[10px] text-ink-muted">
                {contextWindow ? `${contextWindow} tok` : isTr ? "Varsayılan" : "Default"}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 font-mono text-[10.5px]">
              {(
                [
                  { label: isTr ? "Oto" : "Auto", val: null },
                  { label: "8K", val: 8192 },
                  { label: "16K", val: 16384 },
                  { label: "32K", val: 32768 },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onContextWindowChange(opt.val)}
                  className={`rounded-md border py-1 font-medium transition-colors ${
                    contextWindow === opt.val
                      ? "border-lane-think bg-lane-think/15 text-lane-think"
                      : "border-subtle bg-canvas text-ink-secondary hover:border-strong"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {contextWindow && contextWindow >= 16384 && (
              <div
                className={
                  showHighCtxRamWarning
                    ? "rounded-md border border-lane-plan/50 bg-lane-plan/10 px-2 py-1 text-[10px] text-lane-plan"
                    : "text-[10px] text-ink-muted"
                }
              >
                {showHighCtxRamWarning
                  ? isTr
                    ? `⚠ ${memoryGb} GB RAM'de ${Math.round(contextWindow / 1024)}K num_ctx yüksek KV-cache bellek baskısı oluşturabilir.`
                    : `⚠ ${Math.round(contextWindow / 1024)}K num_ctx on ${memoryGb} GB RAM may cause heavy KV-cache memory pressure.`
                  : isTr
                    ? "Büyük num_ctx KV-cache RAM kullanımını artırır."
                    : "Larger num_ctx increases Apple Silicon KV-cache RAM."}
              </div>
            )}
          </div>

          {/* Execution Mode Control */}
          <div className="mt-2.5 border-t border-subtle pt-2.5 space-y-2">
            <div className="text-[11px] font-semibold text-ink-secondary">
              {isTr ? "Dosya Yazma & Döngü Modu" : "Execution & File-Write Mode"}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setConfirmAutoBuild(false);
                  onExecutionModeChange("approved");
                  onAutoBuildCheckChange(false);
                }}
                className={`rounded-lg border px-2 py-1.5 font-medium ${
                  executionMode === "approved"
                    ? "border-lane-build bg-lane-build/15 text-lane-build"
                    : "border-subtle bg-canvas text-ink-secondary"
                }`}
              >
                {isTr ? "Onaylı (Önerilen)" : "Approved (Default)"}
              </button>
              <button
                type="button"
                onClick={() => onExecutionModeChange("workspace_autonomous")}
                className={`rounded-lg border px-2 py-1.5 font-medium ${
                  executionMode === "workspace_autonomous"
                    ? "border-lane-plan bg-lane-plan/15 text-lane-plan"
                    : "border-subtle bg-canvas text-ink-secondary"
                }`}
              >
                {isTr ? "Klasör İçi Otonom" : "Workspace Auto"}
              </button>
            </div>

            {executionMode === "workspace_autonomous" && (
              <div className="space-y-2 rounded-lg border border-lane-plan/40 bg-canvas p-2 text-[10.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-ink-secondary">
                    {isTr ? "Maksimum Düzeltme Turu" : "Max Refinement Turns"}
                  </span>
                  <div className="flex gap-1">
                    {[1, 2, 3].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => onMaxTurnsChange(n)}
                        className={`h-6 w-6 rounded border font-mono ${
                          maxTurns === n
                            ? "border-lane-plan bg-lane-plan/20 text-lane-plan"
                            : "border-subtle text-ink-muted"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-2 text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={autoBuildCheckConfirmed}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setConfirmAutoBuild(true);
                      } else {
                        setConfirmAutoBuild(false);
                        onAutoBuildCheckChange(false);
                      }
                    }}
                    className="mt-0.5"
                  />
                  <span>
                    {isTr
                      ? "Döngü içi Derleme Kontrolü (cargo/npm/dotnet)"
                      : "In-loop Build Check (cargo/npm/dotnet)"}
                  </span>
                </label>

                {confirmAutoBuild && !autoBuildCheckConfirmed && (
                  <div
                    role="alertdialog"
                    aria-label={
                      isTr
                        ? "Döngü İçi Derleme Kontrolü Onayı"
                        : "Confirm In-Loop Build Check"
                    }
                    className="space-y-1.5 rounded-md border border-lane-err/50 bg-lane-err/10 p-2 text-[10.5px] text-ink-primary"
                  >
                    <p>
                      {isTr
                        ? "Uyarı: Döngü içi derleme kontrolü yapay zekânın yazdığı betikleri (build.rs / package.json) kullanıcı yetkilerinizle otomatik çalıştırır."
                        : "Warning: In-loop Build Check automatically executes project scripts (build.rs / package.json) with your OS privileges."}
                    </p>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmAutoBuild(false)}
                        className="rounded border border-subtle bg-canvas px-2 py-0.5 text-ink-secondary"
                      >
                        {isTr ? "İptal" : "Cancel"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmAutoBuild(false);
                          onAutoBuildCheckChange(true);
                        }}
                        className="rounded bg-lane-plan px-2 py-0.5 font-semibold text-canvas"
                      >
                        {isTr ? "Riski Onaylıyorum" : "Confirm Opt-In"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
