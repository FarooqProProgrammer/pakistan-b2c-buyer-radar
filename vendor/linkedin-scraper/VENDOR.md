# Vendored: LinkedIn Scraper (joeyism)

Source: https://github.com/joeyism/linkedin_scraper  
License: GPL-3.0 / Apache-2.0 (see `LICENSE` and `README.md`)

Integrated into Pakistan B2C Buyer Radar as a standalone module (`src/modules/linkedin-scraper`) with a dedicated UI page (`/linkedin`) and `linkedin_scrape` source connector.

## Setup

From the project root:

```bash
pnpm run li-scraper:install
```

Requires Python 3.10+ and Playwright Chromium.

## Optional Authentication (for Company Posts, Company & Person modes)

Public job search (`--mode jobs`) works without login, though LinkedIn may rate-limit heavy requests. For `company_posts`, `company`, and `person` modes, configure either:

```env
LINKEDIN_SESSION_FILE=vendor/linkedin-scraper/session.json
# or pass your LinkedIn li_at session cookie:
# LINKEDIN_LI_AT=
# LINKEDIN_SCRAPE_TIMEOUT_MS=120000
```

## Manual smoke test

```bash
pnpm run li-scraper:test
```
