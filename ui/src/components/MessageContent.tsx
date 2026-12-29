import { useState } from "react";
import { UI_TEXT, type Lang } from "../lib/i18n";
import type { VibecoderArtifact } from "../lib/types";

interface MessageContentProps {
  lang: Lang;
  content: string;
  onPreviewArtifact: (artifact: VibecoderArtifact) => void;
  onApplyCode: (code: string, language: string, suggestedPath?: string) => void;
}

type Segment =
  | { kind: "text"; text: string }
  | { kind: "code"; lang: string; filePath?: string; code: string };

function splitMarkdown(input: string): Segment[] {
  const segments: Segment[] = [];
  let rest = input;

  while (rest.length > 0) {
    const start = rest.indexOf("```");
    if (start === -1) {
      segments.push({ kind: "text", text: rest });
      break;
    }
    if (start > 0) {
      segments.push({ kind: "text", text: rest.slice(0, start) });
    }
    const after = rest.slice(start + 3);
    const nl = after.indexOf("\n");
    if (nl === -1) {
      segments.push({ kind: "text", text: rest.slice(start) });
      break;
    }
    const header = after.slice(0, nl).trim();
    const body = after.slice(nl + 1);
    const end = body.indexOf("```");
    const code = end === -1 ? body : body.slice(0, end);
    const parts = header.split(/\s+/);
    const codeLang = (parts[0] || "text").toLowerCase();
    const filePath = parts[1]?.replace(/^[:'"]+|[:'"]+$/g, "");

    segments.push({
      kind: "code",
      lang: codeLang,
      filePath,
      code: code.replace(/\n$/, ""),
    });

    if (end === -1) break;
    rest = body.slice(end + 3);
  }

  return segments;
}

function renderInlineFormatting(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-ink-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[12.5px] text-lane-plan"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function MessageContent({
  lang,
  content,
  onPreviewArtifact,
  onApplyCode,
}: MessageContentProps) {
  const t = UI_TEXT[lang];
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const segments = splitMarkdown(content);

  return (
    <div className="space-y-3 text-[14.5px] leading-[1.7] text-ink-primary">
      {segments.map((seg, idx) => {
        if (seg.kind === "text") {
          const lines = seg.text.split("\n");
          return (
            <div key={idx} className="space-y-1.5">
              {lines.map((line, lIdx) => {
                const trimmed = line.trim();
                if (!trimmed) return <div key={lIdx} className="h-1.5" />;
                if (trimmed.startsWith("### ")) {
                  return (
                    <h4
                      key={lIdx}
                      className="pt-1 text-[15px] font-semibold text-ink-primary"
                    >
                      {renderInlineFormatting(trimmed.slice(4))}
                    </h4>
                  );
                }
                if (trimmed.startsWith("## ")) {
                  return (
                    <h3
                      key={lIdx}
                      className="pt-2 text-[16.5px] font-semibold text-ink-primary"
                    >
                      {renderInlineFormatting(trimmed.slice(3))}
                    </h3>
                  );
                }
                if (trimmed.startsWith("# ")) {
                  return (
                    <h2
                      key={lIdx}
                      className="pt-2 text-[18px] font-bold text-ink-primary"
                    >
                      {renderInlineFormatting(trimmed.slice(2))}
                    </h2>
                  );
                }
                if (trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
                  return (
                    <div key={lIdx} className="flex gap-2.5 pl-1">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-lane-plan/80" />
                      <span className="flex-1 text-ink-primary/95">
                        {renderInlineFormatting(trimmed.slice(2))}
                      </span>
                    </div>
                  );
                }
                return (
                  <p key={lIdx} className="text-ink-primary/95">
                    {renderInlineFormatting(line)}
                  </p>
                );
              })}
            </div>
          );
        }

        const isMcpToolBlock = seg.lang === "mcp_tool";
        const isPreviewable =
          !isMcpToolBlock &&
          (seg.lang === "html" ||
            seg.code.includes("<!DOCTYPE html") ||
            (seg.code.includes("<html") && seg.code.includes("</html>")));

        return (
          <div
            key={idx}
            className="overflow-hidden rounded-xl border border-subtle bg-input"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle bg-surface px-3.5 py-2 text-[11.5px]">
              <div className="flex items-center gap-2 font-mono text-ink-secondary">
                <span className={isMcpToolBlock ? "text-lane-think" : "text-lane-build"}>
                  {isMcpToolBlock ? "mcp_tool (read-only trace)" : seg.lang}
                </span>
                {seg.filePath && (
                  <>
                    <span className="text-subtle">/</span>
                    <span className="text-ink-primary">{seg.filePath}</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {isPreviewable && (
                  <button
                    type="button"
                    onClick={() =>
                      onPreviewArtifact({
                        id: `inline-${idx}`,
                        title: seg.filePath ?? "live-preview.html",
                        language: seg.lang,
                        filePath: seg.filePath ?? "vibecode-preview.html",
                        content: seg.code,
                        previewHtml: seg.code,
                      })
                    }
                    className="rounded-md bg-lane-build/15 px-2.5 py-1 text-[11px] font-semibold text-lane-build hover:bg-lane-build/25"
                  >
                    {t.openPreview}
                  </button>
                )}

                {!isMcpToolBlock && (
                  <button
                    type="button"
                    onClick={() => onApplyCode(seg.code, seg.lang, seg.filePath)}
                    className="rounded-md border border-subtle bg-elevated px-2.5 py-1 text-[11px] font-medium text-lane-plan hover:border-lane-plan"
                  >
                    {t.saveToDisk}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(seg.code).catch(() => {});
                    setCopiedIdx(idx);
                    setTimeout(() => setCopiedIdx(null), 1200);
                  }}
                  className="rounded-md border border-subtle bg-surface px-2 py-1 text-[11px] text-ink-secondary hover:border-strong hover:text-ink-primary"
                >
                  {copiedIdx === idx ? t.copied : t.copy}
                </button>
              </div>
            </div>

            <pre className="max-h-[420px] overflow-auto p-3.5 font-mono text-[12.5px] leading-[1.6] text-ink-primary">
              <code>{seg.code}</code>
            </pre>
          </div>
        );
      })}
    </div>
  );
}
