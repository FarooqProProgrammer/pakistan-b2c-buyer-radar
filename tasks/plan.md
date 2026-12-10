# Plan: crawl-lead-accuracy

Spec: `spec/SPEC-crawl-lead-accuracy.md` (approved)

The three changes are independent. Each is test first, then code.

- [x] Quick runner saves items as `public-web`.
  - Verify: two buyer pages give 2 leads with no scraper contact.
- [x] Score a page only if the watchlist has not evaluated it.
  - Verify: a second identical run changes nothing.
- [x] `computeClusterKey` keeps any script.
  - Verify: Urdu titles differ; English keys are unchanged.
- [x] Full tests and type check.

Files: `runner.ts`, `pipeline.ts`, `tests/modules/quick-runner.test.ts`,
`tests/inngest/pipeline.test.ts`.

Risk: old cluster keys for titles with accented or non-Latin letters will not
match new ones. No local database exists, so nothing needs migrating here.
