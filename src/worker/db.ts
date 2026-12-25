import { addDays, zonedInstant, type IsoDate } from '../shared/dates.ts';
import type { ScoredDelivery } from '../shared/scorecard.ts';
import type { DeliveryEvent, DeliveryLine, DeliveryRecord, PhotoResponse, Role, Vendor, Warehouse } from '../shared/types.ts';
import type { EventRow, UndoRange } from './events.ts';

/**
 * Every query in the app lives here, and every value goes in through a
 * bound parameter (`?`). No SQL is built from strings anywhere else.
 */

interface DeliveryRow {
  id: string;
  vendor_id: string;
  warehouse_id: string;
  po_number: string;
  expected_date: string;
  original_expected_date: string;
  confirmed_at: string | null;
  arrived_at: string | null;
  flagged: number;
  is_short: number;
  is_damaged: number;
}

interface VendorRow {
  id: string;
  name: string;
  category: string;
  contact: string;
}

const DELIVERY_COLUMNS = `d.id, d.vendor_id, d.warehouse_id, d.po_number, d.expected_date, d.original_expected_date,
  d.confirmed_at, d.arrived_at, d.flagged, d.is_short, d.is_damaged`;

export function toRecord(row: DeliveryRow): DeliveryRecord {
  return {
    id: row.id,
    vendorId: row.vendor_id,
    warehouseId: row.warehouse_id,
    poNumber: row.po_number,
    expectedDate: row.expected_date,
    originalExpectedDate: row.original_expected_date,
    confirmedAt: row.confirmed_at,
    arrivedAt: row.arrived_at,
    flagged: row.flagged === 1,
    short: row.is_short === 1,
    damaged: row.is_damaged === 1,
  };
}

function toVendor(row: VendorRow, withContact: boolean): Vendor {
  // Contact is left out of the object, not blanked, so it never reaches the client.
  return withContact
    ? { id: row.id, name: row.name, category: row.category, contact: row.contact }
    : { id: row.id, name: row.name, category: row.category };
}

export async function listWarehouses(db: D1Database): Promise<Warehouse[]> {
  const { results } = await db
    .prepare('SELECT id, name, city, time_zone AS timeZone FROM warehouses ORDER BY name')
    .all<Warehouse>();
  return results;
}

export async function getWarehouse(db: D1Database, id: string): Promise<Warehouse | null> {
  return db
    .prepare('SELECT id, name, city, time_zone AS timeZone FROM warehouses WHERE id = ?')
    .bind(id)
    .first<Warehouse>();
}

export async function listVendors(db: D1Database, withContact: boolean): Promise<Vendor[]> {
  const { results } = await db.prepare('SELECT id, name, category, contact FROM vendors ORDER BY name').all<VendorRow>();
  return results.map((row) => toVendor(row, withContact));
}

export interface BoardRow {
  record: DeliveryRecord;
  vendor: Vendor;
  lines: DeliveryLine[];
  flagNote: string | null;
}

/**
 * What the buyer heard, for a delivery that is flagged now. Text from the demo
 * data is for everyone; text a visitor typed is only for their own browser (?).
 */
const FLAG_NOTE = `CASE WHEN d.flagged = 1 THEN (
    SELECT CASE WHEN e.visitor_id = ? THEN e.note ELSE e.detail END FROM delivery_events e
    WHERE e.delivery_id = d.id AND e.kind = 'flagged' AND e.undone_by IS NULL ORDER BY e.id DESC LIMIT 1
  ) END AS flag_note`;

/**
 * Deliveries for the board: everything expected on `date`, plus anything
 * from the 7 days before it that is still missing or arrived on `date`.
 */
export async function listBoard(
  db: D1Database,
  warehouse: Warehouse,
  date: IsoDate,
  withContact: boolean,
  visitorId: string | null,
): Promise<BoardRow[]> {
  const dayStart = zonedInstant(date, 0, 0, warehouse.timeZone);
  const weekBefore = addDays(date, -7);
  const where = `d.warehouse_id = ?1 AND (
      d.expected_date = ?2
      OR (d.expected_date >= ?3 AND d.expected_date < ?2 AND (d.arrived_at IS NULL OR d.arrived_at >= ?4))
    )`;
  const params = [warehouse.id, date, weekBefore, dayStart];

  const [deliveries, lines] = await db.batch([
    db
      .prepare(
        `SELECT ${DELIVERY_COLUMNS}, v.name AS v_name, v.category AS v_category, v.contact AS v_contact,
           ${FLAG_NOTE.replace('?', '?5')}
         FROM deliveries d JOIN vendors v ON v.id = d.vendor_id
         WHERE ${where}
         ORDER BY d.expected_date, v.name`,
      )
      .bind(...params, visitorId),
    db
      .prepare(
        `SELECT l.delivery_id, l.item, l.qty_expected, l.qty_received
         FROM delivery_lines l JOIN deliveries d ON d.id = l.delivery_id
         WHERE ${where}
         ORDER BY l.delivery_id, l.line_no`,
      )
      .bind(...params),
  ]);

  const linesById = new Map<string, DeliveryLine[]>();
  for (const l of lines.results as { delivery_id: string; item: string; qty_expected: number; qty_received: number | null }[]) {
    const list = linesById.get(l.delivery_id) ?? [];
    list.push({ item: l.item, qtyExpected: l.qty_expected, qtyReceived: l.qty_received });
    linesById.set(l.delivery_id, list);
  }

  return (deliveries.results as (DeliveryRow & { v_name: string; v_category: string; v_contact: string; flag_note: string | null })[]).map((row) => ({
    record: toRecord(row),
    vendor: toVendor({ id: row.vendor_id, name: row.v_name, category: row.v_category, contact: row.v_contact }, withContact),
    lines: linesById.get(row.id) ?? [],
    flagNote: row.flag_note,
  }));
}

