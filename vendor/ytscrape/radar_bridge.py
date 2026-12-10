#!/usr/bin/env python3
"""Bridge for Pakistan B2C Buyer Radar.

Searches YouTube (software + ecommerce niches), scrapes recent comments,
and prints JSON signals to stdout for the Node connector.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from typing import Any

from ytscrape import CommentSort, SearchFilter, YouTube

BUYER_INTENT_RE = re.compile(
    r"\b("
    r"buy|buying|need|needed|looking|want|price|link|where|recommend|"
    r"budget|under|hire|hiring|freelancer|agency|quote|cost|"
    r"chahiye|kahan|milega|kitne|kitna|rate|dm\s*me|"
    r"shopify|daraz|ecommerce|store|website|app|saas|developer|"
    r"wordpress|next\.?js|react|laravel"
    r")\b|\?",
    re.I,
)

SELLER_SPAM_RE = re.compile(
    r"\b(subscribe|check\s*out\s*my|follow\s*me|giveaway|crypto\s*signal|"
    r"whatsapp\s*\+|click\s*here\s*to\s*earn)\b",
    re.I,
)


def build_queries(
    keywords: list[str],
    cities: list[str],
    niches: list[str],
) -> list[str]:
    cleaned = [k.strip() for k in keywords if k.strip()]
    city = " ".join(c.strip() for c in cities if c.strip()) or "Pakistan"
    base = " ".join(cleaned[:4]) if cleaned else "Pakistan"

    queries: list[str] = []
    niche_set = {n.strip().lower() for n in niches if n.strip()} or {
        "ecommerce",
        "software",
    }

    if "ecommerce" in niche_set:
        queries.append(f"{base} {city} buy review price")
        queries.append(f"{base} Pakistan daraz OR shopping OR unboxing")
    if "software" in niche_set:
        queries.append(f"{base} {city} developer OR freelance OR agency")
        queries.append(f"{base} Pakistan software OR saas OR website")

    # de-dupe while preserving order
    seen: set[str] = set()
    out: list[str] = []
    for q in queries:
        key = q.lower()
        if key not in seen:
            seen.add(key)
            out.append(q)
    return out


def comment_to_row(comment: Any, video_id: str, video_title: str | None) -> dict[str, Any] | None:
    text = (comment.text or "").strip()
    if not text:
        return None
    if SELLER_SPAM_RE.search(text):
        return None
    if not BUYER_INTENT_RE.search(text):
        return None

    cid = comment.comment_id or ""
    if not cid:
        return None

    return {
        "externalId": f"yt_{cid}",
        "url": f"https://www.youtube.com/watch?v={video_id}&lc={cid}",
        "authorHandle": (comment.author or "youtube-user").strip(),
        "title": text[:120],
        "body": text,
        "publishedAt": comment.published or None,
        "videoId": video_id,
        "videoTitle": video_title,
        "isReply": bool(getattr(comment, "is_reply", False)),
    }


def run(args: argparse.Namespace) -> dict[str, Any]:
    keywords = [k for k in (args.keywords or []) if k.strip()]
    cities = [c for c in (args.cities or []) if c.strip()]
    niches = [n for n in (args.niches or ["ecommerce", "software"]) if n.strip()]
    queries = build_queries(keywords, cities, niches)

    max_videos = max(1, min(8, args.max_videos))
    max_comments = max(5, min(80, args.max_comments))
    max_queries = max(1, min(6, args.max_queries))

    signals: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    videos_touched = 0
    errors: list[str] = []

    with YouTube(language="en", region=args.region, timeout=args.timeout) as yt:
        for query in queries[:max_queries]:
            try:
                for video in yt.search(
                    query,
                    filter=SearchFilter.VIDEOS,
                    max_results=max_videos,
                ):
                    if not video.video_id:
                        continue
                    videos_touched += 1
                    try:
                        for comment in yt.comments(
                            video.video_id,
                            max_results=max_comments,
                            include_replies=False,
                            sort=CommentSort.NEWEST,
                        ):
                            row = comment_to_row(
                                comment, video.video_id, video.title
                            )
                            if not row:
                                continue
                            if row["externalId"] in seen_ids:
                                continue
                            seen_ids.add(row["externalId"])
                            signals.append(row)
                    except Exception as exc:  # noqa: BLE001 - bridge must keep going
                        errors.append(f"comments:{video.video_id}:{exc}")
            except Exception as exc:  # noqa: BLE001
                errors.append(f"search:{query}:{exc}")

    return {
        "ok": True,
        "queries": queries[:max_queries],
        "videosTouched": videos_touched,
        "signals": signals,
        "errors": errors[:5],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="ytscrape radar bridge")
    parser.add_argument("--keywords", nargs="*", default=[])
    parser.add_argument("--cities", nargs="*", default=[])
    parser.add_argument(
        "--niches",
        nargs="*",
        default=["ecommerce", "software"],
        help="ecommerce and/or software",
    )
    parser.add_argument("--max-videos", type=int, default=3)
    parser.add_argument("--max-comments", type=int, default=25)
    parser.add_argument("--max-queries", type=int, default=3)
    parser.add_argument("--region", default="PK")
    parser.add_argument("--timeout", type=float, default=30.0)
    args = parser.parse_args()

    try:
        payload = run(args)
        sys.stdout.write(json.dumps(payload, ensure_ascii=False))
        sys.stdout.write("\n")
        return 0
    except Exception as exc:  # noqa: BLE001
        sys.stdout.write(
            json.dumps({"ok": False, "error": str(exc), "signals": []})
        )
        sys.stdout.write("\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
