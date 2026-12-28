"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Inbox, ListFilter, Plus, Send, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AgentDrawer } from "@/components/AgentDrawer";
import { UserMenu } from "@/components/UserMenu";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SECTIONS, sectionFor, type NavSection } from "@/lib/nav";
import { cn } from "@/lib/utils";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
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

const ICONS: Record<NavSection["label"], typeof Inbox> = {
  Leads: Inbox,
  Searches: ListFilter,
  Outreach: Send,
  Reports: BarChart3,
  Settings,
};

export function Nav({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const section = sectionFor(pathname);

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
                <p className="font-display text-[15px] font-semibold tracking-tight text-foreground">
                  Buyer Radar
                </p>
              </div>
            </div>
          </Link>
        </SidebarHeader>

        <SidebarContent className="py-2">
          <SidebarGroup className="px-2.5">
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {SECTIONS.map((s) => {
                  const Icon = ICONS[s.label];
                  const active = section?.label === s.label;
                  return (
                    <SidebarMenuItem key={s.label}>
                      <SidebarMenuButton
                        isActive={active}
                        tooltip={s.label}
                        className="h-10 rounded-lg px-2.5 text-sm text-muted-foreground data-active:bg-accent data-active:font-medium data-active:text-accent-foreground"
                        render={<Link href={s.items[0].href} aria-current={active ? "page" : undefined} />}
                      >
                        <Icon className="size-4" strokeWidth={1.75} />
                        <span>{s.label}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="p-3 group-data-[collapsible=icon]:hidden">
          <p className="px-1 text-xs text-muted-foreground">
            You review and send every reply yourself.
          </p>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="h-dvh overflow-y-auto bg-background">
        <div className="sticky top-0 z-20 shrink-0 border-b border-border/70 bg-background/90 backdrop-blur-md">
          <header className="flex h-14 items-center justify-between gap-3 px-4 md:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <SidebarTrigger className="-ml-1 hidden md:inline-flex" />
              <span className="truncate font-display text-base font-semibold tracking-tight">
                {section?.label ?? "Buyer Radar"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <AgentDrawer />
              <ThemeToggle />
              <UserMenu />
              <Button
                size="sm"
                variant="outline"
                className="hidden h-8 text-xs sm:inline-flex"
                render={<Link href="/watchlists" />}
              >
                <Plus className="mr-1.5 size-3.5" strokeWidth={1.75} />
                New watchlist
              </Button>
            </div>
          </header>
          {section && section.items.length > 1 && (
            <nav aria-label={`${section.label} pages`} className="flex gap-1 overflow-x-auto px-3 md:px-7">
              {section.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={pathname === item.href ? "page" : undefined}
                  className={cn(
                    "shrink-0 border-b-2 px-2 py-2 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                    pathname === item.href
                      ? "border-primary font-medium text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          )}
        </div>
        <div className="mx-auto w-full max-w-[1100px] flex-1 px-4 pt-6 pb-24 md:px-8 md:py-8">
          {children}
        </div>
      </SidebarInset>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {SECTIONS.map((s) => {
          const Icon = ICONS[s.label];
          const active = section?.label === s.label;
          return (
            <Link
              key={s.label}
              href={s.items[0].href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px]",
                active ? "font-medium text-primary" : "text-muted-foreground"
              )}
            >
              <Icon className="size-5" strokeWidth={1.75} />
              {s.label}
            </Link>
          );
        })}
      </nav>
    </SidebarProvider>
  );
}
