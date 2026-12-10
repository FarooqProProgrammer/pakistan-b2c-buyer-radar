import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BarChart3,
  Check,
  HardDrive,
  ShieldCheck,
} from "lucide-react";
import { InterceptFeed } from "@/components/marketing/InterceptFeed";
import { Faq } from "@/components/marketing/Pricing";
import { PLANS, SOURCES } from "@/components/marketing/data";

export const metadata: Metadata = {
  title: "Buyer Radar: find Pakistani buyers asking where to buy",
  description:
    "Buyer Radar reads public posts across Facebook groups, OLX, TikTok, Reddit and more, scores who is ready to buy, and drafts your WhatsApp reply.",
};

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-3 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-leaf">
      {children}
    </p>
  );
}

const STEPS = [
  {
    title: "Tell it what you sell",
    body: "Add a watchlist: products, cities, and the price range you can serve.",
  },
  {
    title: "It reads public posts",
    body: "Every hour it searches 20+ sources for people asking where to buy.",
  },
  {
    title: "Leads are scored 0–100",
    body: "Budget, deadline and “kahan se milega” push a post up. Other sellers are filtered out.",
  },
  {
    title: "You reply on WhatsApp",
    body: "Open the drafted reply with your price and COD terms, check it, and send.",
  },
];

export default function WelcomePage() {
  const growth = PLANS.find((p) => p.id === "growth");
  return (
    <>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div>
          <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-rule bg-white px-3 py-1 text-xs text-ink/70">
            Reads English, Roman Urdu and
            <span lang="ur" dir="rtl" className="font-urdu text-[13px] leading-none text-ink">
              اردو
            </span>
          </p>
          <h1 className="font-display text-[clamp(2.4rem,5.6vw,4.25rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-ink">
            Your next customer just posted{" "}
            <span className="intent-mark whitespace-nowrap">“koi dukaan batao?”</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/70">
            Buyer Radar watches Facebook groups, OLX, TikTok comments, Reddit and
            more for people in Pakistan asking where to buy. It scores who is
            ready, then drafts your WhatsApp reply. You press send.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/sign-up"
              className={`inline-flex min-h-12 items-center gap-2 rounded-lg bg-leaf px-6 text-[15px] font-medium text-white transition-colors hover:bg-forest ${focus}`}
            >
              Find my first buyers
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              href="/pricing"
              className={`inline-flex min-h-12 items-center rounded-lg px-4 text-[15px] text-ink/80 underline decoration-rule decoration-2 underline-offset-4 hover:decoration-leaf ${focus}`}
            >
              See pricing
            </Link>
          </div>
          <p className="mt-4 text-sm text-ink/55">Free plan, no card needed.</p>
        </div>
        <InterceptFeed />
      </section>

      {/* Sources */}
      <section id="sources" className="border-y border-rule bg-white py-8">
        <div className="mx-auto max-w-6xl px-5">
          <p className="mb-4 text-center text-sm text-ink/55">
            Searches public posts on
          </p>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2.5">
            {SOURCES.map((s) => (
              <li key={s} className="font-mono text-[13px] text-ink/70">
                {s}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24">
        <div className="mb-12 max-w-2xl">
          <Eyebrow>What it does</Eyebrow>
          <h2 className="font-display text-[clamp(1.9rem,3.6vw,2.75rem)] font-semibold leading-tight tracking-[-0.02em]">
            Stop scrolling groups. Start with the people who already want to buy.
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-6">
          {/* Roman Urdu */}
          <article className="rounded-2xl border border-rule bg-white p-7 md:col-span-4">
            <h3 className="font-display text-xl font-semibold">Understands how Pakistan actually writes</h3>
            <p className="mt-2 max-w-lg text-ink/65">
              Most buyers don&apos;t write “I would like to purchase”. Buyer Radar
              knows the phrases that mean someone is ready.
            </p>
            <dl className="mt-6 grid gap-2 sm:grid-cols-2">
              {[
                ["kahan se milega?", "Asking where to buy"],
                ["budget 15k hai", "Has a budget"],
                ["urgent chahiye", "Has a deadline"],
                ["کوئی اچھی دکان بتائیں", "Asking for a shop"],
              ].map(([phrase, meaning]) => (
                <div key={phrase} className="flex items-center justify-between gap-3 rounded-lg bg-paper px-4 py-3">
                  <dt className={phrase.match(/[؀-ۿ]/) ? "font-urdu text-[15px]" : "font-mono text-[13px]"} lang={phrase.match(/[؀-ۿ]/) ? "ur" : undefined}>
                    <span className="intent-mark">{phrase}</span>
                  </dt>
                  <dd className="text-right text-xs text-ink/55">{meaning}</dd>
                </div>
              ))}
            </dl>
          </article>

          {/* Scoring */}
          <article className="rounded-2xl border border-rule bg-white p-7 md:col-span-2">
            <h3 className="font-display text-xl font-semibold">Hottest leads first</h3>
            <p className="mt-2 text-ink/65">Each post gets a 0–100 intent score. Sellers and stale posts drop out.</p>
            <ul className="mt-6 space-y-3">
              {[
                ["iPhone 13 · Lahore", 91],
                ["Breast pump · Karachi", 84],
                ["PS5 controller · Pindi", 73],
                ["“Selling my old TV”", 12],
              ].map(([label, score]) => (
                <li key={label as string} className="flex items-center justify-between gap-3 text-sm">
                  <span className={(score as number) < 30 ? "text-ink/35 line-through" : "text-ink/80"}>{label}</span>
                  <span className={`font-mono text-xs font-semibold tabular-nums ${(score as number) >= 80 ? "text-hot" : (score as number) < 30 ? "text-ink/35" : "text-leaf"}`}>
                    {score}
                  </span>
                </li>
              ))}
            </ul>
          </article>

          {/* Pipeline */}
          <article className="rounded-2xl border border-rule bg-white p-7 md:col-span-3">
            <h3 className="font-display text-xl font-semibold">A pipeline, not a pile of screenshots</h3>
            <p className="mt-2 text-ink/65">
              Move each lead from New to Won. Get reminded when a follow-up is due,
              and log what each sale was worth.
            </p>
            <div className="mt-6 flex flex-wrap gap-2 font-mono text-xs">
              {[
                ["New", 14],
                ["Contacted", 9],
                ["Negotiating", 4],
                ["Won", 6],
              ].map(([stage, n], i) => (
                <span key={stage as string} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 ${i === 3 ? "border-leaf/30 bg-signal/50 text-ink" : "border-rule text-ink/70"}`}>
                  {stage}
                  <span className="tabular-nums text-ink/50">{n}</span>
                </span>
              ))}
            </div>
          </article>

          {/* Alerts / analytics / drive: smaller facts */}
          <div className="grid gap-4 md:col-span-3 sm:grid-cols-3 md:grid-cols-1 lg:grid-cols-3">
            {[
              { icon: Bell, title: "Instant alerts", body: "Hot leads on Telegram or your own webhook." },
              { icon: BarChart3, title: "Know what sells", body: "Win rate and revenue by source and template." },
              { icon: HardDrive, title: "Your data, your Drive", body: "Export CSV or back up to Google Drive." },
            ].map(({ icon: Icon, title, body }) => (
              <article key={title} className="rounded-2xl border border-rule bg-white p-5">
                <Icon className="size-5 text-leaf" aria-hidden />
                <h3 className="mt-3 font-display font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-ink/60">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* How it works: a real sequence */}
      <section id="how" className="scroll-mt-20 border-y border-rule bg-white py-24">
        <div className="mx-auto max-w-6xl px-5">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="max-w-xl font-display text-[clamp(1.9rem,3.6vw,2.75rem)] font-semibold leading-tight tracking-[-0.02em]">
            From a stranger&apos;s post to your WhatsApp in four steps
          </h2>
          <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-rule bg-rule md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="bg-paper p-6">
                <span className="font-mono text-sm text-leaf">Step {i + 1}</span>
                <h3 className="mt-3 font-display text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink/65">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-leaf/20 bg-signal/25 p-5">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-leaf" aria-hidden />
            <p className="text-sm leading-relaxed text-ink/80">
              <strong className="font-semibold">You stay in control.</strong>{" "}
              Buyer Radar never messages anyone on its own. Every reply is sent by
              you, from your number, so your WhatsApp account isn&apos;t flagged for spam.
            </p>
          </div>
        </div>
      </section>

      {/* Pricing teaser */}
      <section className="mx-auto max-w-6xl px-5 py-24">
        <div className="grid items-center gap-10 rounded-3xl border border-rule bg-white p-8 md:grid-cols-[1.2fr_1fr] md:p-12">
          <div>
            <Eyebrow>Pricing</Eyebrow>
            <h2 className="font-display text-[clamp(1.75rem,3.2vw,2.5rem)] font-semibold leading-tight tracking-[-0.02em]">
              Start free. Upgrade when the leads pay for it.
            </h2>
            <p className="mt-3 max-w-md text-ink/65">
              One extra sale a month usually covers Growth. Prices are in PKR, and
              yearly plans get two months free.
            </p>
            <Link href="/pricing" className={`mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg border border-ink/15 px-5 text-sm font-medium hover:border-ink/40 ${focus}`}>
              Compare all plans <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          {growth && (
            <div className="rounded-2xl border border-leaf bg-paper p-6">
              <p className="font-display font-semibold">{growth.name}</p>
              <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
                <span className="mr-1 align-top font-mono text-sm text-ink/55">PKR</span>
                {growth.monthly?.toLocaleString("en-PK")}
                <span className="ml-1 font-sans text-sm font-normal text-ink/50">/ month</span>
              </p>
              <ul className="mt-4 space-y-2">
                {growth.limits.slice(0, 4).map((l) => (
                  <li key={l} className="flex gap-2 text-sm text-ink/75">
                    <Check className="mt-0.5 size-4 shrink-0 text-leaf" aria-hidden /> {l}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 pb-24">
        <Eyebrow>Questions</Eyebrow>
        <h2 className="mb-8 font-display text-[clamp(1.75rem,3.2vw,2.5rem)] font-semibold tracking-[-0.02em]">
          Before you sign up
        </h2>
        <Faq />
      </section>

      {/* Closing CTA */}
      <section className="bg-forest text-paper">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-5 py-20 md:flex-row md:items-center">
          <h2 className="max-w-2xl font-display text-[clamp(1.9rem,4vw,3rem)] font-semibold leading-tight tracking-[-0.02em]">
            Someone in Lahore is asking for what you sell. Right now.
          </h2>
          <Link
            href="/sign-up"
            className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-lg bg-signal px-6 text-[15px] font-semibold text-forest transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          >
            Find my first buyers <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>
    </>
  );
}
