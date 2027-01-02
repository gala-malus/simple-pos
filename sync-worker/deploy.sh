#!/usr/bin/env sh
# Deploy one store's sync worker + POS app to one Cloudflare account.
#
# The repo holds NO store credentials: every store supplies its own at
# deploy time, so one checkout can deploy any number of stores on any
# number of accounts.
#
# Usage:
#   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
#     ./deploy.sh <store> [domain]
#
#   store   short store name (a-z0-9-). The worker is named
#           simple-pos-sync-<store>, so redeploys update that store's
#           worker without touching other stores'.
#   domain  optional custom hostname (DNS + TLS created automatically).
#           Omit to deploy on a workers.dev URL.
#
# After deploying, set that store's sync token:
#   echo "$token" | CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \
#     npx wrangler secret put SYNC_TOKEN -c /tmp/pos-sync-<store>.jsonc
#
# Every store deployment is independent: own account, own token, own
# Durable Objects, own data. Cideworks holds nothing.
set -eu

STORE="${1:?usage: deploy.sh <store> [domain]}"
DOMAIN="${2:-}"
HERE="$(cd "$(dirname "$0")" && pwd)"

if ! echo "$STORE" | grep -Eq '^[a-z0-9][a-z0-9-]*$'; then
  echo "store name must be lowercase letters, digits, or dashes" >&2
  exit 1
fi

# Build the POS app once; every store serves the same bundle.
(cd "$HERE/.." && npm run build)

# Render a store-scoped config: worker name + optional custom domain.
NAME="simple-pos-sync-$STORE"
ROUTES="null"
[ -n "$DOMAIN" ] && ROUTES="[{ \"pattern\": \"$DOMAIN\", \"custom_domain\": true }]"

CONFIG="/tmp/pos-sync-$STORE.jsonc"
cat > "$CONFIG" <<EOF
{
  "name": "$NAME",
  "main": "src/worker.ts",
  "compatibility_date": "2026-06-01",
  "assets": { "binding": "ASSETS", "directory": "../dist", "not_found_handling": "single-page-application" },
  "durable_objects": { "bindings": [{ "name": "JOURNAL", "class_name": "JournalDO" }] },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["JournalDO"] }],
  "routes": $ROUTES
}
EOF

cd "$HERE"
echo "Deploying worker $NAME${DOMAIN:+ on $DOMAIN}..."
npx wrangler deploy -c "$CONFIG"

echo
echo "Next — set this store's sync token (the shop's access right):"
echo "  echo \"\$token\" | CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... \\"
echo "    npx wrangler secret put SYNC_TOKEN -c $CONFIG"
[ -n "$DOMAIN" ] && echo "Then open https://$DOMAIN and enable sync in Settings."
