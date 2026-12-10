"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, Send, Square } from "lucide-react";
import { StepRow } from "@/components/agent/StepRow";
import { MessageResponse } from "@/components/ai-elements/message";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { useAgentChat } from "@/hooks/use-agent-chat";
import { timeline } from "@/lib/agent-chat";
import { cn } from "@/lib/utils";

/** The chat itself, shared by the Agent page and the drawer. */
export function Conversation({
  chat,
  empty,
  toolbar,
  onNavigate,
}: {
  chat: ReturnType<typeof useAgentChat>;
  empty?: ReactNode;
  toolbar?: ReactNode;
  onNavigate?: () => void;
}) {
  const [input, setInput] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const items = timeline(chat.messages, chat.actions);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.messages, chat.actions, chat.running]);

  function submit() {
    if (chat.running || !input.trim()) return;
    chat.send(input);
    setInput("");
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {items.length === 0 && !chat.running && empty}
        {items.map((item) =>
          item.type === "step" ? (
            <StepRow
              key={item.key}
              action={item.action}
              deciding={chat.deciding === item.action.id}
              onDecide={chat.decide}
              onNavigate={onNavigate}
            />
          ) : item.message.role === "assistant" && !item.message.isError ? (
            <div
              key={item.key}
              className="w-fit max-w-full overflow-x-auto rounded-lg border bg-muted/30 px-3 py-2 text-sm leading-relaxed break-words sm:max-w-[85%]"
            >
              {/* No images: loading one would send its address to a stranger's server. */}
              <MessageResponse disallowedElements={["img"]} controls={false}>
                {item.message.content}
              </MessageResponse>
            </div>
          ) : (
            <p
              key={item.key}
              className={cn(
                "w-fit max-w-[85%] rounded-lg px-3 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap",
                item.message.role === "user"
                  ? "ml-auto bg-primary text-primary-foreground"
                  : "border border-destructive/50 text-destructive"
              )}
            >
              {item.message.content}
            </p>
          )
        )}
        {chat.running && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
            <Loader2 className="size-3.5 animate-spin" />
            Working…
          </p>
        )}
        {chat.error && (
          <p role="alert" className="text-xs text-destructive">
            {chat.error}
          </p>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="space-y-2 border-t p-3"
      >
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Ask the agent to scan, list leads, draft…"
            aria-label="Message"
            rows={1}
            className="max-h-32 min-h-10 resize-none text-sm"
          />
          {chat.running ? (
            <Button type="button" size="icon" variant="secondary" onClick={chat.stop} aria-label="Stop">
              <Square className="size-3.5 fill-current" />
            </Button>
          ) : (
            <Button type="submit" size="icon" disabled={!input.trim()} aria-label="Send">
              <Send className="size-4" />
            </Button>
          )}
        </div>
        {toolbar}
      </form>
    </div>
  );
}
