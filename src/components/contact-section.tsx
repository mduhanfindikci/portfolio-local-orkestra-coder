"use client";

import { useState } from "react";
import { contact } from "@/data/portfolio";
import { ArrowUpRight, CheckIcon, CopyIcon } from "./icons";

function CopyEmail() {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(contact.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-11 items-center gap-2 border border-ink px-4 text-sm font-medium hover:bg-linen"
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? "Kopyalandı" : "Kopyala"}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "E-posta adresi panoya kopyalandı" : ""}
      </span>
    </>
  );
}

export function ContactSection() {
  return (
    <section id="iletisim" aria-labelledby="iletisim-baslik" className="border-t border-rule bg-linen">
      <div className="mx-auto max-w-6xl px-5 py-20 md:px-10 md:py-28">
        <h2
          id="iletisim-baslik"
          className="text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.15] tracking-[-0.02em]"
        >
          İletişim
        </h2>
        <p className="mt-4 max-w-[52ch] text-ink-muted">
          Bir süreci otomatikleştirmek ya da bir fikri hızlıca prototiplemek
          istiyorsanız yazın.
        </p>

        <dl className="mt-12 divide-y divide-rule border-y border-rule">
          <div className="grid gap-2 py-6 md:grid-cols-12 md:items-center md:gap-10">
            <dt className="text-ink-muted md:col-span-3">GitHub</dt>
            <dd className="md:col-span-9">
              <a
                href={contact.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 font-mono text-lg"
              >
                github.com/{contact.githubUser}
                <ArrowUpRight width={16} height={16} />
                <span className="sr-only">(yeni sekmede açılır)</span>
              </a>
            </dd>
          </div>
          <div className="grid gap-2 py-6 md:grid-cols-12 md:items-center md:gap-10">
            <dt className="text-ink-muted md:col-span-3">E-posta</dt>
            <dd className="flex flex-wrap items-center gap-4 md:col-span-9">
              <a href={`mailto:${contact.email}`} className="break-all font-mono text-lg">
                {contact.email}
              </a>
              <CopyEmail />
            </dd>
          </div>
          <div className="grid gap-2 py-6 md:grid-cols-12 md:items-center md:gap-10">
            <dt className="text-ink-muted md:col-span-3">LinkedIn</dt>
            <dd className="md:col-span-9">
              {contact.linkedinUrl ? (
                <a
                  href={contact.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-lg"
                >
                  LinkedIn profili
                  <ArrowUpRight width={16} height={16} />
                </a>
              ) : (
                <span className="text-ink-muted">Yakında eklenecek</span>
              )}
            </dd>
          </div>
        </dl>
      </div>
      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-ink-muted md:px-10">
          <p>© 2026 Muhammet Duhan Fındıkcı · İstanbul</p>
          <a href="#" className="text-ink-muted">Yukarı dön</a>
        </div>
      </footer>
    </section>
  );
}
