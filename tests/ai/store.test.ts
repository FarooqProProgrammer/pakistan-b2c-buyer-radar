import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import {
  addAction,
  addMessage,
  claimAction,
  createChat,
  deleteChat,
  finishAction,
  forget,
  listActions,
  listChats,
  listMemories,
  listMessages,
  rejectAction,
  remember,
  renameChat,
} from "@/ai/store";

const memory = () => createDb(":memory:").db;

describe("agent store", () => {
  it("reloads chats, messages and actions from the file", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "agent-")), "a.db");
    const first = createDb(file);
    const chat = createChat(first.db, "Lahore buyers");
    const message = addMessage(first.db, chat.id, "user", "list leads")!;
    const action = addAction(first.db, chat.id, message.id, "list_top_leads", { limit: 3 }, "approved")!;
    finishAction(first.db, action.id, "done", { summary: "3 leads", data: [1] });
    first.sqlite.close();

    const { db, sqlite } = createDb(file);
    expect(listChats(db).map((c) => c.title)).toEqual(["Lahore buyers"]);
    expect(listMessages(db, chat.id).map((m) => m.content)).toEqual(["list leads"]);
    expect(listActions(db, chat.id)[0]).toMatchObject({
      tool: "list_top_leads",
      args: { limit: 3 },
      status: "done",
      summary: "3 leads",
      result: [1],
    });
    sqlite.close();
  });

  it("lets a pending action be claimed only once", () => {
    const db = memory();
    const chat = createChat(db);
    const action = addAction(db, chat.id, null, "remember_fact", {}, "pending")!;
    expect(claimAction(db, action.id)?.status).toBe("approved");
    expect(claimAction(db, action.id)).toBeNull();
    expect(rejectAction(db, action.id)).toBe(false);
  });

  it("never claims a rejected action", () => {
    const db = memory();
    const chat = createChat(db);
    const action = addAction(db, chat.id, null, "remember_fact", {}, "pending")!;
    expect(rejectAction(db, action.id)).toBe(true);
    expect(claimAction(db, action.id)).toBeNull();
  });

  it("deletes a chat with everything in it, and ignores later writes", () => {
    const db = memory();
    const chat = createChat(db);
    const message = addMessage(db, chat.id, "user", "hi")!;
    addAction(db, chat.id, message.id, "list_top_leads", {}, "approved");
    deleteChat(db, chat.id);
    expect(listMessages(db, chat.id)).toEqual([]);
    expect(listActions(db, chat.id)).toEqual([]);
    expect(addMessage(db, chat.id, "assistant", "late")).toBeNull();
    expect(addAction(db, chat.id, null, "list_top_leads", {}, "approved")).toBeNull();
  });

  it("renames a chat and stores facts", () => {
    const db = memory();
    const chat = createChat(db);
    renameChat(db, chat.id, "Scan");
    expect(listChats(db)[0].title).toBe("Scan");
    const fact = remember(db, "We deliver only in Punjab");
    expect(listMemories(db).map((m) => m.content)).toEqual(["We deliver only in Punjab"]);
    forget(db, fact.id);
    expect(listMemories(db)).toEqual([]);
  });
});
