"use client";

import { useState } from "react";
import { navLinks, profile } from "@/data/portfolio";
import { CloseIcon, MenuIcon } from "./icons";

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper">
      <a
        href="#icerik"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:bg-ink focus:px-3 focus:py-2 focus:text-paper"
      >
        İçeriğe atla
      </a>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 md:px-10">
        <a href="#" className="font-serif text-lg font-medium tracking-tight no-underline">
          {profile.name}
        </a>
        <nav aria-label="Ana gezinme" className="hidden md:block">
          <ul className="flex gap-8 text-[0.9375rem]">
            {navLinks.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className="text-ink-muted no-underline transition-colors hover:text-ink hover:underline"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <button
          type="button"
          className="-mr-2 p-2 md:hidden"
          aria-expanded={open}
          aria-controls="mobil-menu"
          aria-label={open ? "Menüyü kapat" : "Menüyü aç"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <CloseIcon width={24} height={24} /> : <MenuIcon width={24} height={24} />}
        </button>
      </div>
      {open && (
        <nav
          id="mobil-menu"
          aria-label="Mobil gezinme"
          className="border-t border-rule bg-paper md:hidden"
        >
          <ul className="mx-auto max-w-6xl px-5 py-2">
            {navLinks.map((l) => (
              <li key={l.href} className="border-b border-rule last:border-0">
                <a
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="block py-4 no-underline"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
