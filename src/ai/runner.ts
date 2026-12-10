/** Drives one agent run and reports each step as it happens. */
import { type AIMessage, type BaseMessage, HumanMessage, ToolMessage } from "@langchain/core/messages";
import type { AppDatabase } from "@/db";
import { runBasic } from "./basic";
import { buildMessages, clip } from "./context";
import { runTool } from "./gate";
import { type Action, addMessage, getChat, listActions, listMessages, renameChat } from "./store";

const MAX_STEPS = 15;
const MAX_CONTEXT_CHARS = 60_000;

export interface AgentModel {
  invoke(messages: BaseMessage[], options?: { signal?: AbortSignal }): Promise<AIMessage>;
}

export type AgentEvent =
  | { type: "step"; action: Action }
  | { type: "text"; content: string }
  | { type: "error"; error: string }
  | { type: "done" };

export async function runAgent(
  db: AppDatabase,
  {
    chatId,
    message,
    model,
    signal,
  }: { chatId: number; message?: string; model: AgentModel | null; signal: AbortSignal },
  emit: (event: AgentEvent) => void
): Promise<void> {
  const chat = getChat(db, chatId);
  if (!chat) {
    emit({ type: "error", error: "This chat no longer exists" });
    emit({ type: "done" });
    return;
  }

  const say = (content: string) => {
    if (addMessage(db, chatId, "assistant", content)) emit({ type: "text", content });
  };

  let messageId: number | null;
  if (message) {
    messageId = addMessage(db, chatId, "user", message)?.id ?? null;
    if (chat.title === "New chat") renameChat(db, chatId, clip(message.replace(/\s+/g, " "), 60));
  } else {
    // Carrying on after approval cards: only once that step has none left.
    messageId = listMessages(db, chatId).filter((m) => m.role === "user").at(-1)?.id ?? null;
    const waiting = listActions(db, chatId).some((a) => a.messageId === messageId && a.status === "pending");
    if (waiting || !model) {
      emit({ type: "done" });
      return;
    }
  }

  const call = async (tool: string, args: Record<string, unknown>) => {
    if (signal.aborted) return null;
    const action = await runTool(db, chatId, messageId, tool, args);
    if (action) emit({ type: "step", action });
    return action;
  };

  if (!model) {
    const reply = await runBasic(message ?? "", call);
    if (reply) say(`Basic mode (no AI model connected). ${reply}`);
    emit({ type: "done" });
    return;
  }

  const history = buildMessages(db, chatId, { maxChars: MAX_CONTEXT_CHARS });
  if (!message) {
    const outcomes = listActions(db, chatId)
      .filter((a) => a.messageId === messageId)
      .map((a) => `- ${a.tool} ${a.status}: ${a.summary}`);
    history.push(
      new HumanMessage(
        `The approval cards are decided. These calls are finished, do not call them again:\n${outcomes.join("\n")}\nContinue the task: do only what is still left, or just report the outcome.`
      )
    );
  }

  for (let step = 0; step < MAX_STEPS && !signal.aborted; step++) {
    let response: AIMessage;
    try {
      response = await model.invoke(history, { signal });
    } catch (err) {
      if (signal.aborted) break;
      const error = `The AI model failed: ${err instanceof Error ? err.message : "unknown error"}`;
      addMessage(db, chatId, "assistant", error, true);
      emit({ type: "error", error });
      emit({ type: "done" });
      return;
    }
    history.push(response);

    const text = (typeof response.content === "string" ? response.content : JSON.stringify(response.content)).trim();
    const calls = response.tool_calls ?? [];
    if (calls.length === 0) {
      if (!signal.aborted) say(text || "Done.");
      emit({ type: "done" });
      return;
    }
    if (signal.aborted) break;
    if (text) say(text);

    let pending = false;
    for (const toolCall of calls) {
      const action = await call(toolCall.name, (toolCall.args ?? {}) as Record<string, unknown>);
      if (!action) {
        emit({ type: "done" });
        return;
      }
      pending ||= action.status === "pending";
      history.push(
        new ToolMessage({
          tool_call_id: toolCall.id ?? toolCall.name,
          content: clip(JSON.stringify(action.result ?? { status: action.status }), 8_000),
        })
      );
    }
    if (pending) {
      say("Waiting for your approval.");
      emit({ type: "done" });
      return;
    }
    if (step === MAX_STEPS - 1) say(`I stopped after ${MAX_STEPS} steps. Ask me to continue if needed.`);
  }
  emit({ type: "done" });
}
