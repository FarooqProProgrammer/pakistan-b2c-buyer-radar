/** Everything the agent saves: chats, messages, tool actions and remembered facts. */
import { and, asc, desc, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  agentActions,
  agentConversations,
  agentMemories,
  agentMessages,
} from "@/db/schema";

export type ActionStatus = "pending" | "approved" | "rejected" | "done" | "failed";
export type Chat = typeof agentConversations.$inferSelect;
export type Message = typeof agentMessages.$inferSelect;
export type Memory = typeof agentMemories.$inferSelect;

export interface Action {
  id: number;
  conversationId: number;
  messageId: number | null;
  tool: string;
  args: Record<string, unknown>;
  status: ActionStatus;
  summary: string;
  result: unknown;
  createdAt: string;
}

const now = () => new Date().toISOString();

function parse(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function toAction(row: typeof agentActions.$inferSelect): Action {
  return {
    id: row.id,
    conversationId: row.conversationId,
    messageId: row.messageId,
    tool: row.tool,
    args: (parse(row.argsJson) ?? {}) as Record<string, unknown>,
    status: row.status as ActionStatus,
    summary: row.summary,
    result: parse(row.resultJson),
    createdAt: row.createdAt,
  };
}

export function createChat(db: AppDatabase, title = "New chat", leadId?: number): Chat {
  return db
    .insert(agentConversations)
    .values({ title, leadId: leadId ?? null })
    .returning()
    .get();
}

export function getChat(db: AppDatabase, id: number): Chat | null {
  return db.select().from(agentConversations).where(eq(agentConversations.id, id)).get() ?? null;
}

export function listChats(db: AppDatabase): Chat[] {
  return db
    .select()
    .from(agentConversations)
    .orderBy(desc(agentConversations.updatedAt), desc(agentConversations.id))
    .all();
}

export function renameChat(db: AppDatabase, id: number, title: string): void {
  db.update(agentConversations).set({ title }).where(eq(agentConversations.id, id)).run();
}

export function deleteChat(db: AppDatabase, id: number): void {
  db.delete(agentConversations).where(eq(agentConversations.id, id)).run();
}

/** Returns null if the chat was deleted, for example while a run was going. */
export function addMessage(
  db: AppDatabase,
  chatId: number,
  role: "user" | "assistant",
  content: string,
  isError = false
): Message | null {
  if (!getChat(db, chatId)) return null;
  db.update(agentConversations)
    .set({ updatedAt: now() })
    .where(eq(agentConversations.id, chatId))
    .run();
  return db
    .insert(agentMessages)
    .values({ conversationId: chatId, role, content, isError })
    .returning()
    .get();
}

export function listMessages(db: AppDatabase, chatId: number): Message[] {
  return db
    .select()
    .from(agentMessages)
    .where(eq(agentMessages.conversationId, chatId))
    .orderBy(asc(agentMessages.id))
    .all();
}

export function addAction(
  db: AppDatabase,
  chatId: number,
  messageId: number | null,
  tool: string,
  args: Record<string, unknown>,
  status: ActionStatus
): Action | null {
  if (!getChat(db, chatId)) return null;
  const row = db
    .insert(agentActions)
    .values({
      conversationId: chatId,
      messageId,
      tool,
      argsJson: JSON.stringify(args),
      status,
    })
    .returning()
    .get();
  return toAction(row);
}

export function getAction(db: AppDatabase, id: number): Action | null {
  const row = db.select().from(agentActions).where(eq(agentActions.id, id)).get();
  return row ? toAction(row) : null;
}

export function finishAction(
  db: AppDatabase,
  id: number,
  status: "done" | "failed",
  outcome: { summary: string; data?: unknown }
): Action | null {
  db.update(agentActions)
    .set({
      status,
      summary: outcome.summary,
      resultJson: JSON.stringify(outcome.data ?? null),
    })
    .where(eq(agentActions.id, id))
    .run();
  return getAction(db, id);
}

/** Pending to approved in one statement, so two clicks cannot both win. */
export function claimAction(db: AppDatabase, id: number): Action | null {
  const row = db
    .update(agentActions)
    .set({ status: "approved", decidedAt: now() })
    .where(and(eq(agentActions.id, id), eq(agentActions.status, "pending")))
    .returning()
    .get();
  return row ? toAction(row) : null;
}

export function rejectAction(db: AppDatabase, id: number): boolean {
  const row = db
    .update(agentActions)
    .set({ status: "rejected", decidedAt: now(), summary: "Rejected by the operator" })
    .where(and(eq(agentActions.id, id), eq(agentActions.status, "pending")))
    .returning({ id: agentActions.id })
    .get();
  return Boolean(row);
}

export function listActions(db: AppDatabase, chatId: number): Action[] {
  return db
    .select()
    .from(agentActions)
    .where(eq(agentActions.conversationId, chatId))
    .orderBy(asc(agentActions.id))
    .all()
    .map(toAction);
}

export function remember(db: AppDatabase, content: string): Memory {
  return db.insert(agentMemories).values({ content }).returning().get();
}

export function listMemories(db: AppDatabase): Memory[] {
  return db.select().from(agentMemories).orderBy(asc(agentMemories.id)).all();
}

export function forget(db: AppDatabase, id: number): void {
  db.delete(agentMemories).where(eq(agentMemories.id, id)).run();
}
