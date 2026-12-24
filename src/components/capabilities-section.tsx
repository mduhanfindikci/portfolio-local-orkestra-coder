import { capabilities } from "@/data/portfolio";

export function CapabilitiesSection() {
  return (
    <section
      id="neler-insa-ediyorum"
      aria-labelledby="yetkinlik-baslik"
      className="border-t border-rule"
    >
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 md:grid-cols-12 md:gap-10 md:px-10 md:py-28">
        <div className="md:col-span-4">
          <h2
            id="yetkinlik-baslik"
            className="text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.15] tracking-[-0.02em] md:sticky md:top-28"
          >
            Neler İnşa Ediyorum?
          </h2>
        </div>
        <div className="md:col-span-8">
          {capabilities.map((c) => (
            <article
              key={c.title}
              className="grid gap-4 border-t border-rule py-8 first:border-t-0 first:pt-0 md:grid-cols-5 md:gap-8"
            >
              <h3 className="text-2xl font-medium leading-tight md:col-span-2">{c.title}</h3>
              <div className="md:col-span-3">
                <p className="text-ink-muted">{c.summary}</p>
                <ul className="mt-4 space-y-1 text-[0.9375rem]">
                  {c.items.map((i) => (
                    <li key={i} className="relative pl-5 before:absolute before:left-0 before:text-accent before:content-['–']">
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