export async function getDeliveryRecord(db: D1Database, id: string): Promise<DeliveryRecord | null> {
  const row = await db.prepare(`SELECT ${DELIVERY_COLUMNS} FROM deliveries d WHERE d.id = ?`).bind(id).first<DeliveryRow>();
  return row ? toRecord(row) : null;
}

export async function getDelivery(db: D1Database, id: string, withContact: boolean, visitorId: string | null) {
  const record = await getDeliveryRecord(db, id);
  if (!record) return null;
  const [vendor, warehouse, lines, events, flag] = await db.batch([
    db.prepare('SELECT id, name, category, contact FROM vendors WHERE id = ?').bind(record.vendorId),
    db.prepare('SELECT id, name, city, time_zone AS timeZone FROM warehouses WHERE id = ?').bind(record.warehouseId),
    db
      .prepare(
        'SELECT item, qty_expected AS qtyExpected, qty_received AS qtyReceived FROM delivery_lines WHERE delivery_id = ? ORDER BY line_no',
      )
      .bind(id),
    db
      .prepare(
        `SELECT e.id, e.at, e.actor_role AS actorRole, e.kind, e.reason, e.detail, e.undone_by AS undoneBy,
           e.visitor_id IS ?1 AND ?1 IS NOT NULL AS mine, e.note,
           CASE WHEN p.event_id IS NULL THEN NULL WHEN p.visitor_id = ?1 THEN 'visible' ELSE 'hidden' END AS photo
         FROM delivery_events e LEFT JOIN event_photos p ON p.event_id = e.id
         WHERE e.delivery_id = ?2 ORDER BY e.at, e.id`,
      )
      .bind(visitorId, id),
    db.prepare(`SELECT ${FLAG_NOTE} FROM deliveries d WHERE d.id = ?`).bind(visitorId, id),
  ]);
  return {
    record,
    vendor: toVendor(vendor.results[0] as VendorRow, withContact),
    warehouse: warehouse.results[0] as Warehouse,
    lines: lines.results as DeliveryLine[],
    flagNote: (flag.results[0] as { flag_note: string | null }).flag_note,
    // Another browser's text stops here: it never leaves the Worker.
    events: (events.results as (Omit<DeliveryEvent, 'noteHidden' | 'mine'> & { mine: number })[]).map(({ mine, note, ...e }) => ({
      ...e,
      mine: mine === 1,
      note: mine === 1 ? note : null,
      noteHidden: note !== null && mine !== 1,
    })),
  };
}

/** The photo on one event, only for the browser that added it. */
export async function getPhoto(db: D1Database, deliveryId: string, eventId: number, visitorId: string): Promise<PhotoResponse | null> {
  return db
    .prepare(
      `SELECT p.jpeg_base64 AS jpeg FROM event_photos p JOIN delivery_events e ON e.id = p.event_id
       WHERE p.event_id = ? AND e.delivery_id = ? AND p.visitor_id = ?`,
    )
    .bind(eventId, deliveryId, visitorId)
    .first<PhotoResponse>();
}

/**
 * Writes the events, the photo if there is one, and the updated projection
 * together, in one batch. Returns the id of the last event.
 */
