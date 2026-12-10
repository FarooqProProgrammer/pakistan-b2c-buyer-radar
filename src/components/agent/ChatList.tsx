"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function ChatList({
  chats,
  currentId,
  onOpen,
  onRename,
  onDelete,
}: {
  chats: Array<{ id: number; title: string }>;
  currentId: number | null;
  onOpen: (id: number | null) => void;
  onRename: (id: number, title: string) => void;
  onDelete: (id: number) => void;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [title, setTitle] = useState("");

  return (
    <div className="space-y-2 p-2">
      <Button size="sm" variant="outline" className="w-full" onClick={() => onOpen(null)}>
        <Plus className="size-3.5" />
        New chat
      </Button>
      <ul className="space-y-0.5">
        {chats.map((chat) => (
          <li key={chat.id} className={cn("group flex items-center gap-1 rounded-md", chat.id === currentId && "bg-muted")}>
            {editing === chat.id ? (
              <form
                className="flex flex-1 items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (title.trim()) onRename(chat.id, title.trim());
                  setEditing(null);
                }}
              >
                <Input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Chat name" autoFocus className="h-7 text-xs" />
                <Button type="submit" size="icon-xs" variant="ghost" aria-label="Save name">
                  <Check />
                </Button>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpen(chat.id)}
                  aria-current={chat.id === currentId ? "true" : undefined}
                  className="min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                >
                  {chat.title}
                </button>
                {deleting === chat.id ? (
                  <>
                    <Button
                      size="xs"
                      variant="destructive"
                      onClick={() => {
                        setDeleting(null);
                        onDelete(chat.id);
                      }}
                    >
                      Delete
                    </Button>
                    <Button size="icon-xs" variant="ghost" aria-label="Keep chat" onClick={() => setDeleting(null)}>
                      <X />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={`Rename ${chat.title}`}
                      onClick={() => {
                        setEditing(chat.id);
                        setTitle(chat.title);
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button size="icon-xs" variant="ghost" aria-label={`Delete ${chat.title}`} onClick={() => setDeleting(chat.id)}>
                      <Trash2 />
                    </Button>
                  </>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
