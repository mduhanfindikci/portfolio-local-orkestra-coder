import { projects } from "@/data/portfolio";
import { ProjectCaseCard } from "./project-case-card";

export function ProjectsSection() {
  return (
    <section id="laboratuvar" aria-labelledby="lab-baslik" className="border-t border-rule bg-linen/50">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-12 md:gap-10 md:px-10 md:py-28">
        <div className="md:col-span-4">
          <div className="md:sticky md:top-28">
            <h2
              id="lab-baslik"
              className="text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.15] tracking-[-0.02em]"
            >
              Seçilmiş Projeler / Laboratuvar
            </h2>
            <p className="mt-4 max-w-[36ch] text-ink-muted">
              Önümüzdeki 4 haftada canlıya alacağım üç proje. Her biri şu an
              hangi aşamada olduğunu ve neyi hedeflediğini açıkça gösteriyor.
            </p>
          </div>
        </div>
        <div className="md:col-span-8">
          {projects.map((p, i) => (
            <ProjectCaseCard key={p.id} project={p} defaultOpen={i === 0} />
          ))}
        </div>
      </div>
    </section>
  );
}
