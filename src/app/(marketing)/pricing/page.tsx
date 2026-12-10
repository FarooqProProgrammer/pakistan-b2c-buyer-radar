import type { Metadata } from "next";
import Link from "next/link";
import { ComparisonTable, Faq, PricingPlans } from "@/components/marketing/Pricing";
import { FAQS } from "@/components/marketing/data";

export const metadata: Metadata = {
  title: "Pricing · Buyer Radar",
  description: "Plans in PKR for Pakistani online sellers. Start free, upgrade when you need more leads.",
};

const BILLING_FAQ = [
  FAQS.find((f) => f.q.startsWith("How do I pay"))!,
  {
    q: "What counts as a scored lead?",
    a: "A public post that passed the filters and got an intent score. Posts that are filtered out as sellers, duplicates or old don't count toward your limit.",
  },
  {
    q: "What happens if I hit my lead limit?",
    a: "Scanning pauses until your next billing date, and your existing leads stay available. You can upgrade at any time and scanning resumes straight away.",
  },
  {
    q: "Can I change plans later?",
    a: "Yes. Upgrades apply immediately and are pro-rated. Downgrades apply from the next billing period.",
  },
];

export default function PricingPage() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-5 pb-20 pt-16 md:pt-20">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h1 className="font-display text-[clamp(2.2rem,5vw,3.75rem)] font-semibold leading-[1.05] tracking-[-0.03em]">
            Pay for leads, not for <span className="intent-mark">scrolling</span>
          </h1>
          <p className="mt-5 text-lg text-ink/65">
            Every plan includes Roman Urdu scoring and WhatsApp reply drafts.
            Prices in PKR.
          </p>
        </div>
        <PricingPlans />
      </section>

      <section id="compare" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24">
        <h2 className="mb-6 font-display text-2xl font-semibold tracking-tight">Compare plans</h2>
        <ComparisonTable />
      </section>

      <section className="mx-auto max-w-3xl px-5 pb-24">
        <h2 className="mb-8 font-display text-2xl font-semibold tracking-tight">Billing questions</h2>
        <Faq items={BILLING_FAQ} />
        <p className="mt-8 text-sm text-ink/60">
          Something else?{" "}
          <Link href="mailto:support@example.com" className="text-leaf underline underline-offset-4 hover:text-forest">
            Email support
          </Link>{" "}
          or read the <Link href="/welcome#faq" className="text-leaf underline underline-offset-4 hover:text-forest">full FAQ</Link>.
        </p>
      </section>
    </>
  );
}
