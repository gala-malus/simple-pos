/**
 * Wire protocol for the Simple POS sync server.
 *
 * Pure functions only — no Workers runtime imports — so the same code runs
 * in the Durable Object and in plain Node tests.
 *
 * The journal event is the unit of sync. Events are immutable and
 * content-addressed by their `key` (`deviceId:seq`), so pushing is
 * idempotent: re-sending a key the server already has is accepted as a
 * no-op, never a duplicate.
 */

export interface JournalEventWire {
  /** Globally unique: `${deviceId}:${seq}` */
  key: string;
  deviceId: string;
  /** Monotonic per device, 1-based. */
  seq: number;
  /** Lamport clock value at creation. */
  lamport: number;
  /** `<collection>.<action>` — action is created | upserted | removed | reordered. */
  type: string;
  payload: unknown;
  /** ISO timestamp, display only — never used for ordering. */
  at: string;
}

const ACTIONS = new Set(["created", "upserted", "removed", "reordered"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidEvent(raw: unknown): raw is JournalEventWire {
  if (!isPlainObject(raw)) return false;
  if (typeof raw.key !== "string" || raw.key === "" || raw.key.includes("\u0000")) {
    return false;
  }
  if (typeof raw.deviceId !== "string" || raw.deviceId === "" || raw.deviceId.length > 128) {
    return false;
  }
  if (!Number.isInteger(raw.seq) || (raw.seq as number) < 1) return false;
  if (!Number.isInteger(raw.lamport) || (raw.lamport as number) < 1) return false;
  if (typeof raw.type !== "string" || raw.type.includes("\u0000")) return false;
  const dot = raw.type.indexOf(".");
  if (dot < 1 || dot === raw.type.length - 1) return false;
  if (!ACTIONS.has(raw.type.slice(dot + 1))) return false;
  if (!isPlainObject(raw.payload)) return false;
  if (typeof raw.at !== "string" || raw.at === "") return false;
  if (raw.key !== `${raw.deviceId}:${raw.seq}`) return false;
  return true;
}

/** Split a candidate batch into valid events and a rejection count. */
export function validateBatch(
  raw: unknown
): { events: JournalEventWire[]; rejected: number } {
  if (!Array.isArray(raw)) return { events: [], rejected: 0 };
  const events: JournalEventWire[] = [];
  let rejected = 0;
  for (const candidate of raw) {
    if (isValidEvent(candidate)) events.push(candidate);
    else rejected += 1;
  }
  return { events, rejected };
}

/** Collection name of an event type ("sales.upserted" -> "sales"). */
export function collectionOf(eventType: string): string {
  return eventType.slice(0, eventType.indexOf("."));
}

/** Server-side storage row: the event plus its merge order cursor. */
export interface EventRow {
  event: JournalEventWire;
  cursor: number;
}

/**
 * Page a pull result. The server merges journals in arrival order and
 * numbers every event with a monotonic cursor; clients track the highest
 * cursor seen and resume from there, so lamport collisions between
 * devices can never cause a skipped event.
 */
export function pagePull(
  rows: EventRow[],
  since: number,
  pageSize: number
): PullPage {
  const page = rows.slice(0, pageSize);
  const last = page[page.length - 1];
  return {
    events: page.map((row) => row.event),
    maxCursor: last ? last.cursor : since,
    done: rows.length <= pageSize,
  };
}
