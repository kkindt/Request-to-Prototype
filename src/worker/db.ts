import { addDays, zonedInstant, type IsoDate } from '../shared/dates.ts';
import type { ScoredDelivery } from '../shared/scorecard.ts';
import type { DeliveryEvent, DeliveryLine, DeliveryRecord, PhotoResponse, Role, Vendor, Warehouse } from '../shared/types.ts';
import type { EventRow } from './events.ts';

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
}

/**
 * Deliveries for the board: everything expected on `date`, plus anything
 * from the 7 days before it that is still missing or arrived on `date`.
 */
export async function listBoard(
  db: D1Database,
  warehouse: Warehouse,
  date: IsoDate,
  withContact: boolean,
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
        `SELECT ${DELIVERY_COLUMNS}, v.name AS v_name, v.category AS v_category, v.contact AS v_contact
         FROM deliveries d JOIN vendors v ON v.id = d.vendor_id
         WHERE ${where}
         ORDER BY d.expected_date, v.name`,
      )
      .bind(...params),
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

  return (deliveries.results as (DeliveryRow & { v_name: string; v_category: string; v_contact: string })[]).map((row) => ({
    record: toRecord(row),
    vendor: toVendor({ id: row.vendor_id, name: row.v_name, category: row.v_category, contact: row.v_contact }, withContact),
    lines: linesById.get(row.id) ?? [],
  }));
}

export async function getDeliveryRecord(db: D1Database, id: string): Promise<DeliveryRecord | null> {
  const row = await db.prepare(`SELECT ${DELIVERY_COLUMNS} FROM deliveries d WHERE d.id = ?`).bind(id).first<DeliveryRow>();
  return row ? toRecord(row) : null;
}

export async function getDelivery(db: D1Database, id: string, withContact: boolean, visitorId: string | null) {
  const record = await getDeliveryRecord(db, id);
  if (!record) return null;
  const [vendor, warehouse, lines, events] = await db.batch([
    db.prepare('SELECT id, name, category, contact FROM vendors WHERE id = ?').bind(record.vendorId),
    db.prepare('SELECT id, name, city, time_zone AS timeZone FROM warehouses WHERE id = ?').bind(record.warehouseId),
    db
      .prepare(
        'SELECT item, qty_expected AS qtyExpected, qty_received AS qtyReceived FROM delivery_lines WHERE delivery_id = ? ORDER BY line_no',
      )
      .bind(id),
    db
      .prepare(
        `SELECT e.id, e.at, e.actor_role AS actorRole, e.kind, e.reason, e.detail,
           CASE WHEN p.event_id IS NULL THEN NULL WHEN p.visitor_id = ? THEN 'visible' ELSE 'hidden' END AS photo
         FROM delivery_events e LEFT JOIN event_photos p ON p.event_id = e.id
         WHERE e.delivery_id = ? ORDER BY e.at, e.id`,
      )
      .bind(visitorId, id),
  ]);
  return {
    record,
    vendor: toVendor(vendor.results[0] as VendorRow, withContact),
    warehouse: warehouse.results[0] as Warehouse,
    lines: lines.results as DeliveryLine[],
    events: events.results as DeliveryEvent[],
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

/** Writes the events, the photo if there is one, and the updated projection together, in one batch. */
export async function saveEvents(
  db: D1Database,
  id: string,
  next: DeliveryRecord,
  events: EventRow[],
  role: Role,
  fillReceived: boolean,
  photo: { jpeg: string; visitorId: string } | null,
): Promise<void> {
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
        .prepare('INSERT INTO delivery_events (delivery_id, at, actor_role, kind, reason, detail) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(id, e.at, role, e.kind, e.reason, e.detail),
    ),
  ];
  if (photo) {
    // Straight after the inserts, so this is the id of the last event: the short or damaged one.
    statements.push(
      db
        .prepare('INSERT INTO event_photos (event_id, visitor_id, jpeg_base64) VALUES (last_insert_rowid(), ?, ?)')
        .bind(photo.visitorId, photo.jpeg),
    );
  }
  if (fillReceived) {
    // A clean arrival means everything on the order came in.
    statements.push(
      db.prepare('UPDATE delivery_lines SET qty_received = qty_expected WHERE delivery_id = ? AND qty_received IS NULL').bind(id),
    );
  }
  await db.batch(statements);
}

/** Deliveries for the scorecard window, with the warehouse time zone and the latest date-change reason. */
export async function listForScorecard(db: D1Database, from: IsoDate, to: IsoDate): Promise<ScoredDelivery[]> {
  const { results } = await db
    .prepare(
      `SELECT ${DELIVERY_COLUMNS}, w.time_zone AS time_zone,
         (SELECT e.reason FROM delivery_events e
           WHERE e.delivery_id = d.id AND e.kind = 'date_changed'
           ORDER BY e.at DESC, e.id DESC LIMIT 1) AS late_reason
       FROM deliveries d JOIN warehouses w ON w.id = d.warehouse_id
       WHERE d.original_expected_date BETWEEN ? AND ?`,
    )
    .bind(from, to)
    .all<DeliveryRow & { time_zone: string; late_reason: string | null }>();
  return results.map((row) => ({ ...toRecord(row), timeZone: row.time_zone, lateReason: row.late_reason }));
}
