import { aboutParagraphs, principles } from "@/data/portfolio";

export function AboutSection() {
  return (
    <section id="hakkimda" aria-labelledby="hakkimda-baslik" className="border-t border-rule">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:grid-cols-12 md:gap-10 md:px-10 md:py-28">
        <div className="md:col-span-7">
          <h2
            id="hakkimda-baslik"
            className="text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.15] tracking-[-0.02em]"
          >
            Hakkımda & YBS Yaklaşımı
          </h2>
          <div className="mt-8 max-w-[62ch] space-y-5">
            {aboutParagraphs.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </div>
        <div className="md:col-span-5">
          <h3 className="text-sm font-medium text-ink-muted">Çalışma ilkelerim</h3>
          <ul className="mt-4">
            {principles.map((p) => (
              <li key={p.title} className="border-t border-rule py-5 last:border-b">
                <p className="font-serif text-xl font-medium">{p.title}</p>
                <p className="mt-1 text-ink-muted">{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
