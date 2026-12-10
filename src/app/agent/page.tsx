"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MessagesSquare } from "lucide-react";
import { ChatList } from "@/components/agent/ChatList";
import { Conversation } from "@/components/agent/Conversation";
import { MemoryList } from "@/components/agent/MemoryList";
import { QUICK_PROMPTS } from "@/components/agent-drawer-shared";
import { Nav } from "@/components/Nav";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAgentChat } from "@/hooks/use-agent-chat";
import { useAgentModels } from "@/hooks/use-agent-models";
import { cn } from "@/lib/utils";

function AgentWorkspace() {
  const params = useSearchParams();
  const [chats, setChats] = useState<Array<{ id: number; title: string }>>([]);
  const [showList, setShowList] = useState(false);
  const models = useAgentModels(true);

  const loadChats = useCallback(async () => {
    const res = await fetch("/api/agent/chats");
    if (res.ok) setChats((await res.json()).chats);
  }, []);

  const chat = useAgentChat({ model: models.selected, onChatsChanged: loadChats });
  const { open } = chat;

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  // ?chat=3 opens a saved chat; ?lead=5 starts one about that lead.
  useEffect(() => {
    const id = Number(params.get("chat")) || null;
    open(id, id ? null : Number(params.get("lead")) || null);
  }, [params, open]);

  function openChat(id: number | null) {
    setShowList(false);
    open(id);
  }

  async function rename(id: number, title: string) {
    await fetch(`/api/agent/chats/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    await loadChats();
  }

  async function remove(id: number) {
    await fetch(`/api/agent/chats/${id}`, { method: "DELETE" });
    if (id === chat.chatId) open(null);
    await loadChats();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold tracking-tight">Agent</h1>
        <div className="flex items-center gap-2">
          {chat.leadId && (
            <Button size="sm" variant="outline" render={<Link href={`/leads/${chat.leadId}`} />}>
              About lead #{chat.leadId}
            </Button>
          )}
          <Button size="sm" variant="outline" className="lg:hidden" aria-expanded={showList} onClick={() => setShowList((v) => !v)}>
            <MessagesSquare className="size-3.5" />
            Chats
          </Button>
        </div>
      </div>

      <div className="flex h-[calc(100dvh-11rem)] min-h-[26rem] overflow-hidden rounded-lg border bg-card">
        <aside className={cn("w-full shrink-0 flex-col lg:flex lg:w-60 lg:border-r", showList ? "flex" : "hidden")}>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ChatList chats={chats} currentId={chat.chatId} onOpen={openChat} onRename={rename} onDelete={remove} />
          </div>
          <MemoryList refreshKey={chat.actions} />
        </aside>
        <div className={cn("min-w-0 flex-1 flex-col lg:flex", showList ? "hidden" : "flex")}>
          <Conversation
            chat={chat}
            empty={
              <div className="space-y-3 py-6 text-center">
                <p className="text-sm text-muted-foreground">
                  Ask for anything on the platform. Risky actions wait for your approval.
                </p>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <Button key={q} size="xs" variant="outline" onClick={() => chat.send(q)}>
                      {q}
                    </Button>
                  ))}
                </div>
              </div>
            }
            toolbar={
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>
                  {models.reachable === null
                    ? "Checking the AI model…"
                    : models.reachable
                      ? "AI model connected"
                      : "AI model not reachable"}
                </span>
                <Select value={models.selected} onValueChange={(v) => v && models.select(v)}>
                  <SelectTrigger size="sm" className="h-7 w-44 font-mono text-[11px]" aria-label="Model">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {models.models.map((m) => (
                      <SelectItem key={m} value={m} className="font-mono text-xs">
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            }
          />
        </div>
      </div>
    </div>
  );
}

export default function AgentPage() {
  return (
    <Nav>
      <Suspense>
        <AgentWorkspace />
      </Suspense>
    </Nav>
  );
}
