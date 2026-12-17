-- Schema for the delivery tracker. Status is not stored: it is derived from
-- these facts by src/shared/status.ts. Every change is written to
-- delivery_events, and the columns on deliveries are a projection of those
-- events, updated in the same batch.

CREATE TABLE warehouses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  time_zone TEXT NOT NULL
);

CREATE TABLE vendors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  contact TEXT NOT NULL
);

CREATE TABLE deliveries (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  po_number TEXT NOT NULL,
  expected_date TEXT NOT NULL,          -- YYYY-MM-DD, warehouse local
  original_expected_date TEXT NOT NULL, -- the first promised date; on-time is measured against it
  confirmed_at TEXT,                    -- ISO instant, UTC
  arrived_at TEXT,                      -- ISO instant, UTC
  flagged INTEGER NOT NULL DEFAULT 0,
  is_short INTEGER NOT NULL DEFAULT 0,
  is_damaged INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX deliveries_board ON deliveries (warehouse_id, expected_date);
CREATE INDEX deliveries_original ON deliveries (original_expected_date);

CREATE TABLE delivery_lines (
  delivery_id TEXT NOT NULL REFERENCES deliveries(id),
  line_no INTEGER NOT NULL,
  item TEXT NOT NULL,
  qty_expected INTEGER NOT NULL,
  qty_received INTEGER,
  PRIMARY KEY (delivery_id, line_no)
);

CREATE TABLE delivery_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  delivery_id TEXT NOT NULL REFERENCES deliveries(id),
  at TEXT NOT NULL,          -- ISO instant, UTC
  actor_role TEXT NOT NULL,  -- receiving | buyer | manager | system
  kind TEXT NOT NULL,        -- created | confirmed | date_changed | arrived | short | damaged | flagged | unflagged | note
  reason TEXT,               -- reason code from src/shared/reasons.ts
  detail TEXT                -- free text note, or "from -> to" for a date change
);
CREATE INDEX delivery_events_delivery ON delivery_events (delivery_id, at);