export async function saveEvents(
  db: D1Database,
  id: string,
  next: DeliveryRecord,
  events: EventRow[],
  role: Role,
  fillReceived: boolean,
  visitorId: string | null,
  jpeg: string | null,
): Promise<number> {
  const statements = [
    db
      .prepare(
        `UPDATE deliveries SET expected_date = ?, confirmed_at = ?, arrived_at = ?, flagged = ?, is_short = ?, is_damaged = ?
         WHERE id = ?`,
      )
      .bind(
        next.expectedDate,
        next.confirmedAt,
        next.arrivedAt,
        next.flagged ? 1 : 0,
        next.short ? 1 : 0,
        next.damaged ? 1 : 0,
        id,
      ),
    ...events.map((e) =>
      db
        .prepare(
          `INSERT INTO delivery_events (delivery_id, at, actor_role, kind, reason, detail, note, new_date, visitor_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, e.at, role, e.kind, e.reason, e.detail, e.note, e.newDate, visitorId),
    ),
  ];
  if (jpeg) {
    // Straight after the inserts, so this is the id of the last event: the short or damaged one.
    statements.push(
      db
        .prepare('INSERT INTO event_photos (event_id, visitor_id, jpeg_base64) VALUES (last_insert_rowid(), ?, ?)')
        .bind(visitorId, jpeg),
    );
  }
  if (fillReceived) {
    // A clean arrival means everything on the order came in.
    statements.push(
      db.prepare('UPDATE delivery_lines SET qty_received = qty_expected WHERE delivery_id = ? AND qty_received IS NULL').bind(id),
    );
  }
  const results = await db.batch(statements);
  // The events come straight after the UPDATE on deliveries.
  return results[events.length].meta.last_row_id;
}

/**
 * Works a delivery's columns out again from its events. The log holds
 * everything needed, so undo and the nightly reset don't need a second copy of
 * the data. `counts` picks the events that count; both pieces are constants
 * in this file.
 */
const rebuild = (counts: string, which: string) => {
  const latest = (value: string, kinds: string) =>
    `(SELECT ${value} FROM delivery_events e WHERE e.delivery_id = deliveries.id AND ${counts} AND e.kind IN (${kinds}) ORDER BY e.id DESC LIMIT 1)`;
  return {
    deliveries: `UPDATE deliveries SET
        expected_date = COALESCE(${latest('e.new_date', "'date_changed'")}, original_expected_date),
        confirmed_at = ${latest('e.at', "'confirmed'")},
        arrived_at = ${latest('e.at', "'arrived'")},
        flagged = COALESCE(${latest("e.kind = 'flagged'", "'flagged', 'unflagged'")}, 0),
        is_short = COALESCE(${latest('1', "'short'")}, 0),
        is_damaged = COALESCE(${latest('1', "'damaged'")}, 0)
      WHERE id ${which}`,
    // Received quantities are only filled in on arrival, so without an arrival there are none.
    lines: `UPDATE delivery_lines SET qty_received = NULL
      WHERE delivery_id ${which} AND NOT EXISTS (
        SELECT 1 FROM delivery_events e WHERE e.delivery_id = delivery_lines.delivery_id AND ${counts} AND e.kind = 'arrived'
      )`,
  };
};

const AFTER_UNDO = rebuild('e.undone_by IS NULL', '= ?');
const AFTER_RESET = rebuild('e.is_seed = 1', 'IN (SELECT delivery_id FROM delivery_events WHERE is_seed = 0)');

/** Takes back one action. The original events stay in the history, marked as undone. */
export async function saveUndo(db: D1Database, id: string, range: UndoRange, at: string, role: Role, visitorId: string): Promise<void> {
  await db.batch([
    db
      .prepare("INSERT INTO delivery_events (delivery_id, at, actor_role, kind, visitor_id) VALUES (?, ?, ?, 'undone', ?)")
      .bind(id, at, role, visitorId),
    db
      .prepare("UPDATE delivery_events SET undone_by = last_insert_rowid() WHERE delivery_id = ? AND id BETWEEN ? AND ? AND kind <> 'note'")
      .bind(id, range.from, range.through),
    db.prepare(AFTER_UNDO.deliveries).bind(id),
    db.prepare(AFTER_UNDO.lines).bind(id),
  ]);
}

/**
 * Puts the demo back to its seed data: everything visitors recorded is
 * deleted, and only the deliveries they touched are rebuilt. A fixed number of
 * statements, so it stays inside the free plan's limits however busy the day was.
 */
export async function resetDemo(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(AFTER_RESET.deliveries),
    db.prepare(AFTER_RESET.lines),
    db.prepare('DELETE FROM event_photos WHERE event_id IN (SELECT id FROM delivery_events WHERE is_seed = 0)'),
    db.prepare('DELETE FROM delivery_events WHERE is_seed = 0'),
  ]);
}

/** Deliveries for the scorecard window, with the warehouse time zone and the latest reason for being late. */
export async function listForScorecard(db: D1Database, from: IsoDate, to: IsoDate): Promise<ScoredDelivery[]> {
  const { results } = await db
    .prepare(
      `SELECT ${DELIVERY_COLUMNS}, w.time_zone AS time_zone,
         (SELECT e.reason FROM delivery_events e
           WHERE e.delivery_id = d.id AND e.kind IN ('date_changed', 'arrived')
             AND e.reason IS NOT NULL AND e.undone_by IS NULL
           ORDER BY e.id DESC LIMIT 1) AS late_reason
       FROM deliveries d JOIN warehouses w ON w.id = d.warehouse_id
       WHERE d.original_expected_date BETWEEN ? AND ?`,
    )
    .bind(from, to)
    .all<DeliveryRow & { time_zone: string; late_reason: string | null }>();
  return results.map((row) => ({ ...toRecord(row), timeZone: row.time_zone, lateReason: row.late_reason }));
}
