# Vendored: ytscrape (vsmutok)

Source: https://github.com/vsmutok/ytscrape  
License: MIT

Used by Pakistan B2C Buyer Radar as the `youtube_scrape` connector for
**software + ecommerce** lead discovery: search Pakistan-relevant videos, then
scrape recent public comments for buyer-intent phrases.

## Setup

```bash
pnpm run yt-scraper:install
```

Requires Python 3.10+.

## Configure

```env
YT_SCRAPE_NICHES=ecommerce,software
YT_SCRAPE_MAX_VIDEOS=3
YT_SCRAPE_MAX_COMMENTS=25
YT_SCRAPE_REGION=PK
```

Enable **YouTube Comments (ytscrape · software + ecommerce)** on a watchlist.

## Manual smoke test

```bash
pnpm run yt-scraper:test
```
