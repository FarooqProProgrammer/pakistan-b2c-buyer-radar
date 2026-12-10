"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { DEMO_POSTS, type DemoPost, type Segment } from "./data";

function PostText({ text, live }: { text: Segment[]; live: boolean }) {
  return (
    <>
      {text.map((seg, i) =>
        typeof seg === "string" ? (
          <span key={i}>{seg}</span>
        ) : (
          <span
            key={i}
            className={`intent-mark ${live ? "intent-mark-live" : ""}`}
          >
            {seg.mark}
          </span>
        )
      )}
    </>
  );
}

function ScoreBar({ score }: { score: number }) {
  const hot = score >= 80;
  return (
    <div className="flex items-center gap-2">
      <div
        className="h-1.5 w-20 overflow-hidden rounded-full bg-rule"
        aria-hidden
      >
        <div
          className={`h-full rounded-full ${hot ? "bg-hot" : "bg-leaf"}`}
          style={{ width: `${score}%` }}
        />
      </div>
      <span
        className={`font-mono text-xs font-semibold tabular-nums ${hot ? "text-hot" : "text-leaf"}`}
      >
        {score}
        <span className="sr-only"> out of 100 intent</span>
      </span>
      {hot && (
        <span className="rounded-full bg-hot/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-hot">
          Hot
        </span>
      )}
    </div>
  );
}

function PostRow({ post, expanded }: { post: DemoPost; expanded: boolean }) {
  return (
    <li
      className={`border-b border-rule px-5 py-4 last:border-b-0 ${expanded ? "post-in bg-white" : "opacity-70"}`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-3 font-mono text-[11px] text-ink/55">
        <span>
          {post.source} · {post.city}
        </span>
        <span>{post.ago}</span>
      </div>
      <p className="text-[15px] leading-relaxed text-ink">
        <span className="font-medium">{post.author}: </span>
        <PostText text={post.text} live={expanded} />
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
        <ScoreBar score={post.score} />
        <span className="font-mono text-[11px] text-ink/55">
          {post.product}
          {post.budget ? ` · ${post.budget}` : ""}
        </span>
      </div>
      {expanded && (
        <div className="mt-3 rounded-lg border border-leaf/20 bg-paper p-3">
          <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-leaf">
            <MessageCircle className="size-3" aria-hidden /> WhatsApp draft
          </div>
          <p className="text-sm leading-relaxed text-ink/85">{post.reply}</p>
        </div>
      )}
    </li>
  );
}

/** The hero's live demo: buyer posts arrive, intent phrases get marked, a reply is drafted. */
export function InterceptFeed() {
  const [head, setHead] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const id = window.setInterval(
      () => setHead((h) => (h + 1) % DEMO_POSTS.length),
      4200
    );
    return () => window.clearInterval(id);
  }, []);

  const ordered = [0, 1, 2].map(
    (k) => DEMO_POSTS[(head - k + DEMO_POSTS.length) % DEMO_POSTS.length]
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-rule bg-paper shadow-[0_30px_60px_-30px_rgb(16_32_27/0.35)]">
      <div className="flex items-center justify-between border-b border-rule bg-white px-5 py-3">
        <div className="flex items-center gap-2 text-sm font-medium text-ink">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-leaf/60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2 rounded-full bg-leaf" />
          </span>
          Watchlist: phones &amp; baby
        </div>
        <span className="shrink-0 font-mono text-[11px] text-ink/50">All cities</span>
      </div>
      <ul aria-live="polite" aria-label="Example buyer posts">
        {ordered.map((post, i) => (
          <PostRow key={`${post.author}-${head}-${i}`} post={post} expanded={i === 0} />
        ))}
      </ul>
    </div>
  );
}
