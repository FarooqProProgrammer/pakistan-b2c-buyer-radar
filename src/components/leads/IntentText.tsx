import { highlightIntent } from "@/lib/highlight";

export function IntentText({ text }: { text: string }) {
  return (
    <>
      {highlightIntent(text).map((s, i) =>
        s.mark ? (
          <mark key={i} className="intent-mark">
            {s.text}
          </mark>
        ) : (
          s.text
        )
      )}
    </>
  );
}
