import { AIMessage, type BaseMessage } from "@langchain/core/messages";
import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { leads, rawSignals, watchlists } from "@/db/schema";
import { buildMessages } from "@/ai/context";
import { approve } from "@/ai/gate";
import { type AgentEvent, type AgentModel, runAgent } from "@/ai/runner";
import { addMessage, createChat, listActions, listMessages, remember } from "@/ai/store";

/** A model that gives the scripted answers in order and records what it was sent. */
function scripted(...replies: Array<AIMessage | Error>) {
  const seen: BaseMessage[][] = [];
  const model: AgentModel = {
    async invoke(messages) {
      seen.push([...messages]);
      const next = replies[Math.min(seen.length, replies.length) - 1];
      if (next instanceof Error) throw next;
      return next;
    },
  };
  return { model, seen };
}

const call = (name: string, args: Record<string, unknown> = {}, id = name) =>
  new AIMessage({ content: "", tool_calls: [{ id, name, args }] });
const say = (text: string) => new AIMessage(text);
const textOf = (messages: BaseMessage[]) => messages.map((m) => String(m.content)).join("\n");

function setup() {
  const { db } = createDb(":memory:");
  const chat = createChat(db);
  const events: AgentEvent[] = [];
  const run = (model: AgentModel | null, message?: string, signal = new AbortController().signal) =>
    runAgent(db, { chatId: chat.id, message, model, signal }, (e) => events.push(e));
  return { db, chat, events, run };
}

describe("runAgent", () => {
  it("runs a tool, saves the reply and names the chat", async () => {
    const { db, chat, events, run } = setup();
    const { model, seen } = scripted(call("get_platform_summary"), say("You have no leads."));

    await run(model, "how are things?");

    expect(listMessages(db, chat.id).map((m) => [m.role, m.content])).toEqual([
      ["user", "how are things?"],
      ["assistant", "You have no leads."],
    ]);
    expect(listActions(db, chat.id).map((a) => [a.tool, a.status])).toEqual([["get_platform_summary", "done"]]);
    expect(events.map((e) => e.type)).toEqual(["step", "text", "done"]);
    expect(textOf(seen[1])).toContain("qualifiedLeads");
    expect(db.query.agentConversations.findFirst().sync()?.title).toBe("how are things?");
  });

  it("stops at an approval card and carries on once it is decided", async () => {
    const { db, chat, run } = setup();
    const first = scripted(call("remember_fact", { content: "Punjab only" }), say("never reached"));
    await run(first.model, "remember we deliver only in Punjab");

    const [pending] = listActions(db, chat.id);
    expect(pending.status).toBe("pending");
    expect(first.seen).toHaveLength(1);

    const waiting = scripted(say("should not be called"));
    await run(waiting.model);
    expect(waiting.seen).toHaveLength(0);

    await approve(db, pending.id);
    const after = scripted(say("Saved."));
    await run(after.model);
    expect(textOf(after.seen[0])).toContain("Punjab only");
    expect(listMessages(db, chat.id).at(-1)?.content).toBe("Saved.");
  });

  it("does not ask again for something already decided in the same request", async () => {
    const { db, chat, run } = setup();
    const same = () => call("remember_fact", { content: "Punjab only" });
    await run(scripted(same()).model, "remember Punjab only");
    await approve(db, listActions(db, chat.id)[0].id);

    // Real models often repeat the call when they carry on.
    const after = scripted(same(), say("Saved."));
    await run(after.model);

    expect(listActions(db, chat.id)).toHaveLength(1);
    expect(listMessages(db, chat.id).at(-1)?.content).toBe("Saved.");
    expect(textOf(after.seen[0])).toContain("do not call them again");
  });

  it("accepts a new message while a card is pending", async () => {
    const { db, chat, run } = setup();
    await run(scripted(call("remember_fact", { content: "x" })).model, "remember x");
    await run(scripted(say("Still here.")).model, "are you there?");
    expect(listActions(db, chat.id)[0].status).toBe("pending");
    expect(listMessages(db, chat.id).at(-1)?.content).toBe("Still here.");
  });

  it("reports a model failure instead of falling back", async () => {
    const { db, chat, events, run } = setup();
    await run(scripted(new Error("401 bad key")).model, "show top leads");

    expect(events).toContainEqual({ type: "error", error: expect.stringContaining("401 bad key") });
    expect(listMessages(db, chat.id).at(-1)).toMatchObject({ role: "assistant", isError: true });
    expect(listActions(db, chat.id)).toEqual([]);
  });

  it("answers in Basic mode when no model is configured", async () => {
    const { db, chat, run } = setup();
    await run(null, "What needs me today?");
    expect(listActions(db, chat.id)[0].tool).toBe("get_platform_summary");
    expect(listMessages(db, chat.id).at(-1)?.content).toMatch(/^Basic mode.*active watchlists/s);
  });

  it("still asks before sending in Basic mode", async () => {
    const { db, chat, run } = setup();
    await run(null, "approve #1");
    expect(listActions(db, chat.id)[0]).toMatchObject({ tool: "approve_outbox_draft", status: "pending" });
  });

  it("keeps going after an unknown tool", async () => {
    const { db, chat, run } = setup();
    await run(scripted(call("launch_rocket"), say("I cannot do that.")).model, "launch");
    expect(listActions(db, chat.id)[0].status).toBe("failed");
    expect(listMessages(db, chat.id).at(-1)?.content).toBe("I cannot do that.");
  });

  it("stops after 15 steps", async () => {
    const { db, chat, run } = setup();
    const { model, seen } = scripted(call("get_platform_summary"));
    await run(model, "loop");
    expect(seen).toHaveLength(15);
    expect(listMessages(db, chat.id).at(-1)?.content).toMatch(/15 steps/);
  });

  it("starts no tool once stopped", async () => {
    const { db, chat, run } = setup();
    const stop = new AbortController();
    const model: AgentModel = {
      async invoke() {
        stop.abort();
        return call("get_platform_summary");
      },
    };
    await run(model, "scan", stop.signal);
    expect(listActions(db, chat.id)).toEqual([]);
  });
});

