# Capability Map: Buyer Radar V2 Modules

| Module id | Responsibility | Depends on |
|---|---|---|
| `lead-dedup-merge` | Cluster duplicate/cross-posted buyer requests across Reddit, FB Public, and X into one lead | — |
| `whatsapp-handoff` | One-click `wa.me` / copy-link handoff with pre-filled brand reply & click tracking | — |
| `competitor-radar` | Track public buyer complaints/stockouts mentioning Pakistani competitors | — |
| `team-assignment` | Assign leads to operators, track response SLA, and filter by assignee | `lead-dedup-merge` |
| `digest-reports` | Scheduled daily/weekly PKT summary (top leads, PKR pipeline, won deals) to Telegram/Webhook | `team-assignment` |

Build order: `lead-dedup-merge`, `whatsapp-handoff`, `competitor-radar` → `team-assignment` → `digest-reports`

# Capability Map: Site Crawling Improvements

| Module id | Responsibility | Depends on |
|---|---|---|
| `crawl-lead-accuracy` | No false merging, no scraper name as contact, safe re-crawls | none |
| `crawl-post-extraction` | One lead per buyer post, with real author and date | `crawl-lead-accuracy` |
| `crawl-saved-sites` | Saved sites checked on a schedule, new posts only | `crawl-post-extraction` |
| `crawl-progress` | Crawls run in the background with visible progress | none |

Build order: `crawl-lead-accuracy` → `crawl-post-extraction` → `crawl-saved-sites` → `crawl-progress`
