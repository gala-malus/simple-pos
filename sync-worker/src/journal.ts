/**
 * JournalDO — one Durable Object per shop realm.
 *
 * The server journal is the merge point: every pushed event gets a
 * monotonic `cursor` on arrival, and clients pull pages of events by
 * cursor. Merge order is therefore deterministic regardless of lamport
 * collisions between devices, and the client-side fold
 * ((lamport, deviceId, seq) order) still produces identical state on
 * every device because each device holds the same event set.
 *
 * SQLite is the system of record — no external database. WebSockets use
 * the hibernatable API: idle connections cost nothing, and an incoming
 * push wakes every connected device with a "changed" notice.
 */
import { validateBatch, type EventRow, type JournalEventWire } from "./protocol";

export class JournalDO {
  private readonly ctx: DurableObjectState;
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, _env: unknown) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec(
      `CREATE TABLE IF NOT EXISTS events (
         key TEXT PRIMARY KEY,
         deviceId TEXT NOT NULL,
         seq INTEGER NOT NULL,
         lamport INTEGER NOT NULL,
         type TEXT NOT NULL,
         payload TEXT NOT NULL,
         at TEXT NOT NULL,
         cursor INTEGER NOT NULL UNIQUE
       )`
    );
  }

  private maxCursor(): number {
    const row = this.sql
      .exec<{ m: number | null }>(`SELECT MAX(cursor) AS m FROM events`)
      .one();
    return row.m ?? 0;
  }

  private rowsSince(since: number): EventRow[] {
    const rows: EventRow[] = [];
    const cursor = this.sql
      .exec<{ key: string; deviceId: string; seq: number; lamport: number; type: string; payload: string; at: string; cursor: number }>(
        `SELECT key, deviceId, seq, lamport, type, payload, at, cursor
         FROM events WHERE cursor > ? ORDER BY cursor`,
        since
      );
    for (const row of cursor) {
      rows.push({
        cursor: row.cursor,
        event: {
          key: row.key,
          deviceId: row.deviceId,
          seq: row.seq,
          lamport: row.lamport,
          type: row.type,
          payload: JSON.parse(row.payload),
          at: row.at,
        },
      });
    }
    return rows;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/push") && request.method === "POST") {
      return this.handlePush(request);
    }
    if (url.pathname.endsWith("/pull") && request.method === "GET") {
      return this.handlePull(url);
    }
    if (url.pathname.endsWith("/live")) {
      return this.handleLive(request);
    }
    return Response.json({ error: "not found" }, { status: 404 });
  }

  private async handlePush(request: Request): Promise<Response> {
    const body = (await request.json().catch(() => null)) as {
      events?: unknown;
    } | null;
    const { events, rejected } = validateBatch(body?.events);
    if (events.length === 0) {
      return Response.json(
        { error: "no valid events", rejected },
        { status: rejected > 0 ? 400 : 200 }
      );
    }

    let accepted = 0;
    let newCursor = 0;
    try {
      // One atomic transaction: either the whole batch lands or none of it
      // does, and each accepted event consumes exactly one cursor.
      ({ accepted, newCursor } = this.ctx.storage.transactionSync(() => {
        let acceptedCount = 0;
        let cursor = this.maxCursor();
        for (const event of events) {
          cursor += 1;
          const result = this.sql.exec(
            `INSERT OR IGNORE INTO events (key, deviceId, seq, lamport, type, payload, at, cursor)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            event.key,
            event.deviceId,
            event.seq,
            event.lamport,
            event.type,
            JSON.stringify(event.payload),
            event.at,
            cursor
          );
          if (result.rowsWritten > 0) {
            acceptedCount += 1;
          } else {
            // Idempotent replay: the key already exists — do not consume
            // the cursor.
            cursor -= 1;
          }
        }
        return { accepted: acceptedCount, newCursor: cursor };
      }));
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "push failed" },
        { status: 500 }
      );
    }

    if (accepted > 0) {
      // Wake every live device; each re-pulls by its own cursor, so no
      // event is ever delivered twice over the wire.
      for (const socket of this.ctx.getWebSockets()) {
        socket.send(JSON.stringify({ type: "changed" }));
      }
    }

    return Response.json({
      accepted,
      rejected,
      maxCursor: Math.max(this.maxCursor(), newCursor),
    });
  }

  private handlePull(url: URL): Response {
    const sinceRaw = url.searchParams.get("since") ?? "0";
    const since = Number.isInteger(Number(sinceRaw)) ? Number(sinceRaw) : 0;
    const all = this.rowsSince(since);
    const page = all.slice(0, 500);
    const last = page[page.length - 1];
    return Response.json({
      events: page.map((row) => row.event),
      maxCursor: last ? last.cursor : since,
      done: all.length <= 500,
    });
  }

  private handleLive(request: Request): Response {
    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json({ error: "expected websocket" }, { status: 400 });
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
}
