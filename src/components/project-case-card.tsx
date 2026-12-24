"use client";

import { useState } from "react";
import type { ProjectCase, ProjectStatus } from "@/data/portfolio";
import { ArrowUpRight, ChevronDown } from "./icons";

const statusStyle: Record<ProjectStatus, string> = {
  tasarim: "text-status-active border-status-active",
  prototip: "text-status-proto border-status-proto",
  laboratuvar: "text-status-lab border-status-lab",
};

export function ProjectCaseCard({
  project,
  defaultOpen = false,
}: {
  project: ProjectCase;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = `vaka-${project.id}`;

  return (
    <article className="border-t border-rule py-10 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span
          className={`border px-2.5 py-0.5 font-medium ${statusStyle[project.status]}`}
        >
          {project.statusLabel}
        </span>
        <span className="font-mono text-ink-muted">{project.sprint}</span>
      </div>

      <h3 className="mt-4 text-[clamp(1.5rem,2.6vw,2rem)] font-medium leading-tight">
        {project.title}
      </h3>
      <p className="mt-3 max-w-[62ch] text-ink-muted">{project.summary}</p>

      <ol
        aria-label="Otomasyon akışı"
        className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 bg-linen px-4 py-3 font-mono text-sm"
      >
        {project.flow.map((step, i) => (
          <li key={step} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden="true" className="text-accent">→</span>}
            {step}
          </li>
        ))}
      </ol>

      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="mt-6 inline-flex min-h-11 items-center gap-2 font-medium underline decoration-rule underline-offset-4 hover:decoration-accent"
      >
        {open ? "Vaka Detayını Gizle" : "Vaka Detayını İncele"}
        <ChevronDown
          className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`}
        />
      </button>

      <div id={panelId} className="case-panel" data-open={open}>
        <div>
          <dl className="grid gap-6 pt-6 md:grid-cols-2">
            <Detail term="Çözülen Problem" text={project.problem} />
            <Detail term="Sistem Mimarisi" text={project.architecture} />
            <Detail term="Hedeflenen Çıktı" text={project.outcome} />
            <div>
              <dt className="text-sm font-medium text-ink-muted">Araç Yığını</dt>
              <dd className="mt-2 flex flex-wrap gap-2 font-mono text-sm">
                {project.tools.map((t) => (
                  <span key={t} className="border border-rule px-2 py-0.5">
                    {t}
                  </span>
                ))}
              </dd>
              <dd className="mt-4 text-sm text-ink-muted">
                {project.repoUrl || project.demoUrl ? (
                  <span className="flex gap-4">
                    {project.repoUrl && (
                      <a href={project.repoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-ink">
                        Repo <ArrowUpRight width={14} height={14} />
                      </a>
                    )}
                    {project.demoUrl && (
                      <a href={project.demoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-ink">
                        Demo <ArrowUpRight width={14} height={14} />
                      </a>
                    )}
                  </span>
                ) : (
                  "Demo ve repo bağlantısı canlıya alındığında eklenecek."
                )}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </article>
  );
}

function Detail({ term, text }: { term: string; text: string }) {
  return (
    <div>
      <dt className="text-sm font-medium text-ink-muted">{term}</dt>
      <dd className="mt-2 max-w-[62ch]">{text}</dd>
    </div>
  );
}