describe("buildMessages", () => {
  it("includes facts, counts and the attached lead", () => {
    const { db } = createDb(":memory:");
    const wl = db.insert(watchlists).values({ name: "w", keywordsJson: "[]", sourcesJson: "[]" }).returning().get();
    const signal = db
      .insert(rawSignals)
      .values({ source: "reddit", externalId: "1", url: "u", title: "Need a dashcam", body: "b", publishedAt: new Date().toISOString() })
      .returning()
      .get();
    const lead = db
      .insert(leads)
      .values({ watchlistId: wl.id, rawSignalId: signal.id, intentScore: 90, intentReason: "r", suggestedReply: "s" })
      .returning()
      .get();
    remember(db, "Punjab only");
    const chat = createChat(db, "New chat", lead.id);
    addMessage(db, chat.id, "user", "reply to this");

    const text = textOf(buildMessages(db, chat.id, { maxChars: 20_000 }));
    expect(text).toContain("Punjab only");
    expect(text).toContain("Need a dashcam");
    expect(text).toContain("1 buyer leads");
  });

  it("condenses old turns and stays within the limit", () => {
    const { db } = createDb(":memory:");
    const chat = createChat(db);
    for (let i = 0; i < 40; i++) {
      addMessage(db, chat.id, "user", `question ${i} ${"x".repeat(400)}`);
      addMessage(db, chat.id, "assistant", `answer ${i} ${"y".repeat(400)}`);
    }
    const messages = buildMessages(db, chat.id, { maxChars: 6_000 });
    const text = textOf(messages);
    expect(messages.reduce((n, m) => n + String(m.content).length, 0)).toBeLessThanOrEqual(6_000);
    expect(text).toContain("Earlier in this chat");
    expect(text).toContain("answer 39");
    expect(text).not.toContain("question 0 ");
  });
});
