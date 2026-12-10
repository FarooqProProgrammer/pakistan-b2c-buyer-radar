"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { COMPARISON, FAQS, PLANS, type Plan } from "./data";

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf";

const pkr = (n: number) => n.toLocaleString("en-PK");

function PlanPrice({ plan, yearly }: { plan: Plan; yearly: boolean }) {
  if (plan.monthly === null) {
    return <p className="font-display text-4xl font-semibold tracking-tight">Custom</p>;
  }
  if (plan.monthly === 0) {
    return (
      <p className="font-display text-4xl font-semibold tracking-tight">
        Free
        <span className="ml-1.5 font-sans text-sm font-normal text-ink/50">forever</span>
      </p>
    );
  }
  const perMonth = yearly ? Math.round((plan.monthly * 10) / 12) : plan.monthly;
  return (
    <div>
      <p className="font-display text-4xl font-semibold tracking-tight tabular-nums">
        <span className="mr-1 align-top font-mono text-sm font-medium text-ink/55">PKR</span>
        {pkr(perMonth)}
        <span className="ml-1 font-sans text-sm font-normal text-ink/50">/ month</span>
      </p>
      <p className="mt-1 h-4 text-xs text-ink/55">
        {yearly ? `PKR ${pkr(plan.monthly * 10)} billed yearly` : "Billed monthly"}
      </p>
    </div>
  );
}

export function PricingPlans() {
  const [yearly, setYearly] = useState(false);

  return (
    <div>
      <div className="mb-10 flex justify-center">
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-full border border-rule bg-white p-1">
          {[
            { v: false, label: "Monthly" },
            { v: true, label: "Yearly", note: "2 months free" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={yearly === o.v}
              onClick={() => setYearly(o.v)}
              className={`flex min-h-11 items-center gap-2 rounded-full px-5 text-sm transition-colors ${focus} ${
                yearly === o.v ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"
              }`}
            >
              {o.label}
              {o.note && (
                <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${yearly === o.v ? "bg-signal text-ink" : "bg-signal/60 text-ink"}`}>
                  {o.note}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((plan) => (
          <article
            key={plan.id}
            className={`relative flex flex-col rounded-2xl border p-6 ${
              plan.featured ? "border-leaf bg-white shadow-[0_24px_48px_-28px_rgb(14_124_90/0.55)]" : "border-rule bg-white/60"
            }`}
          >
            {plan.featured && (
              <span className="absolute -top-3 left-6 rounded-full bg-leaf px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
                Most shops pick this
              </span>
            )}
            <h3 className="font-display text-lg font-semibold">{plan.name}</h3>
            <p className="mb-5 mt-1 min-h-10 text-sm text-ink/60">{plan.blurb}</p>
            <PlanPrice plan={plan} yearly={yearly} />
            <Link
              href={plan.href}
              className={`mt-6 rounded-lg py-3 text-center text-sm font-medium transition-colors ${focus} ${
                plan.featured ? "bg-leaf text-white hover:bg-forest" : "border border-ink/15 text-ink hover:border-ink/40"
              }`}
            >
              {plan.cta}
            </Link>
            <ul className="mt-6 space-y-2.5 border-t border-rule pt-5">
              {plan.limits.map((l) => (
                <li key={l} className="flex gap-2.5 text-sm text-ink/80">
                  <Check className="mt-0.5 size-4 shrink-0 text-leaf" aria-hidden />
                  {l}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </div>
  );
}

function Cell({ v }: { v: string | boolean }) {
  if (v === true) return <><Check className="mx-auto size-4 text-leaf" aria-hidden /><span className="sr-only">Included</span></>;
  if (v === false) return <><Minus className="mx-auto size-4 text-ink/25" aria-hidden /><span className="sr-only">Not included</span></>;
  return <span className="font-mono text-[13px] text-ink/80">{v}</span>;
}

export function ComparisonTable() {
  return (
    <div className="overflow-x-auto rounded-2xl border border-rule bg-white">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <caption className="sr-only">Plan comparison</caption>
        <thead>
          <tr className="border-b border-rule">
            <th scope="col" className="w-[34%] px-5 py-4 text-left font-normal text-ink/50">Feature</th>
            {PLANS.map((p) => (
              <th key={p.id} scope="col" className={`px-3 py-4 text-center font-display font-semibold ${p.featured ? "text-leaf" : ""}`}>
                {p.name}
              </th>
            ))}
          </tr>
        </thead>
        {COMPARISON.map((g) => (
          <tbody key={g.group}>
            <tr>
              <th colSpan={5} scope="colgroup" className="bg-paper px-5 py-2.5 text-left font-mono text-[11px] font-medium uppercase tracking-wider text-ink/55">
                {g.group}
              </th>
            </tr>
            {g.rows.map((r) => (
              <tr key={r.label} className="border-t border-rule/70">
                <th scope="row" className="px-5 py-3 text-left font-normal text-ink/85">{r.label}</th>
                {PLANS.map((p) => (
                  <td key={p.id} className={`px-3 py-3 text-center ${p.featured ? "bg-leaf/[0.04]" : ""}`}>
                    <Cell v={r.values[p.id]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

export function Faq({ items = FAQS }: { items?: { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-rule border-y border-rule">
      {items.map((f) => (
        <details key={f.q} className="group">
          <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-left font-medium text-ink [&::-webkit-details-marker]:hidden ${focus}`}>
            {f.q}
            <span aria-hidden className="font-mono text-lg text-leaf transition-transform group-open:rotate-45">+</span>
          </summary>
          <p className="max-w-2xl pb-5 leading-relaxed text-ink/70">{f.a}</p>
        </details>
      ))}
    </div>
  );
}
