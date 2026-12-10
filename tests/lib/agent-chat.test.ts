import { describe, expect, it } from "vitest";
import { type ChatAction, type ChatMessage, parseEvents, shouldResume, stepLinks, timeline } from "@/lib/agent-chat";

const message = (id: number, role: "user" | "assistant") =>
  ({ id, role, content: `m${id}`, isError: false }) as ChatMessage;
const action = (id: number, messageId: number | null, status: ChatAction["status"] = "done", over: Partial<ChatAction> = {}) =>
  ({ id, messageId, status, tool: "list_top_leads", args: {}, summary: "", result: null, ...over }) as ChatAction;

describe("parseEvents", () => {
  it("returns whole events and keeps the unfinished tail", () => {
    const first = parseEvents('data: {"type":"chat","chatId":4}\n\ndata: {"type":"te');
    expect(first.events).toEqual([{ type: "chat", chatId: 4 }]);
    const second = parseEvents(`${first.rest}xt","content":"hi"}\n\n`);
    expect(second.events).toEqual([{ type: "text", content: "hi" }]);
    expect(second.rest).toBe("");
  });
  it("skips a broken event", () => {
    expect(parseEvents('data: {oops\n\ndata: {"type":"done"}\n\n').events).toEqual([{ type: "done" }]);
  });
});

describe("timeline", () => {
  const keys = (m: ChatMessage[], a: ChatAction[]) => timeline(m, a).map((i) => i.key);

  it("puts each step after the message that started it", () => {
    expect(
      keys([message(1, "user"), message(2, "assistant"), message(3, "user")], [action(7, 3), action(6, 1)])
    ).toEqual(["m1", "a6", "m2", "m3", "a7"]);
  });
  it("shows a step whose message is not loaded yet at the end", () => {
    expect(keys([message(-1, "user")], [action(5, 12)])).toEqual(["m-1", "a5"]);
  });
});

describe("shouldResume", () => {
  const messages = [message(1, "user"), message(2, "assistant")];

  it("carries on when the last card of the step is decided", () => {
    expect(shouldResume(messages, [action(1, 1, "done"), action(2, 1, "rejected")], 2)).toBe(true);
  });
  it("waits while another card of the step is pending", () => {
    expect(shouldResume(messages, [action(1, 1, "pending"), action(2, 1, "done")], 2)).toBe(false);
  });
  it("does not restart an older request after the operator moved on", () => {
    expect(shouldResume([...messages, message(3, "user")], [action(1, 1, "done")], 1)).toBe(false);
  });
});

describe("stepLinks", () => {
  it("links listed leads, touched records and search results", () => {
    expect(stepLinks(action(1, 1, "done", { result: [{ id: 4, product: "Phone", intentScore: 90 }] }))).toEqual([
      { href: "/leads/4", label: "#4 Phone (90)" },
    ]);
    expect(stepLinks(action(1, 1, "done", { tool: "set_follow_up", args: { leadId: 9 } }))).toEqual([
      { href: "/leads/9", label: "Lead #9" },
    ]);
    expect(
      stepLinks(action(1, 1, "done", { tool: "browser_search", result: [{ url: "https://a.pk/x", title: "A" }] }))
    ).toEqual([{ href: "https://a.pk/x", label: "A" }]);
  });
  it("never links a non-web address", () => {
    expect(
      stepLinks(action(1, 1, "done", { tool: "browser_search", result: [{ url: "javascript:alert(1)", title: "x" }] }))
    ).toEqual([]);
  });
  it("links nothing for a step that did not finish", () => {
    expect(stepLinks(action(1, 1, "pending", { tool: "update_lead_status", args: { leadId: 9 } }))).toEqual([]);
  });
});
