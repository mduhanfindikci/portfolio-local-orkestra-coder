import type { BatchApplyItem, VibecoderArtifact } from "./types";

export interface FilterableCommand {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  keywords?: string;
}

/**
 * Matches a code block's "Apply" click in chat back to an existing VibecoderArtifact
 * on that message so edits made in BrainDrawer's Edit mode stay linked to Apply All.
 */
export function resolveArtifactForCodeApply(
  msgArtifacts: VibecoderArtifact[],
  code: string,
  codeLang: string,
  suggestedPath: string | undefined,
  makeId: () => string
): VibecoderArtifact {
  if (suggestedPath) {
    const byPath = msgArtifacts.find((a) => a.filePath === suggestedPath);
    if (byPath) return byPath;
  }
  const byContent = msgArtifacts.find((a) => a.content === code);
  if (byContent) return byContent;

  const fallbackPath = suggestedPath ?? `vibecode.${codeLang}`;
  return {
    id: makeId(),
    title: fallbackPath,
    language: codeLang,
    filePath: fallbackPath,
    content: code,
    previewHtml: codeLang === "html" ? code : null,
  };
}

/**
 * Builds deduplicated batch-apply payloads (latest wins per path), merging any
 * live user edits from `editedContents`.
 */
export function buildBatchApplyItems(
  batchArtifacts: VibecoderArtifact[],
  editedContents: Record<string, string>
): BatchApplyItem[] {
  const dedup = new Map<string, string>();
  for (const a of batchArtifacts) {
    if (a.filePath) {
      dedup.set(a.filePath, editedContents[a.id] ?? a.content);
    }
  }
  return Array.from(dedup.entries()).map(([relPath, content]) => ({
    relPath,
    content,
  }));
}

/**
 * Resolves HTML for the sandboxed live-preview iframe, reflecting user edits
 * made in BrainDrawer's Edit tab immediately.
 */
export function resolvePreviewHtml(
  artifact: VibecoderArtifact | null,
  effectiveContent: string,
  isEdited: boolean
): string | null {
  if (!artifact) return null;
  if (!artifact.previewHtml && artifact.language !== "html") return null;
  return isEdited ? effectiveContent : (artifact.previewHtml ?? null);
}

/**
 * Multi-token case-insensitive command filter used by CommandPalette (Cmd+K).
 */
export function filterPaletteCommands<T extends FilterableCommand>(
  commands: T[],
  query: string
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return commands;
  const tokens = q.split(/\s+/).filter(Boolean);
  return commands.filter((cmd) => {
    const hay =
      `${cmd.group} ${cmd.label} ${cmd.subtitle ?? ""} ${cmd.keywords ?? ""}`.toLowerCase();
    return tokens.every((tok) => hay.includes(tok));
  });
}
