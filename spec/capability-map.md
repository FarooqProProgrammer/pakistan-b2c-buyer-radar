# Capability Map: Buyer Radar V2 Modules

| Module id | Responsibility | Depends on |
|---|---|---|
| `lead-dedup-merge` | Cluster duplicate/cross-posted buyer requests across Reddit, FB Public, and X into one lead | — |
| `whatsapp-handoff` | One-click `wa.me` / copy-link handoff with pre-filled brand reply & click tracking | — |
| `competitor-radar` | Track public buyer complaints/stockouts mentioning Pakistani competitors | — |
| `team-assignment` | Assign leads to operators, track response SLA, and filter by assignee | `lead-dedup-merge` |
| `digest-reports` | Scheduled daily/weekly PKT summary (top leads, PKR pipeline, won deals) to Telegram/Webhook | `team-assignment` |

Build order: `lead-dedup-merge`, `whatsapp-handoff`, `competitor-radar` → `team-assignment` → `digest-reports`
