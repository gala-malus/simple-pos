# Simple POS sync server

Self-hosted multi-device sync for Simple POS: one Cloudflare Worker
serving the POS app (static assets) and the sync API (Durable Object
journal) on the same origin.

## Deploy

The repo holds no store credentials — every store deployment supplies
its own account, domain, and token at deploy time, so one checkout
deploys any number of independent stores on any number of accounts:

```sh
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
  ./sync-worker/deploy.sh mystore pos.mystore.com
# then set that store's sync token as the script prints
```

`<store>` names the worker (`simple-pos-sync-<store>`) — redeploys
update that store only. Omit the domain to use a free workers.dev URL.
Deploy from CI if you like, but from a **private** repo: the sync token
is an access right and belongs with your credentials, not in a public
product repo.

## Sync token

The `SYNC_TOKEN` secret is the shop's access right: every device must
present it to sync. Set it per store after that store's deploy:

```sh
echo "$token" | CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
  npx wrangler secret put SYNC_TOKEN -c /tmp/pos-sync-<store>.jsonc
```

Then paste the same value into **Settings → Multi-device sync** in the
POS app on each device. Rotating it: set a new value, update every
device; devices with the old token stop syncing (nothing is deleted).

## Replacing an old deployment of the same store

A custom domain binds to exactly one worker, so moving a domain to a
new worker name (or a fresh config) means deleting the old worker
first — it takes its domain binding with it:

```sh
# 1. Delete the old worker (with its domain binding)
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
  npx wrangler delete --name simple-pos-sync

# 2. Redeploy the store under the new name/domain
CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
  ./deploy.sh <store> <domain>

# 3. Re-apply that store's sync token (config path printed by step 2)
echo "$token" | CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
  npx wrangler secret put SYNC_TOKEN -c /tmp/pos-sync-<store>.jsonc
```

The old worker's journal is deleted with it — back up any device's data
(Settings → Data & backup) if it holds sales history, and re-enable
sync on each device afterwards (same URL, same token).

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
