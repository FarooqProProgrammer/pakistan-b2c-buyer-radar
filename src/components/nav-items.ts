/** Sidebar entries. Icons are matched by `href` in Nav.tsx. */

export const PRIMARY_ITEMS = [
  { href: "/", label: "Leads" },
  { href: "/agent", label: "Agent" },
  { href: "/today", label: "Today" },
  { href: "/outbound", label: "Outbound" },
  { href: "/watchlists", label: "Watchlists" },
  { href: "/analytics", label: "Analytics" },
  { href: "/settings", label: "Settings" },
] as const;

export const MORE_ITEMS = [
  { href: "/numbers", label: "Numbers" },
  { href: "/scrapers", label: "All Scrapers" },
  { href: "/tiktok", label: "TikTok Scraper" },
  { href: "/linkedin", label: "LinkedIn Scraper" },
  { href: "/signals", label: "Raw Signals" },
  { href: "/competitors", label: "Competitor Radar" },
  { href: "/stores", label: "Store Blueprints" },
  { href: "/templates", label: "Reply Templates" },
] as const;

export function isMorePath(pathname: string): boolean {
  return MORE_ITEMS.some((item) => item.href === pathname);
}
