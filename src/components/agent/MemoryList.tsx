"use client";

import { useCallback, useEffect, useState } from "react";
import { Brain, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Facts the agent carries into every chat. `refreshKey` changes after a run. */
export function MemoryList({ refreshKey }: { refreshKey: unknown }) {
  const [memories, setMemories] = useState<Array<{ id: number; content: string }>>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/agent/memories");
    if (res.ok) setMemories((await res.json()).memories);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function forget(id: number) {
    await fetch(`/api/agent/memories?id=${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="border-t p-2">
      <Button size="sm" variant="ghost" className="w-full justify-start" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Brain className="size-3.5" />
        Memory ({memories.length})
      </Button>
      {open && (
        <ul className="max-h-48 space-y-1 overflow-y-auto px-2 pt-1">
          {memories.length === 0 && (
            <li className="text-xs text-muted-foreground">Ask the agent to remember something.</li>
          )}
          {memories.map((m) => (
            <li key={m.id} className="flex items-start gap-1 text-xs">
              <span className="min-w-0 flex-1 break-words">{m.content}</span>
              <Button size="icon-xs" variant="ghost" aria-label={`Forget: ${m.content}`} onClick={() => forget(m.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
