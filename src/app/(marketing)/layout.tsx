import { Bricolage_Grotesque, Noto_Nastaliq_Urdu } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/marketing/SiteChrome";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const urdu = Noto_Nastaliq_Urdu({
  subsets: ["arabic"],
  weight: ["500"],
  variable: "--font-urdu",
  display: "swap",
});

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${display.variable} ${urdu.variable} force-light min-h-dvh bg-paper text-ink`}>
      <a
        href="#main"
        className="sr-only z-50 rounded bg-ink px-3 py-2 text-paper focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
    </div>
  );
}
