"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Send, Sparkles, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface ToolTrace {
  tool: string;
  args: Record<string, unknown>;
  summary: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolTrace[];
  provider?: string;
}

const QUICK_PROMPTS = [
  "What needs me today?",
  "Scan all active watchlists",
  "Show top 5 buyer leads",
  "Draft Sellbird outreach for PakCraft Studio",
] as const;

export function AgentDrawer() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [models, setModels] = useState<string[]>(["gpt-4o-mini"]);
  const [selectedModel, setSelectedModel] = useState("gpt-4o-mini");
  const [gatewayReachable, setGatewayReachable] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch("/api/agent/models")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.models?.length) {
          setModels(data.models);
          setSelectedModel(data.defaultModel ?? data.models[0]);
          setGatewayReachable(Boolean(data.reachable));
        }
      })
      .catch(() => {});
  }, [open]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "I am your built-in LangChain platform agent. I can scan watchlists, list or update leads, create watchlists, draft Sellbird outreach, and approve drafts.",
    },
  ]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const history = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          model: selectedModel,
          history,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.error || "Agent request failed.",
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply,
          toolCalls: data.toolCalls,
          provider: data.provider,
        },
      ]);

      if (data.mutated) {
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            size="sm"
            className="h-8 gap-1.5 text-xs active:scale-[0.98]"
          />
        }
      >
        <Bot className="size-3.5" strokeWidth={1.75} />
        Ask Agent
      </SheetTrigger>
      <SheetContent className="flex w-full flex-col sm:max-w-md">
        <SheetHeader className="border-b pb-3">
          <SheetTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4 text-primary" />
            Platform AI Agent
          </SheetTitle>
          <SheetDescription className="text-xs">
            LangChain operator connected to Buyer Radar &amp; Sellbird tools
          </SheetDescription>
          <div className="flex items-center gap-2 pt-2">
            <Select
              value={selectedModel}
              onValueChange={(v) => setSelectedModel(v ?? selectedModel)}
            >
              <SelectTrigger className="h-7 flex-1 font-mono text-[11px]">
                <SelectValue placeholder="Select model" />
              </SelectTrigger>
              <SelectContent>
                {models.map((m) => (
                  <SelectItem key={m} value={m} className="font-mono text-xs">
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Badge
              variant={gatewayReachable ? "default" : "secondary"}
              className="font-mono text-[10px]"
            >
              {gatewayReachable ? "Gateway Live" : "Local Router"}
            </Badge>
          </div>
        </SheetHeader>

        <div className="flex flex-wrap gap-1.5 border-b py-2.5">
          {QUICK_PROMPTS.map((q) => (
            <Button
              key={q}
              size="xs"
              variant="outline"
              onClick={() => sendMessage(q)}
              disabled={loading}
              className="text-[11px]"
            >
              {q}
            </Button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto py-3 pr-1">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={
                m.role === "user"
                  ? "ml-8 rounded-xl bg-primary px-3.5 py-2.5 text-xs text-primary-foreground"
                  : "mr-4 space-y-2 rounded-xl border border-border/80 bg-muted/40 px-3.5 py-2.5 text-xs text-foreground"
              }
            >
              <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
              {m.toolCalls && m.toolCalls.length > 0 && (
                <div className="flex flex-wrap gap-1 border-t border-border/60 pt-2">
                  {m.toolCalls.map((tc, tIdx) => (
                    <Badge
                      key={tIdx}
                      variant="secondary"
                      className="gap-1 font-mono text-[10px]"
                    >
                      <Wrench className="size-2.5" />
                      {tc.tool}: {tc.summary}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="mr-4 h-12 animate-pulse rounded-xl border border-border/80 bg-muted/40" />
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-center gap-2 border-t pt-3"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask agent to scan, list leads, draft..."
            disabled={loading}
          />
          <Button type="submit" size="icon" disabled={loading || !input.trim()}>
            <Send className="size-4" />
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
