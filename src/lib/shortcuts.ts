export type ShortcutAction =
  | "next" | "prev" | "open" | "whatsapp" | "copy" | "dismiss" | "notBuyer" | "search" | "help";

export const SHORTCUTS: Array<{ key: string; action: ShortcutAction; label: string }> = [
  { key: "j", action: "next", label: "Next lead" },
  { key: "k", action: "prev", label: "Previous lead" },
  { key: "Enter", action: "open", label: "Open lead" },
  { key: "w", action: "whatsapp", label: "WhatsApp" },
  { key: "c", action: "copy", label: "Copy reply" },
  { key: "d", action: "dismiss", label: "Dismiss" },
  { key: "b", action: "notBuyer", label: "Not a buyer" },
  { key: "/", action: "search", label: "Search" },
  { key: "?", action: "help", label: "Show shortcuts" },
];

interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  target?: unknown;
}

export function shortcutFor(e: KeyLike): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  const t = e.target as { tagName?: string; isContentEditable?: boolean } | undefined;
  if (t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? "")) return null;
  // Enter on a focused button or link must keep doing what that control does.
  if (e.key === "Enter" && /^(BUTTON|A)$/.test(t?.tagName ?? "")) return null;
  return SHORTCUTS.find((s) => s.key === e.key)?.action ?? null;
}
