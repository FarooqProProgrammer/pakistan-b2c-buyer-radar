"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Inbox,
  MoreHorizontal,
  Radio,
  Send,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { AgentToolCards } from "@/components/AgentToolCards";
import {
  JOB_CARDS,
  QUICK_PROMPTS,
  revealText,
  type ChatMessage,
  type ToolTrace,
} from "@/components/agent-drawer-shared";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Textarea } from "@/components/ui/textarea";

const JOB_ICONS = {
  sparkles: Sparkles,
  radio: Radio,
  inbox: Inbox,
} as const;

export function AgentDrawer() {
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [models, setModels] = useState<string[]>(["gpt-4o-mini"]);
  const [selectedModel, setSelectedModel] = useState("gpt-4o-mini");
  const [gatewayReachable, setGatewayReachable] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const hasConversation = messages.length > 0;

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

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, loading, statusLabel]);

  function clearChat() {
    abortRef.current?.abort();
    abortRef.current = null;
    setMessages([]);
    setInput("");
    setLoading(false);
    setStatusLabel(null);
  }

  function stopAgent() {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setStatusLabel(null);
    setMessages((prev) =>
      prev.map((m) => (m.streaming ? { ...m, streaming: false } : m))
    );
  }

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
    setStatusLabel("Thinking…");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          model: selectedModel,
          history,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.error || "Agent request failed.",
          },
        ]);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let result: {
        reply?: string;
        toolCalls?: ToolTrace[];
        provider?: string;
        mutated?: boolean;
        error?: string;
      } | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          const line = chunk.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          try {
            const payload = JSON.parse(line.slice(6)) as {
              type: string;
              label?: string;
              reply?: string;
              toolCalls?: ToolTrace[];
              provider?: string;
              mutated?: boolean;
              error?: string;
            };
            if (payload.type === "status") {
              setStatusLabel(payload.label || "Working…");
            } else if (payload.type === "error") {
              throw new Error(payload.error || "Agent failed");
            } else if (payload.type === "result") {
              result = payload;
            }
          } catch (err) {
            if (err instanceof SyntaxError) continue;
            throw err;
          }
        }
      }

      if (!result || result.error) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: result?.error || "No response from agent.",
          },
        ]);
        return;
      }

      setStatusLabel(null);
      const fullReply = (result.reply || "Done.").trim();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "",
          toolCalls: result.toolCalls,
          provider: result.provider,
          streaming: true,
        },
      ]);

      const patchLast = (patch: Partial<ChatMessage>) => {
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === "assistant") next[next.length - 1] = { ...last, ...patch };
          return next;
        });
      };

      await revealText(fullReply, (partial) => patchLast({ content: partial }), controller.signal);

      if (controller.signal.aborted) {
        patchLast({ streaming: false });
        return;
      }

      patchLast({ content: fullReply, streaming: false });
      if (result.mutated) router.refresh();
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "Stopped." },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content:
              err instanceof Error ? err.message : "Agent request failed.",
          },
        ]);
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
      setStatusLabel(null);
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
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="space-y-1 border-b px-4 py-3 text-left">
          <div className="flex items-start justify-between gap-2 pr-8">
            <div className="min-w-0">
              <SheetTitle className="flex items-center gap-2 text-base">
                <span className="relative flex size-2">
                  <span
                    className={`absolute inline-flex size-full animate-ping rounded-full opacity-40 ${
                      gatewayReachable ? "bg-emerald-500" : "bg-zinc-400"
                    }`}
                  />
                  <span
                    className={`relative inline-flex size-2 rounded-full ${
                      gatewayReachable ? "bg-emerald-500" : "bg-zinc-400"
                    }`}
                  />
                </span>
                Platform AI Agent
              </SheetTitle>
              <SheetDescription className="text-xs">
                Operator for Buyer Radar &amp; Sellbird
              </SheetDescription>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0"
                    aria-label="Agent settings"
                  />
                }
              >
                <MoreHorizontal className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-xs">Model</DropdownMenuLabel>
                <div className="px-1.5 pb-1.5">
                  <Select
                    value={selectedModel}
                    onValueChange={(v) => setSelectedModel(v ?? selectedModel)}
                  >
                    <SelectTrigger className="h-8 font-mono text-[11px]">
                      <SelectValue placeholder="Select model" />
                    </SelectTrigger>
                    <SelectContent>
                      {models.map((m) => (
                        <SelectItem
                          key={m}
                          value={m}
                          className="font-mono text-xs"
                        >
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled className="text-xs">
                  Status: {gatewayReachable ? "Gateway live" : "Local router"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={clearChat} className="gap-2 text-xs">
                  <Trash2 className="size-3.5" />
                  Clear chat
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </SheetHeader>

        {!hasConversation && (
          <div className="space-y-3 border-b px-4 py-4">
            <p className="text-sm text-muted-foreground">
              Pick a job to start, or type your own command below.
            </p>
            <div className="grid gap-2">
              {JOB_CARDS.map((job) => {
                const Icon = JOB_ICONS[job.icon];
                return (
                  <button
                    key={job.title}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage(job.prompt)}
                    className="flex items-start gap-3 rounded-xl border border-border/80 bg-muted/30 px-3 py-3 text-left transition-colors hover:bg-muted/60 disabled:opacity-50"
                  >
                    <span className="mt-0.5 rounded-lg bg-background p-1.5 ring-1 ring-border/70">
                      <Icon
                        className="size-4 text-primary"
                        strokeWidth={1.75}
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">
                        {job.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {job.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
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
          </div>
        )}

        <div
          ref={listRef}
          className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
        >
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={
                m.role === "user"
                  ? "ml-10 rounded-2xl bg-primary px-3.5 py-2.5 text-sm text-primary-foreground"
                  : "mr-4 space-y-2 rounded-2xl border border-border/80 bg-muted/30 px-3.5 py-2.5 text-sm text-foreground"
              }
            >
              <p className="whitespace-pre-wrap leading-relaxed">
                {m.content}
                {m.streaming ? (
                  <span className="ml-0.5 inline-block h-4 w-1 animate-pulse bg-foreground/70 align-middle" />
                ) : null}
              </p>
              {m.toolCalls && m.toolCalls.length > 0 ? (
                <AgentToolCards
                  toolCalls={m.toolCalls}
                  onNavigate={() => setOpen(false)}
                />
              ) : null}
              {m.provider ? (
                <p className="font-mono text-[10px] text-muted-foreground">
                  via {m.provider}
                </p>
              ) : null}
            </div>
          ))}
          {loading && (
            <div className="mr-4 rounded-2xl border border-border/80 bg-muted/30 px-3.5 py-3 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="size-1.5 animate-pulse rounded-full bg-primary" />
                {statusLabel || "Working…"}
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="border-t px-4 py-3"
        >
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage(input);
                }
              }}
              placeholder="Ask agent to scan, list leads, draft…"
              disabled={loading}
              rows={1}
              className="max-h-32 min-h-10 resize-none text-sm"
            />
            {loading ? (
              <Button
                type="button"
                size="icon"
                variant="secondary"
                onClick={stopAgent}
                aria-label="Stop"
              >
                <Square className="size-3.5 fill-current" />
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                disabled={!input.trim()}
                aria-label="Send"
              >
                <Send className="size-4" />
              </Button>
            )}
          </div>
          <p className="mt-1.5 text-[10px] text-muted-foreground">
            Enter to send · Shift+Enter for newline
          </p>
        </form>
      </SheetContent>
    </Sheet>
  );
}
