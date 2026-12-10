"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  Bot,
  ChevronDown,
  Inbox,
  Linkedin,
  ListFilter,
  type LucideIcon,
  MessageSquareText,
  MessagesSquare,
  MoreHorizontal,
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
import { isMorePath, MORE_ITEMS, PRIMARY_ITEMS } from "@/components/nav-items";
import { Button } from "@/components/ui/button";
import { AgentDrawer } from "@/components/AgentDrawer";
import { UserMenu } from "@/components/UserMenu";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";

const ICONS: Record<string, LucideIcon> = {
  "/": Inbox,
  "/agent": MessagesSquare,
  "/today": Sparkles,
  "/outbound": Send,
  "/watchlists": ListFilter,
  "/analytics": BarChart3,
  "/settings": Plug,
  "/numbers": TrendingUp,
  "/scrapers": Bot,
  "/tiktok": Music2,
  "/linkedin": Linkedin,
  "/signals": Radio,
  "/competitors": Swords,
  "/stores": Store,
  "/templates": MessageSquareText,
};

const ALL_ITEMS = [...PRIMARY_ITEMS, ...MORE_ITEMS];

export function Nav({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const current = ALL_ITEMS.find((i) => i.href === pathname);
  const [moreClicked, setMoreClicked] = useState(false);
  const moreOpen = moreClicked || isMorePath(pathname);

  const renderItem = (item: { href: string; label: string }, nested = false) => {
    const Icon = ICONS[item.href];
    const active = pathname === item.href;
    return (
      <SidebarMenuItem key={item.href}>
        <SidebarMenuButton
          isActive={active}
          tooltip={item.label}
          className={`h-9 rounded-lg px-2.5 ${
            nested ? "pl-5 group-data-[collapsible=icon]:pl-2" : ""
          } ${
            active
              ? "bg-primary/[0.08] font-medium text-primary hover:bg-primary/[0.11] hover:text-primary"
              : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
          }`}
          render={<Link href={item.href} />}
        >
          <Icon className="size-4 shrink-0" strokeWidth={1.65} />
          <span className="truncate text-[13px]">{item.label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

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

        <SidebarContent className="py-2 group-data-[collapsible=icon]:overflow-y-auto">
          <SidebarGroup className="px-2.5 py-1.5">
            <SidebarGroupContent>
              <SidebarMenu className="gap-0.5">
                {PRIMARY_ITEMS.map((item) => renderItem(item))}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="More"
                    aria-expanded={moreOpen}
                    onClick={() => setMoreClicked((v) => !v)}
                    className="h-9 rounded-lg px-2.5 text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                  >
                    <MoreHorizontal className="size-4 shrink-0" strokeWidth={1.65} />
                    <span className="truncate text-[13px]">More</span>
                    <ChevronDown
                      className={`ml-auto size-3.5 group-data-[collapsible=icon]:hidden ${moreOpen ? "rotate-180" : ""}`}
                    />
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {moreOpen && MORE_ITEMS.map((item) => renderItem(item, true))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarRail />
      </Sidebar>

      <SidebarInset className="h-dvh overflow-y-auto bg-background">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-background/85 px-4 backdrop-blur-md md:px-8">
          <div className="flex items-center gap-2.5">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="h-4" />
            <span className="text-xs font-medium tracking-tight text-foreground">
              {current?.label ?? "Pakistan B2C Buyer Radar"}
            </span>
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
