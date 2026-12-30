import type { BatchApplyItem, VibecoderArtifact } from "./types";

export interface FilterableCommand {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  keywords?: string;
}

export const PREVIEW_CSP_POLICY =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none';";

const PREVIEW_CSP_META = `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP_POLICY}">`;

/**
 * Injects a restrictive Content-Security-Policy <meta> tag into the real <head>
 * of sandboxed Vibecoder preview HTML. Uses inert DOMParser in browser runtimes
 * so <header>, HTML5 bogus comments (`--!>`), unclosed comments, or <head>
 * inside <script> cannot neutralize CSP enforcement, with a hardened fallback
 * for non-DOM runtimes (e.g., Node unit tests).
 */
export function injectPreviewSandboxCsp(html: string): string {
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const meta = doc.createElement("meta");
    meta.setAttribute("http-equiv", "Content-Security-Policy");
    meta.setAttribute("content", PREVIEW_CSP_POLICY);
    doc.head.prepend(meta);
    return `<!doctype html>${doc.documentElement.outerHTML}`;
  }

  // Non-DOM fallback: strip standard, HTML5 bogus (`--!>`), and unclosed comments,
  // then match ONLY a genuine <head> tag (never <header>).
  const cleaned = html.replace(/<!--[\s\S]*?(?:--!?>|$)/g, "");
  const headTagRe = /<head(\s[^>]*)?>/i;
  if (headTagRe.test(cleaned)) {
    return cleaned.replace(
      headTagRe,
      (_match, attrs = "") => `<head${attrs}>${PREVIEW_CSP_META}`
    );
  }
  return `<!doctype html><html><head>${PREVIEW_CSP_META}</head><body>${cleaned}</body></html>`;
}

/**
 * Normalizes text for case-insensitive EN + TR search (handles Turkish `İ`, `I`,
 * `ı`, and combining dot `\u0307` consistently across both locales).
 */
export function normalizeSearchText(s: string): string {
  return s
    .replaceAll("İ", "i")
    .replaceAll("I", "i")
    .replaceAll("ı", "i")
    .toLowerCase()
    .replaceAll("\u0307", "");
}

/**
 * Shell-style argument tokenizer supporting single/double quotes and backslash
 * escapes so macOS paths containing spaces are preserved in MCP server args.
 */
export function parseShellStyleArgs(raw: string): string[] {
  const args: string[] = [];
  let current = "";
  let inToken = false;
  let quote: "'" | '"' | null = null;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === "\\" && quote === '"' && i + 1 < raw.length) {
        const next = raw[i + 1];
        if (next === '"' || next === "\\" || next === "$" || next === "`") {
          current += next;
          i++;
          continue;
        }
      }
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      inToken = true;
      continue;
    }
    if (ch === "\\" && i + 1 < raw.length) {
      current += raw[++i];
      inToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (inToken) {
        args.push(current);
        current = "";
        inToken = false;
      }
      continue;
    }
    current += ch;
    inToken = true;
  }

  if (inToken) {
    args.push(current);
  }
  return args;
}

/**
 * Matches a code block's "Apply" or "Live Preview" click in chat back to an
 * existing VibecoderArtifact on that message (latest match wins for duplicate
 * filePaths, aligning with `buildBatchApplyItems`) so edits made in
 * BrainDrawer's Edit mode stay linked to Apply All.
 */
export function resolveArtifactForCodeApply(
  msgArtifacts: VibecoderArtifact[],
  code: string,
  codeLang: string,
  suggestedPath: string | undefined,
  makeId: () => string
): VibecoderArtifact {
  if (suggestedPath) {
    for (let i = msgArtifacts.length - 1; i >= 0; i--) {
      if (
        msgArtifacts[i].filePath === suggestedPath &&
        msgArtifacts[i].content === code
      ) {
        return msgArtifacts[i];
      }
    }
    for (let i = msgArtifacts.length - 1; i >= 0; i--) {
      if (msgArtifacts[i].filePath === suggestedPath) {
        return msgArtifacts[i];
      }
    }
  }
  for (let i = msgArtifacts.length - 1; i >= 0; i--) {
    if (msgArtifacts[i].content === code) {
      return msgArtifacts[i];
    }
  }

  const isHtmlPreviewable =
    codeLang === "html" ||
    /<!doctype\s+html/i.test(code) ||
    (code.includes("<html") && code.includes("</html>"));
  const fallbackPath =
    suggestedPath ?? (isHtmlPreviewable ? "vibecode-preview.html" : `vibecode.${codeLang}`);
  return {
    id: makeId(),
    title: fallbackPath,
    language: codeLang,
    filePath: fallbackPath,
    content: code,
    previewHtml: isHtmlPreviewable ? code : null,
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
 * made in BrainDrawer's Edit tab immediately and falling back to effectiveContent
 * when an HTML artifact has no pre-populated previewHtml.
 */
export function resolvePreviewHtml(
  artifact: VibecoderArtifact | null,
  effectiveContent: string,
  isEdited: boolean
): string | null {
  if (!artifact) return null;
  if (!artifact.previewHtml && artifact.language !== "html") return null;
  return isEdited
    ? effectiveContent
    : (artifact.previewHtml ?? effectiveContent);
}

/**
 * Multi-token case-insensitive (EN + TR safe) command filter used by CommandPalette (Cmd+K).
 */
export function filterPaletteCommands<T extends FilterableCommand>(
  commands: T[],
  query: string
): T[] {
  const q = normalizeSearchText(query.trim());
  if (!q) return commands;
  const tokens = q.split(/\s+/).filter(Boolean);
  return commands.filter((cmd) => {
    const hay = normalizeSearchText(
      `${cmd.group} ${cmd.label} ${cmd.subtitle ?? ""} ${cmd.keywords ?? ""}`
    );
    return tokens.every((tok) => hay.includes(tok));
  });
}
