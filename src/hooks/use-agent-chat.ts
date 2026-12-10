"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type ChatAction,
  type ChatMessage,
  parseEvents,
  shouldResume,
} from "@/lib/agent-chat";

/** One saved chat on screen. The server's copy is reloaded after every run. */
export function useAgentChat({
  model,
  onChatsChanged,
  onMutated,
}: {
  model?: string;
  onChatsChanged?: () => void;
  onMutated?: () => void;
} = {}) {
  const [chatId, setChatId] = useState<number | null>(null);
  const [leadId, setLeadId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [actions, setActions] = useState<ChatAction[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<number | null>(null);

  // The chat on screen; answers for any other chat are ignored.
  const current = useRef<number | null>(null);
  const run = useRef<AbortController | null>(null);
  const tempId = useRef(0);
  // Cards being answered; a double click must not send a second answer.
  const answering = useRef(new Set<number>());

  const reload = useCallback(async (id: number) => {
    const res = await fetch(`/api/agent/chats/${id}`);
    if (current.current !== id) return null;
    if (!res.ok) {
      setError("This chat could not be loaded");
      return null;
    }
    const data = (await res.json()) as {
      chat: { leadId: number | null };
      messages: ChatMessage[];
      actions: ChatAction[];
    };
    if (current.current !== id) return null;
    setLeadId(data.chat.leadId);
    setMessages(data.messages);
    setActions(data.actions);
    return data;
  }, []);

  const stop = useCallback(() => {
    run.current?.abort();
    run.current = null;
    setRunning(false);
  }, []);

  const open = useCallback(
    (id: number | null, lead: number | null = null) => {
      stop();
      current.current = id;
      setChatId(id);
      setLeadId(lead);
      setMessages([]);
      setActions([]);
      setError(null);
      if (id !== null) void reload(id);
    },
    [reload, stop]
  );

  useEffect(() => () => run.current?.abort(), []);

  const stream = useCallback(
    async (message: string | null) => {
      const controller = new AbortController();
      run.current = controller;
      setRunning(true);
      setError(null);
      let id = current.current;
      let failed: string | null = null;

      if (message) {
        setMessages((prev) => [
          ...prev,
          { id: --tempId.current, role: "user", content: message, isError: false },
        ]);
      }

      try {
        const res = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chatId: id, message: message ?? undefined, model, leadId }),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "The agent request failed");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const parsed = parseEvents(buffer + decoder.decode(value, { stream: true }));
          buffer = parsed.rest;
          for (const event of parsed.events) {
            if (event.type === "chat") {
              id = event.chatId;
              current.current = id;
              setChatId(id);
              onChatsChanged?.();
            } else if (event.type === "step") {
              setActions((prev) => [...prev.filter((a) => a.id !== event.action.id), event.action]);
            } else if (event.type === "text") {
              setMessages((prev) => [
                ...prev,
                { id: --tempId.current, role: "assistant", content: event.content, isError: false },
              ]);
            } else if (event.type === "error") {
              failed = event.error;
            } else if (event.type === "result" && event.mutated) {
              onMutated?.();
            }
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          failed = err instanceof Error ? err.message : "The agent request failed";
        }
      }

      // A newer run, or another chat, has taken over.
      if (run.current !== controller) return;
      run.current = null;
      setRunning(false);
      if (id !== null) await reload(id);
      // The model's own failures are saved in the chat; show only what is not.
      if (failed && !failed.startsWith("The AI model failed")) setError(failed);
      onChatsChanged?.();
    },
    [leadId, model, onChatsChanged, onMutated, reload]
  );

  const send = useCallback(
    (text: string) => {
      const message = text.trim();
      if (message && !run.current) void stream(message);
    },
    [stream]
  );

  const decide = useCallback(
    async (actionId: number, decision: "approve" | "reject") => {
      const id = current.current;
      if (id === null || answering.current.has(actionId)) return;
      answering.current.add(actionId);
      setDeciding(actionId);
      setError(null);
      try {
        const res = await fetch(`/api/agent/actions/${actionId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        });
        const body = res.ok ? null : await res.json().catch(() => ({}));
        const data = await reload(id);
        if (body) setError(body.error ?? "That did not work");
        if (res.ok && decision === "approve") onMutated?.();
        if (res.ok && data && !run.current && shouldResume(data.messages, data.actions, actionId)) {
          void stream(null);
        }
      } finally {
        answering.current.delete(actionId);
        setDeciding(null);
      }
    },
    [onMutated, reload, stream]
  );

  return { chatId, leadId, messages, actions, running, error, deciding, open, send, decide, stop };
}
