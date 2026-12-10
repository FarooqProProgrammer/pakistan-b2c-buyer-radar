"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bot,
  Inbox,
  Linkedin,
  ListFilter,
  MessageSquareText,
  Music2,
  Plug,
  Plus,
  Radio,
  Send,
  Sparkles,
  Store,
  Swords,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AgentDrawer } from "@/components/AgentDrawer";
import { UserMenu } from "@/components/UserMenu";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";

const WORKSPACE_ITEMS = [
  { href: "/", label: "Clients", icon: Inbox, section: "Daily Workflow" },
  { href: "/watchlists", label: "Scan & Niches", icon: ListFilter, section: "Daily Workflow" },
  { href: "/today", label: "Today (Sellbird)", icon: Sparkles, section: "Sellbird Outbound" },
  { href: "/outbound", label: "Outbound Queue", icon: Send, section: "Sellbird Outbound" },
  { href: "/numbers", label: "Numbers", icon: TrendingUp, section: "Sellbird Outbound" },
  { href: "/settings", label: "Setup & Sources", icon: Plug, section: "Daily Workflow" },
] as const;

const SCRAPER_ITEMS = [
  { href: "/scrapers", label: "All Scrapers", icon: Bot, section: "Scrapers" },
  { href: "/tiktok", label: "TikTok Scraper", icon: Music2, section: "Scrapers" },
  { href: "/linkedin", label: "LinkedIn Scraper", icon: Linkedin, section: "Scrapers" },
] as const;

const TOOLS_ITEMS = [
  { href: "/signals", label: "Raw Signals", icon: Radio, section: "More Tools" },
  { href: "/analytics", label: "Analytics", icon: BarChart3, section: "More Tools" },
  { href: "/competitors", label: "Competitor Radar", icon: Swords, section: "More Tools" },
  { href: "/stores", label: "Store Blueprints", icon: Store, section: "More Tools" },
  { href: "/templates", label: "Reply Templates", icon: MessageSquareText, section: "More Tools" },
] as const;

const ALL_ITEMS = [...WORKSPACE_ITEMS, ...SCRAPER_ITEMS, ...TOOLS_ITEMS];

export function Nav({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const current = ALL_ITEMS.find((i) => i.href === pathname);

  const renderGroup = (
    label: string,
    items: ReadonlyArray<(typeof ALL_ITEMS)[number]>
  ) => (
    <SidebarGroup className="px-2.5 py-1.5">
      <SidebarGroupLabel className="px-2 text-[10px] font-semibold tracking-[0.09em] uppercase text-muted-foreground/70">
        {label}
      </SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-0.5">
          {items.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={item.label}
                  className={
                    active
                      ? "relative h-9 rounded-lg bg-primary/[0.08] px-2.5 font-medium text-primary transition-all duration-150 before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-[2.5px] before:rounded-full before:bg-primary hover:bg-primary/[0.11] hover:text-primary active:scale-[0.98]"
                      : "group/item h-9 rounded-lg px-2.5 text-muted-foreground transition-all duration-150 hover:bg-muted/70 hover:text-foreground active:scale-[0.98]"
                  }
                  render={<Link href={item.href} />}
                >
                  <Icon
                    className={
                      active
                        ? "size-4 shrink-0 text-primary"
                        : "size-4 shrink-0 text-muted-foreground/80 transition-colors group-hover/item:text-foreground"
                    }
                    strokeWidth={1.65}
                  />
                  <span className="truncate text-[13px] tracking-[-0.01em]">
                    {item.label}
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );

  return (
    <SidebarProvider>
      <Sidebar
        collapsible="icon"
        className="border-r border-border/70 bg-sidebar"
      >
        <SidebarHeader className="px-3.5 py-4">
          <Link
            href="/"
            className="flex items-center justify-between gap-2.5 overflow-hidden rounded-lg outline-none transition-opacity hover:opacity-90"
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
                <svg
                  viewBox="0 0 256 256"
                  className="size-5"
                  aria-hidden="true"
                >
                  <path
                    fill="currentColor"
                    fillRule="evenodd"
                    d="M128 20 C74 20 36 58 36 110 C36 160 96 214 128 236 C160 214 220 160 220 110 C220 92 215 76 206 62 L174 94 C178 99 180 104 180 110 C180 138 156 162 128 162 C100 162 76 138 76 110 C76 82 100 58 128 58 C134 58 140 59 145 62 L177 30 C162 23 146 20 128 20 Z M128 88 A22 22 0 1 0 128 132 A22 22 0 1 0 128 88 Z"
                  />
                  <path
                    fill="currentColor"
                    d="M190 32 L220 32 L220 62 L202 62 L202 50 L190 50 Z"
                  />
                </svg>
              </div>
              <div className="truncate leading-none group-data-[collapsible=icon]:hidden">
                <p className="text-[13px] font-semibold tracking-tight text-foreground">
                  Buyer Radar
                </p>
                <p className="mt-1 font-mono text-[10px] tracking-wider uppercase text-muted-foreground">
                  PK · B2C Intel
                </p>
              </div>
            </div>
          </Link>
        </SidebarHeader>

        <div className="mx-3 h-px bg-border/60" />

        <SidebarContent className="py-2">
          {renderGroup("Daily Workflow", WORKSPACE_ITEMS)}
          {renderGroup("Scrapers", SCRAPER_ITEMS)}
          {renderGroup("More Tools", TOOLS_ITEMS)}
        </SidebarContent>

        <SidebarFooter className="border-t border-border/60 p-3 group-data-[collapsible=icon]:hidden">
          <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background/70 px-2.5 py-2">
            <div className="flex items-center gap-2">
              <span className="relative flex size-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-50" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-600" />
              </span>
              <span className="text-[11px] font-medium text-foreground/85">
                Inngest Worker
              </span>
            </div>
            <span className="font-mono text-[10px] text-muted-foreground">
              :8288
            </span>
          </div>
          <p className="mt-2 px-0.5 text-[10px] text-muted-foreground/75">
            Human-in-the-loop outreach
          </p>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="h-dvh overflow-y-auto bg-background">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-background/85 px-4 backdrop-blur-md md:px-8">
          <div className="flex items-center gap-2.5">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="h-4" />
            <div className="flex items-center gap-1.5 text-xs">
              <span className="hidden text-muted-foreground sm:inline">
                {current?.section ?? "Workspace"}
              </span>
              <span className="hidden text-muted-foreground/50 sm:inline">
                /
              </span>
              <span className="font-medium tracking-tight text-foreground">
                {current?.label ?? "Pakistan B2C Buyer Radar"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AgentDrawer />
            <UserMenu />
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs transition-transform active:scale-[0.98]"
              render={<Link href="/watchlists" />}
            >
              <Plus className="mr-1.5 size-3.5" strokeWidth={1.75} />
              New Watchlist
            </Button>
          </div>
        </header>
        <div className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
