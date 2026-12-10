#!/usr/bin/env python3
"""Bridge for Pakistan B2C Buyer Radar.

Searches TikTok by keyword (PK / ecommerce / software niches), scrapes recent
public comments, and prints JSON signals to stdout for the Node connector.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from datetime import datetime, timezone
from typing import Any

BUYER_INTENT_RE = re.compile(
    r"\b("
    r"buy|buying|need|needed|looking|want|price|pp|pm|ib|link|where|recommend|"
    r"budget|under|order|deliver|delivery|cod|cash\s*on\s*delivery|shipping|charges|"
    r"original|authentic|discount|sale|parcel|inbox|whatsapp|contact|"
    r"hire|hiring|freelancer|agency|quote|cost|"
    r"chahiye|kahan|milega|kitne|kitna|kitnay|rate|dm\s*me|bhej|bhejo|mangwana|"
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
        queries.append(f"{base} {city} price")
        queries.append(f"{base} Pakistan buy")
        queries.append(f"{base} Pakistan daraz")
        queries.append(f"{base} Pakistan cash on delivery")
    if "software" in niche_set:
        queries.append(f"{base} {city} developer")
        queries.append(f"{base} Pakistan freelance")
        queries.append(f"{base} Pakistan shopify website")

    seen: set[str] = set()
    out: list[str] = []
    for q in queries:
        key = q.lower()
        if key not in seen:
            seen.add(key)
            out.append(q)
    return out


def iso_from(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    text = str(value).strip()
    return text or None


def comment_to_row(
    comment: Any,
    video_id: str,
    video_url: str,
    video_title: str | None,
) -> dict[str, Any] | None:
    text = (getattr(comment, "text", None) or "").strip()
    if not text:
        return None
    if SELLER_SPAM_RE.search(text):
        return None
    if not BUYER_INTENT_RE.search(text):
        return None

    cid = str(getattr(comment, "id", "") or "").strip()
    if not cid:
        return None

    handle = (
        getattr(comment, "author_username", None)
        or getattr(comment, "author_nickname", None)
        or "tiktok-user"
    )
    handle = str(handle).strip()
    if handle and not handle.startswith("@"):
        handle = f"@{handle}"

    return {
        "externalId": f"tt_{cid}",
        "url": f"{video_url}?comment={cid}" if video_url else f"https://www.tiktok.com/@/video/{video_id}",
        "authorHandle": handle,
        "title": text[:120],
        "body": text,
        "publishedAt": iso_from(getattr(comment, "created_at", None)),
        "videoId": video_id,
        "videoTitle": video_title,
        "isReply": bool(getattr(comment, "parent_id", None)),
    }


async def run_async(args: argparse.Namespace) -> dict[str, Any]:
    from tokscrape import iter_comments, iter_search_videos
    from tokscrape.browser import TikTokBrowser

    keywords = [k for k in (args.keywords or []) if k.strip()]
    cities = [c for c in (args.cities or []) if c.strip()]
    niches = [n for n in (args.niches or ["ecommerce", "software"]) if n.strip()]
    queries = build_queries(keywords, cities, niches)

    max_videos = max(1, min(12, args.max_videos))
    max_comments = max(5, min(80, args.max_comments))
    max_queries = max(1, min(6, args.max_queries))

    signals: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    videos_touched = 0
    errors: list[str] = []

    browser_kwargs: dict[str, Any] = {"headless": not args.headed, "timeout": args.timeout}
    if args.proxy:
        browser_kwargs["proxy"] = args.proxy

    async with TikTokBrowser(**browser_kwargs) as browser:
        for query in queries[:max_queries]:
            try:
                video_count = 0
                async for tiktok in iter_search_videos(
                    browser, query, limit=max_videos
                ):
                    video_id = str(getattr(tiktok, "id", "") or "")
                    if not video_id:
                        continue
                    video_url = str(
                        getattr(tiktok, "url", None)
                        or f"https://www.tiktok.com/@/video/{video_id}"
                    )
                    video_title = (
                        getattr(tiktok, "description", None) or ""
                    ).strip()[:160] or None
                    videos_touched += 1
                    video_count += 1
                    try:
                        comment_n = 0
                        async for comment in iter_comments(
                            browser, video_id, with_replies=False
                        ):
                            row = comment_to_row(
                                comment, video_id, video_url, video_title
                            )
                            if not row:
                                continue
                            if row["externalId"] in seen_ids:
                                continue
                            seen_ids.add(row["externalId"])
                            signals.append(row)
                            comment_n += 1
                            if comment_n >= max_comments:
                                break
                    except Exception as exc:  # noqa: BLE001
                        errors.append(f"comments:{video_id}:{exc}")
                    if video_count >= max_videos:
                        break
            except Exception as exc:  # noqa: BLE001
                errors.append(f"search:{query}:{exc}")

    return {
        "ok": True,
        "queries": queries[:max_queries],
        "videosTouched": videos_touched,
        "signals": signals,
        "errors": errors[:8],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="tokscrape radar bridge")
    parser.add_argument("--keywords", nargs="*", default=[])
    parser.add_argument("--cities", nargs="*", default=[])
    parser.add_argument(
        "--niches",
        nargs="*",
        default=["ecommerce", "software"],
        help="ecommerce and/or software",
    )
    parser.add_argument("--max-videos", type=int, default=5)
    parser.add_argument("--max-comments", type=int, default=20)
    parser.add_argument("--max-queries", type=int, default=3)
    parser.add_argument("--timeout", type=float, default=45.0)
    parser.add_argument("--proxy", default=None)
    parser.add_argument(
        "--headed",
        action="store_true",
        help="Show Chromium window (harder for TikTok to block)",
    )
    args = parser.parse_args()

    try:
        payload = asyncio.run(run_async(args))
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
