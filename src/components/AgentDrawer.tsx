"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, Inbox, Maximize2, Plus, Radio, Sparkles } from "lucide-react";
import { Conversation } from "@/components/agent/Conversation";
import { JOB_CARDS } from "@/components/agent-drawer-shared";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useAgentChat } from "@/hooks/use-agent-chat";
import { useAgentModels } from "@/hooks/use-agent-models";

const JOB_ICONS = {
  sparkles: Sparkles,
  radio: Radio,
  inbox: Inbox,
} as const;

export function AgentDrawer() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const models = useAgentModels(open);
  const chat = useAgentChat({ model: models.selected, onMutated: router.refresh });
  const { open: openChat, chatId } = chat;

  // Continue the latest saved chat, the same list the Agent page shows.
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    if (!open || resumed) return;
    setResumed(true);
    fetch("/api/agent/chats")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.chats?.length) openChat(data.chats[0].id);
      })
      .catch(() => {});
  }, [open, resumed, openChat]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button size="sm" className="h-8 gap-1.5 text-xs" />}>
        <Bot className="size-3.5" strokeWidth={1.75} />
        Ask Agent
      </SheetTrigger>
      <SheetContent className="flex w-full flex-col gap-0 p-0 data-[side=right]:sm:max-w-lg">
        <SheetHeader className="space-y-2 border-b px-4 py-3 text-left">
          <SheetTitle className="text-base">Platform AI Agent</SheetTitle>
          <SheetDescription className="text-xs">
            Operator for Buyer Radar &amp; Sellbird
          </SheetDescription>
          <div className="flex gap-2">
            <Button size="xs" variant="outline" onClick={() => openChat(null)}>
              <Plus className="size-3" />
              New chat
            </Button>
            <Button
              size="xs"
              variant="outline"
              render={<Link href={chatId ? `/agent?chat=${chatId}` : "/agent"} />}
              onClick={() => setOpen(false)}
            >
              <Maximize2 className="size-3" />
              Open full page
            </Button>
          </div>
        </SheetHeader>

        <Conversation
          chat={chat}
          onNavigate={() => setOpen(false)}
          empty={
            <div className="grid gap-2">
              {JOB_CARDS.map((job) => {
                const Icon = JOB_ICONS[job.icon];
                return (
                  <button
                    key={job.title}
                    type="button"
                    onClick={() => chat.send(job.prompt)}
                    className="flex items-start gap-3 rounded-lg border px-3 py-3 text-left hover:bg-muted/60"
                  >
                    <Icon className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.75} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{job.title}</span>
                      <span className="block text-xs text-muted-foreground">{job.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          }
        />
      </SheetContent>
    </Sheet>
  );
}
