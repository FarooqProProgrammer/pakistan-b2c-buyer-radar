# Spec: Exact copy of Sellbird (V1)

Status: proposed, waiting for approval. No Sellbird code has been copied yet.

## Objective
Add an exact, unmodified copy of [ethanplusai/sellbird](https://github.com/ethanplusai/sellbird)
to this repo, and run it on this PC next to Buyer Radar. The user is the radar team.
Success means the team uses Sellbird's own dashboard and features as upstream ships them.

## Assumptions
1. "Exact copy" means the original code as it is, not a rewrite in Next.js.
2. It runs as its own local app (`http://127.0.0.1:5555`), with its own database and sign-in.
3. It uses the Claude Code CLI with the user's own subscription.
4. It stays internal to the team and is not sold or offered to customers (see Licence).
5. The existing Sellbird-style pages (`/today`, `/outbound`, `/numbers`) stay as they are.

## Licence
Upstream is AGPL-3.0-only. Copying it is allowed if `LICENSE` and `NOTICE` stay with it.
If a modified version, or a Next.js port, is offered to users over a network, its source
must be made available to them, and a port could extend that duty to Buyer Radar itself.
Because Buyer Radar has a paid pricing page, get this checked before selling anything that
includes Sellbird code.

## Tech stack
Python 3.11+, FastAPI, SQLite, plain HTML/CSS/JS (no build step), Playwright. Upstream
version 0.5.0, pinned at commit `6b118c61ce5a855268708a26264b0288fe2ee258`.

## Project structure
```
vendor/sellbird/          upstream files at the pinned commit, unmodified
vendor/sellbird/VENDOR.md the only added file: source, commit, licence, setup
vendor/sellbird/.venv/    local Python environment, not committed
package.json              adds sellbird:* scripts
```

## Commands
```
pnpm sellbird:install     create the venv and pip install -e vendor/sellbird
pnpm sellbird:dashboard   sellbird dashboard (prints a private sign-in link)
pnpm sellbird:run         sellbird run (the background loop)
pnpm sellbird:test        pytest in vendor/sellbird (install includes the dev extra)
```

## Code style
Upstream's own. No reformatting, renaming or fixes inside `vendor/sellbird/`. Our changes
are limited to the files listed above, in the same style as the other vendor entries:
```json
"yt-scraper:install": "py -3 -m pip install -e vendor/ytscrape"
```

## Testing
Run upstream's test suite on this PC and report the real result, including any failures.
This PC has Python 3.15.2, which is newer than upstream's listed 3.12; if a dependency
will not install, use a 3.12 venv. The existing `pnpm test` must give the same result as before.

## Boundaries
- Always: keep `LICENSE` and `NOTICE`; keep `.env`, databases and tokens out of git.
- Ask first: editing any upstream file; connecting a mailbox; running anything paid.
- Never: send email, or turn on autopilot, as part of this work.

## Success criteria
1. Every tracked upstream file at the pinned commit is present and byte-identical.
2. `pnpm sellbird:install` succeeds on this PC.
3. `pnpm sellbird:dashboard` serves the dashboard and its link opens.
4. Upstream tests have been run and the result reported.
5. `git status` shows no secrets, databases or `.venv` files.

## Out of scope (deferred)
- Porting Sellbird into Next.js/TypeScript: about 49,000 lines, and the licence issue above.
- Sharing leads between Buyer Radar and Sellbird: needs its own spec.
- One sign-in for both apps: Sellbird keeps its local token.
- Removing the existing Sellbird-style pages.

## Open questions
1. Is a side-by-side copy what you meant, or should it live inside the Next.js app?
2. Will Buyer Radar be sold to others with Sellbird in it?
