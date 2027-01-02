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
are created automatically. See the kit guide for the full walkthrough.

## API

- `GET  /api/sync/health` — no auth
- `POST /api/sync/push?realm=shop` — body `{ events: [...] }`, Bearer token
- `GET  /api/sync/pull?realm=shop&since=N` — pages of 500 events by cursor
- `GET  /api/sync/live?realm=shop&token=...` — WebSocket, sends
  `{"type":"changed"}` on new events; clients re-pull by cursor

Events are the Simple POS journal format (`key = deviceId:seq`,
`type = <collection>.<action>`). Pushing is idempotent per key.
