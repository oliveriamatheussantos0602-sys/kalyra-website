# KALYRA website (Cloudflare Pages)

Static site + Pages Functions (`functions/api`, `functions/auth`) that forward `/api/*` and `/auth/*`
to the KALYRA API on InjectCloud. Build command: none. Output directory: `/` (project root).

Visual system: monochrome editorial (graphite / black / white / gray), Instrument Serif + IBM Plex Sans,
orbit intro, word-by-word headlines, module panels, live signal, floral banner plate. Identity and product copy remain KALYRA.

## Setup
1. Edit `config.js` → `clientId` (Discord Application ID).
2. Pages dashboard → Settings → Environment variables → `KALYRA_API_ORIGIN = https://<API_DOMAIN>` (no trailing slash), then redeploy.
3. On the API (InjectCloud) set `FRONTEND_URL=https://<this-site>.pages.dev` and
   `DISCORD_REDIRECT_URI=https://<this-site>.pages.dev/auth/discord/callback` (also add it in the Developer Portal).

Deploy with a Git connection or `npx wrangler pages deploy .` — Functions only run when deployed this way
(a plain drag-and-drop upload of static files will not include `functions/`).

4. On the API (InjectCloud) set `TRUST_PROXY=2` so the API sees each visitor's real IP (the Pages Function sends it in
   `X-Forwarded-For`). With the default `1`, every visitor shares one rate-limit bucket.

## Check
- `/api/status` → `{"status":"ok","database":"up"}`
- Home footer badge is online · `/dashboard/` logs in and lists your servers.

## Local preview
```bash
node dev-server.mjs
# open http://127.0.0.1:8080
```
