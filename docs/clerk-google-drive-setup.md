# Google sign-in and Drive storage (Clerk)

Auth is opt-in. Without Clerk keys the app runs open, as before.

## 1. Clerk
1. Create an application at clerk.com. Copy the keys into `.env.local`:
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`.
2. Dashboard → User & Authentication → Social connections → enable **Google**.
3. To request Drive scopes, use **custom credentials** (your own Google OAuth client) and add the scope
   `https://www.googleapis.com/auth/drive.file`. Clerk's shared dev credentials cannot request extra scopes.
4. Optional: restrict access with Clerk's Allowlist, or set `ALLOWED_EMAILS=you@example.com,partner@example.com`.

## 2. Google Cloud
1. Create a project, enable the **Google Drive API**.
2. Configure the OAuth consent screen and add the `drive.file` scope.
3. Create an OAuth client (Web). Add the redirect URI Clerk shows you. Paste the client ID/secret into Clerk.

## 3. Use it
- Sign in with Google. Open **Settings → Google Drive storage → Grant Drive permission**.
- Then "Save leads CSV" / "Full backup (JSON)", or "Save to Drive" on the Lead Feed. Files land in a `Buyer Radar` folder.
- `drive.file` is least-privilege: the app only sees files it created.

## Notes
- Backups include leads, signals, watchlists, templates and store profiles. No alert tokens or API keys.
- This integration was written against Clerk's documented API and tested with mocks. It has **not** been verified against a live Clerk/Google project, so expect to adjust the consent-screen setup.
