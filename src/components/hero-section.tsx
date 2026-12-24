import { contact, profile } from "@/data/portfolio";
import { ArrowUpRight, GithubIcon } from "./icons";

export function HeroSection() {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-20 pt-14 md:px-10 md:pb-28 md:pt-24">
      <div className="grid gap-12 md:grid-cols-12 md:gap-10">
        <div className="md:col-span-8">
          <p className="mb-6 max-w-[40ch] font-mono text-sm text-ink-muted">
            {profile.title}
          </p>
          <h1 className="text-[clamp(2.35rem,5vw,4.1rem)] font-medium leading-[1.07] tracking-[-0.025em]">
            {profile.headline}
          </h1>
          <p className="mt-8 max-w-[62ch] text-lg text-ink-muted">{profile.intro}</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <a
              href="#iletisim"
              className="inline-flex min-h-12 items-center gap-2 bg-ink px-6 font-medium text-paper no-underline transition-colors hover:bg-accent"
            >
              İletişime Geç
            </a>
            <a
              href={contact.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center gap-2 border border-ink px-6 font-medium no-underline transition-colors hover:bg-linen"
            >
              <GithubIcon />
              GitHub
              <ArrowUpRight width={16} height={16} />
              <span className="sr-only">(yeni sekmede açılır)</span>
            </a>
          </div>
        </div>

        <aside
          aria-label="Çalışma özeti"
          className="self-start bg-linen p-6 md:col-span-4"
        >
          <dl className="divide-y divide-rule text-[0.9375rem]">
            <Row term="Konum" value={profile.location} />
            <Row term="Odak" value={profile.focus} />
            <Row term="Aktif sprint" value="4 haftalık laboratuvar" />
            <Row term="GitHub" value={`@${contact.githubUser}`} mono />
          </dl>
        </aside>
      </div>
    </section>
  );
}

function Row({ term, value, mono }: { term: string; value: string; mono?: boolean }) {
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <dt className="text-sm text-ink-muted">{term}</dt>
      <dd className={mono ? "font-mono" : "font-medium"}>{value}</dd>
    </div>
  );
}
