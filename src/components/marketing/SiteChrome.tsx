"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";

const LINKS = [
  { href: "/welcome#features", label: "Features" },
  { href: "/welcome#how", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/welcome#faq", label: "FAQ" },
];

export function Logo() {
  return (
    <Link
      href="/welcome"
      className="flex items-center gap-2 rounded-md font-display text-[17px] font-semibold tracking-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-leaf"
    >
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeOpacity=".25" strokeWidth="1.5" />
        <circle cx="12" cy="12" r="5.5" fill="none" stroke="currentColor" strokeOpacity=".45" strokeWidth="1.5" />
        <path d="M12 12 L20.5 7" stroke="#0E7C5A" strokeWidth="2" strokeLinecap="round" />
        <circle cx="17.5" cy="8.7" r="1.8" fill="#D9822B" />
      </svg>
      Buyer Radar
    </Link>
  );
}

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf";

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const path = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-rule/80 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={path === l.href ? "page" : undefined}
              className={`rounded text-sm text-ink/70 transition-colors hover:text-ink aria-[current=page]:font-medium aria-[current=page]:text-ink ${focus}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Link href="/sign-in" className={`rounded-lg px-3 py-2 text-sm text-ink/80 hover:text-ink ${focus}`}>
            Sign in
          </Link>
          <Link
            href="/sign-up"
            className={`rounded-lg bg-ink px-4 py-2 text-sm font-medium text-paper transition-colors hover:bg-forest ${focus}`}
          >
            Start free
          </Link>
        </div>
        <button
          type="button"
          className={`-mr-2 flex size-11 items-center justify-center rounded-lg text-ink md:hidden ${focus}`}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Main" className="border-t border-rule bg-paper px-5 pb-5 md:hidden">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className={`block border-b border-rule py-3.5 text-base text-ink ${focus}`}
            >
              {l.label}
            </Link>
          ))}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/sign-in" className={`rounded-lg border border-rule py-3 text-center text-sm text-ink ${focus}`}>
              Sign in
            </Link>
            <Link href="/sign-up" className={`rounded-lg bg-ink py-3 text-center text-sm font-medium text-paper ${focus}`}>
              Start free
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  const cols = [
    {
      title: "Product",
      links: [
        { href: "/welcome#features", label: "Features" },
        { href: "/pricing", label: "Pricing" },
        { href: "/welcome#sources", label: "Sources" },
        { href: "/", label: "Open the app" },
      ],
    },
    {
      title: "Help",
      links: [
        { href: "/welcome#faq", label: "FAQ" },
        { href: "/pricing#compare", label: "Compare plans" },
        { href: "mailto:support@example.com", label: "Email support" },
      ],
    },
    {
      title: "Company",
      links: [
        { href: "#", label: "About" },
        { href: "#", label: "Privacy" },
        { href: "#", label: "Terms" },
      ],
    },
  ];
  return (
    <footer className="border-t border-rule bg-paper">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-xs text-sm leading-relaxed text-ink/60">
            Finds people in Pakistan who are asking where to buy, so you can
            reply first.
          </p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <h2 className="mb-3 font-mono text-[11px] uppercase tracking-wider text-ink/45">{c.title}</h2>
            <ul className="space-y-2">
              {c.links.map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className={`rounded text-sm text-ink/75 hover:text-ink ${focus}`}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-rule">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-5 text-xs text-ink/50">
          <span>© {new Date().getFullYear()} Buyer Radar</span>
          <span>Prices in PKR. Taxes may apply.</span>
        </div>
      </div>
    </footer>
  );
}
