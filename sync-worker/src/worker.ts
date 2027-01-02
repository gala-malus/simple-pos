/**
 * Simple POS sync server — one Cloudflare Worker, one Durable Object per
 * shop. Serves the POS app (static assets) and the sync API on the same
 * origin, so a self-hosted deployment needs exactly one hostname.
 *
 * Auth: a single per-deployment bearer token (SYNC_TOKEN secret). The
 * token is the shop's access right — anyone holding it can sync. Set it
 * after deployment with `npx wrangler secret put SYNC_TOKEN`.
 */
import { JournalDO } from "./journal";

export { JournalDO } from "./journal";

export interface Env {
  JOURNAL: DurableObjectNamespace;
  ASSETS: Fetcher;
  SYNC_TOKEN: string;
}

function bearer(request: Request): string {
  const header = request.headers.get("Authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/sync/health") {
      return Response.json({ ok: true, service: "simple-pos-sync" });
    }

    if (url.pathname.startsWith("/api/sync/")) {
      // WebSockets cannot set headers; the token rides in the query
      // string. Cloudflare TLS terminates at the edge, so it is not
      // readable on the open internet.
      const token =
        request.headers.get("Upgrade") === "websocket"
          ? url.searchParams.get("token") ?? ""
          : bearer(request);
      if (token === "" || token !== env.SYNC_TOKEN) {
        return Response.json({ error: "unauthorized" }, { status: 401 });
      }
      const realm = url.searchParams.get("realm") ?? "shop";
      const id = env.JOURNAL.idFromName(realm);
      return env.JOURNAL.get(id).fetch(request);
    }

    // Everything else is the POS app.
    return env.ASSETS.fetch(request);
  },
};
