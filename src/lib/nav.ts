export interface NavPage {
  href: string;
  label: string;
}

export interface NavSection {
  label: "Leads" | "Searches" | "Outreach" | "Reports" | "Settings";
  items: NavPage[];
}

export const SECTIONS: NavSection[] = [
  { label: "Leads", items: [{ href: "/", label: "Leads" }] },
  {
    label: "Searches",
    items: [
      { href: "/watchlists", label: "Watchlists" },
      { href: "/scrapers", label: "All scrapers" },
      { href: "/tiktok", label: "TikTok" },
      { href: "/linkedin", label: "LinkedIn" },
      { href: "/signals", label: "Raw signals" },
      { href: "/competitors", label: "Competitors" },
    ],
  },
  {
    label: "Outreach",
    items: [
      { href: "/today", label: "Today" },
      { href: "/outbound", label: "Outbound queue" },
      { href: "/numbers", label: "Numbers" },
    ],
  },
  { label: "Reports", items: [{ href: "/analytics", label: "Analytics" }] },
  {
    label: "Settings",
    items: [
      { href: "/settings", label: "Setup and sources" },
      { href: "/products", label: "My products" },
      { href: "/templates", label: "Reply templates" },
      { href: "/stores", label: "Store profiles" },
    ],
  },
];

export function sectionFor(pathname: string): NavSection | undefined {
  if (pathname.startsWith("/leads")) return SECTIONS[0];
  return SECTIONS.find((s) => s.items.some((i) => i.href === pathname));
}
