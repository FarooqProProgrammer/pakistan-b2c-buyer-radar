# Vendored: Facebook Public Group Scraper (Ridy)

Source: https://github.com/ridy-saas/Facebook-Public-Group-Scraper  
License: MIT

Integrated into Pakistan B2C Buyer Radar as the `facebook_groups` connector.

## Setup

From the monorepo root:

```bash
pnpm run fb-scraper:install
```

## Configure

In `.env`:

```env
FB_GROUP_URLS=https://www.facebook.com/groups/YOUR_PUBLIC_GROUP/
FB_GROUP_MAX_POSTS=15
FB_GROUP_MAX_GROUPS=2
# Optional (prefer empty for public-only / no-cookie mode):
# FB_GROUP_COOKIES_FILE=
```

Then enable **Facebook Public Groups (Ridy Playwright)** on a watchlist and poll.
