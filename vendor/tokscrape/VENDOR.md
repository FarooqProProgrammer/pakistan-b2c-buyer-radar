# Vendored: tokscrape (AntoinePaix)

Source: https://github.com/AntoinePaix/tokscrape  
License: MIT

Used by Pakistan B2C Buyer Radar as the `tiktok_scrape` connector and `/tiktok`
UI: keyword search for public TikTok videos, then scrape recent comments for
buyer-intent phrases (Pakistan B2C / software / ecommerce).

## Setup

```bash
pnpm run tt-scraper:install
```

Requires Python 3.11+ and Chromium (via patchright).

## Configure

```env
TT_SCRAPE_MAX_VIDEOS=5
TT_SCRAPE_MAX_COMMENTS=20
TT_SCRAPE_MAX_QUERIES=3
TT_SCRAPE_TIMEOUT_MS=180000
# Optional: TT_SCRAPE_PYTHON=py
# Optional: TT_SCRAPE_HEADED=1
# Optional: TIKTOK_PROXY=http://host:8080
```

Enable **TikTok Comments (tokscrape)** on a watchlist, or use **More Tools → TikTok Scraper**.

## Manual smoke test

```bash
pnpm run tt-scraper:test
```
