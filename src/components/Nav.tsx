"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Inbox, ListFilter, Plug, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

const NAV_ITEMS = [
  { href: "/", label: "Lead Feed", icon: Inbox },
  { href: "/watchlists", label: "Watchlists", icon: ListFilter },
  { href: "/settings", label: "Sources & Alerts", icon: Plug },
] as const;

export function Nav({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar (Mobbin-inspired clean SaaS shell) */}
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Radar className="size-4" strokeWidth={1.5} />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-medium tracking-tight">
                Buyer Radar
              </p>
              <p className="text-xs text-muted-foreground">Pakistan B2C</p>
            </div>
          </div>
          <Badge variant="secondary" className="text-[11px]">
            PK
          </Badge>
        </div>

        <Separator />

        <nav className="flex flex-1 flex-col gap-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Button
                key={item.href}
                variant={active ? "secondary" : "ghost"}
                className="w-full justify-start gap-2.5 font-medium"
                render={<Link href={item.href} />}
              >
                <Icon className="size-4" strokeWidth={1.5} />
                {item.label}
              </Button>
            );
          })}
        </nav>

        <Separator />
        <div className="p-4 text-xs text-muted-foreground">
          Human-in-the-loop outreach, public posts only
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col">
        {/* Mobile Top Navigation */}
        <header className="flex items-center justify-between border-b bg-card px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <Radar className="size-4 text-primary" />
            <span className="text-sm font-semibold">Buyer Radar PK</span>
          </div>
          <div className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Button
                  key={item.href}
                  size="sm"
                  variant={active ? "secondary" : "ghost"}
                  render={<Link href={item.href} />}
                >
                  {item.label}
                </Button>
              );
            })}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
