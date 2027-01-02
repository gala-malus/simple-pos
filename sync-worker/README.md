# Simple POS sync server

Self-hosted multi-device sync for Simple POS: one Cloudflare Worker
serving the POS app (static assets) and the sync API (Durable Object
journal) on the same origin.

## Deploy

```sh
npm ci && npm run build       # from the repo root
cd sync-worker
npx wrangler deploy           # add CLOUDFLARE_API_TOKEN env or login first
npx wrangler secret put SYNC_TOKEN   # the shop's access right
```

Edit `wrangler.jsonc` for a custom domain (`routes` block) — DNS and TLS
are created automatically.

## Sync token

The `SYNC_TOKEN` secret is the shop's access right: every device must
present it to sync. Two ways to set it:

- **Locally (works for any deployment):**
  ```sh
  cd sync-worker
  npx wrangler secret put SYNC_TOKEN   # paste a long random string
  ```
- **Via GitHub Actions (deploy-on-push):** add a `SYNC_TOKEN`
  *repository secret* (Settings → Secrets and variables → Actions) with
  the same value — the deploy workflow applies it to the Worker after
  every deploy. Repository secrets are encrypted and never readable or
  logged, even in a public repo.

Then paste the same value into **Settings → Multi-device sync** in the
POS app on each device. Rotating it: set a new value, update every
device; devices with the old token stop syncing (nothing is deleted).

The full walkthrough — Cloudflare token permissions, access rights,
Cloudflare Access, data-flow notes — ships as the Multi-Device Sync Kit
(not in this public repo).

## API

- `GET  /api/sync/health` — no auth
- `POST /api/sync/push?realm=shop` — body `{ events: [...] }`, Bearer token
- `GET  /api/sync/pull?realm=shop&since=N` — pages of 500 events by cursor
- `GET  /api/sync/live?realm=shop&token=...` — WebSocket, sends
  `{"type":"changed"}` on new events; clients re-pull by cursor

Events are the Simple POS journal format (`key = deviceId:seq`,
`type = <collection>.<action>`). Pushing is idempotent per key.
