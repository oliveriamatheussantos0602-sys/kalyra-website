# KALYRA website (Cloudflare Pages)

Static site + two Pages Functions (`functions/api`, `functions/auth`) that forward `/api/*` and `/auth/*`
to the KALYRA API on InjectCloud. Build command: none. Output directory: `/` (project root).

## Setup
1. Edit `config.js` → `clientId` (Discord Application ID).
2. Pages dashboard → Settings → Environment variables → `KALYRA_API_ORIGIN = https://<API_DOMAIN>` (no trailing slash), then redeploy.
3. On the API (InjectCloud) set `FRONTEND_URL=https://<this-site>.pages.dev` and
   `DISCORD_REDIRECT_URI=https://<this-site>.pages.dev/auth/discord/callback` (also add it in the Developer Portal).

Deploy with a Git connection or `npx wrangler pages deploy .` — Functions only run when deployed this way
(a plain drag-and-drop upload of static files will not include `functions/`).

4. On the API (InjectCloud) set `TRUST_PROXY=2` so the API sees each visitor's real IP (the Pages Function sends it in
   `X-Forwarded-For`). With the default `1`, every visitor shares one rate-limit bucket (120 requests/min, 20/min on login).

## Check
- `/api/status` → `{"status":"ok","database":"up"}`
- Home footer badge is green · `/dashboard/` logs in and lists your servers.

## Dashboard security review
The Security tab runs a read-only audit using the bot's Discord access. Set the same `DISCORD_TOKEN` on the API host (InjectCloud); keep it in server-side environment variables and never expose it in the website's `config.js` or browser code. The audit reads guild roles, channels, the bot's own guild member record and saved security/backup settings. It does not read message content or change Discord resources.
