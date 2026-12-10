#!/usr/bin/env python3
"""Bridge for Pakistan B2C Buyer Radar -> joeyism/linkedin_scraper.

Runs Playwright-based LinkedIn scraping (jobs, company_posts, company, person)
and emits JSON on stdout for the Node module.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import sys
from pathlib import Path
from typing import Any

# Allow running directly without editable pip install when dependencies exist
VENDOR_ROOT = Path(__file__).resolve().parent
if str(VENDOR_ROOT) not in sys.path:
    sys.path.insert(0, str(VENDOR_ROOT))


def _stable_id(prefix: str, value: str) -> str:
    digest = hashlib.sha1(value.encode("utf-8", errors="ignore")).hexdigest()[:16]
    return f"{prefix}_{digest}"


async def _run_async(args: argparse.Namespace) -> dict[str, Any]:
    try:
        from linkedin_scraper import (
            BrowserManager,
            CompanyPostsScraper,
            CompanyScraper,
            JobScraper,
            JobSearchScraper,
            PersonScraper,
            login_with_cookie,
        )
    except Exception as exc:
        return {
            "ok": False,
            "mode": args.mode,
            "items": [],
            "errors": [
                f"linkedin_scraper dependencies missing ({exc}). Run: pnpm run li-scraper:install"
            ],
        }

    items: list[dict[str, Any]] = []
    errors: list[str] = []

    session_file = (args.session_file or os.environ.get("LINKEDIN_SESSION_FILE") or "").strip()
    li_at = (os.environ.get("LINKEDIN_LI_AT") or "").strip()

    try:
        async with BrowserManager(headless=args.headless) as browser:
            if session_file and Path(session_file).exists():
                await browser.load_session(session_file)
            elif li_at:
                await login_with_cookie(browser.page, li_at)

            if args.mode == "jobs":
                search_scraper = JobSearchScraper(browser.page)
                urls = await search_scraper.search(
                    keywords=args.keywords or "software developer",
                    location=args.location or "Pakistan",
                    limit=max(1, min(25, args.limit)),
                )
                job_scraper = JobScraper(browser.page)
                for url in urls[: max(1, min(25, args.limit))]:
                    try:
                        job = await job_scraper.scrape(url)
                        items.append(
                            {
                                "kind": "job",
                                "externalId": _stable_id("li_job", url),
                                "url": url,
                                "title": job.job_title or "LinkedIn Job",
                                "author": job.company or "LinkedIn Company",
                                "location": job.location or args.location or None,
                                "body": (job.job_description or "").strip()[:2000],
                                "publishedAt": getattr(job, "posted_date", None),
                                "meta": {
                                    "company": job.company,
                                    "companyUrl": getattr(job, "company_linkedin_url", None),
                                    "applicantCount": getattr(job, "applicant_count", None),
                                },
                            }
                        )
                    except Exception as job_exc:
                        errors.append(f"Job {url}: {job_exc}")

            elif args.mode == "company_posts":
                if not args.url:
                    return {
                        "ok": False,
                        "mode": args.mode,
                        "items": [],
                        "errors": ["--url is required for company_posts mode"],
                    }
                scraper = CompanyPostsScraper(browser.page)
                posts = await scraper.scrape(args.url, limit=max(1, min(25, args.limit)))
                for post in posts:
                    post_url = getattr(post, "linkedin_url", None) or args.url
                    text = (getattr(post, "text", None) or "").strip()
                    items.append(
                        {
                            "kind": "post",
                            "externalId": _stable_id("li_post", f"{post_url}:{text[:80]}"),
                            "url": post_url,
                            "title": text[:120] if text else "LinkedIn Company Post",
                            "author": args.url.rstrip("/").split("/")[-1],
                            "location": args.location or None,
                            "body": text[:2000],
                            "publishedAt": getattr(post, "posted_date", None),
                            "meta": {
                                "reactions": getattr(post, "reactions_count", None),
                                "comments": getattr(post, "comments_count", None),
                                "reposts": getattr(post, "reposts_count", None),
                            },
                        }
                    )

            elif args.mode == "company":
                if not args.url:
                    return {
                        "ok": False,
                        "mode": args.mode,
                        "items": [],
                        "errors": ["--url is required for company mode"],
                    }
                scraper = CompanyScraper(browser.page)
                company = await scraper.scrape(args.url)
                items.append(
                    {
                        "kind": "company",
                        "externalId": _stable_id("li_company", args.url),
                        "url": args.url,
                        "title": getattr(company, "name", None) or "LinkedIn Company",
                        "author": getattr(company, "name", None) or "LinkedIn Company",
                        "location": getattr(company, "headquarters", None),
                        "body": (getattr(company, "about_us", None) or "").strip()[:2000],
                        "publishedAt": None,
                        "meta": {
                            "industry": getattr(company, "industry", None),
                            "companySize": getattr(company, "company_size", None),
                            "website": getattr(company, "website", None),
                            "specialties": getattr(company, "specialties", None),
                        },
                    }
                )

            elif args.mode == "person":
                if not args.url:
                    return {
                        "ok": False,
                        "mode": args.mode,
                        "items": [],
                        "errors": ["--url is required for person mode"],
                    }
                scraper = PersonScraper(browser.page)
                person = await scraper.scrape(args.url)
                headline = getattr(person, "job_title", None) or getattr(person, "company", None) or ""
                about = getattr(person, "about", None) or ""
                items.append(
                    {
                        "kind": "person",
                        "externalId": _stable_id("li_person", args.url),
                        "url": args.url,
                        "title": getattr(person, "name", None) or "LinkedIn Profile",
                        "author": getattr(person, "name", None) or "LinkedIn Profile",
                        "location": getattr(person, "location", None),
                        "body": (f"{headline}\n{about}").strip()[:2000],
                        "publishedAt": None,
                        "meta": {
                            "company": getattr(person, "company", None),
                            "jobTitle": getattr(person, "job_title", None),
                            "experiencesCount": len(getattr(person, "experiences", []) or []),
                        },
                    }
                )
    except Exception as exc:
        errors.append(str(exc))

    return {
        "ok": len(items) > 0 or len(errors) == 0,
        "mode": args.mode,
        "items": items,
        "errors": errors,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="LinkedIn Scraper bridge")
    parser.add_argument(
        "--mode",
        choices=["jobs", "company_posts", "company", "person"],
        default="jobs",
    )
    parser.add_argument("--keywords", default="software developer")
    parser.add_argument("--location", default="Pakistan")
    parser.add_argument("--url", default="")
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--session-file", default="")
    parser.add_argument("--headless", action=argparse.BooleanOptionalAction, default=True)
    args = parser.parse_args()

    result = asyncio.run(_run_async(args))
    print(json.dumps(result, ensure_ascii=False))
    return 0 if result.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
