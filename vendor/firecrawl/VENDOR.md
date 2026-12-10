# Vendored: Firecrawl

Source: https://github.com/firecrawl/firecrawl (release `v2.11.0`)
License: AGPL-3.0 (see `LICENSE`; the SDKs and some UI parts are MIT)

Used by Pakistan B2C Buyer Radar as the self-hosted crawler behind
**More Tools → Open-source scrapers → Firecrawl**. The app talks to it over HTTP
only. No Firecrawl cloud account or API key is needed.

**License note:** if you modify the Firecrawl code and let people use it over a
network, AGPL requires you to publish your changes.

## Setup

Requires Docker. Give it about 8 GB of memory; the first build compiles
Firecrawl from this source and takes a long time.

```bash
pnpm run firecrawl:up
pnpm run firecrawl:down
```

Then in the app's `.env`:

```env
FIRECRAWL_API_URL=http://localhost:3002
FIRECRAWL_CRAWL_LIMIT=10
FIRECRAWL_TIMEOUT_MS=120000
```

Settings for Firecrawl itself (proxy, model provider, and so on) go in
`vendor/firecrawl/.env`. See `SELF_HOST.md`.

## Local changes to upstream

- Added `VENDOR.md` and `docker-compose.radar.yaml` (binds port 3002 to
  `127.0.0.1`).
- Added `eol=lf` to the three `.gitattributes` files, so Windows checkouts do not
  break scripts that run inside the containers.

A few upstream files that the build does not need (`apps/api/.env.*`,
`apps/test-suite/data/`, `.pnpm-store/`) are git-ignored here.

The Go SDK submodules are not included.

## Upgrade

Replace this folder with the new release's source, then re-apply the changes
above.
