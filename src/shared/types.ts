import type { IsoDate, IsoInstant } from './dates.ts';

export const ROLES = ['receiving', 'buyer', 'manager'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  receiving: 'Receiving lead',
  buyer: 'Buyer',
  manager: 'Operations manager',
};

export interface Warehouse {
  id: string;
  name: string;
  city: string;
  timeZone: string;
}

export interface Vendor {
  id: string;
  name: string;
  category: string;
  /** Hidden from receiving leads; the API leaves it out for them. */
  contact?: string;
}

export interface DeliveryLine {
  item: string;
  qtyExpected: number;
  qtyReceived: number | null;
}

export const EVENT_KINDS = [
  'created',
  'confirmed',
  'date_changed',
  'arrived',
  'short',
  'damaged',
  'flagged',
  'unflagged',
  'note',
  'undone',
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export interface DeliveryEvent {
  id: number;
  at: IsoInstant;
  actorRole: Role | 'system';
  kind: EventKind;
  reason: string | null;
  /** True when this browser recorded it. */
  mine: boolean;
  /** Text written by the app or the demo data. Everyone sees it. */
  detail: string | null;
  /** Text a visitor typed. Null for every browser but the one that typed it. */
  note: string | null;
  /** True when there is a note, but another browser typed it. */
  noteHidden: boolean;
  /** Id of the 'undone' event that took this one back, if any. */
  undoneBy: number | null;
  /** 'hidden' means there is a photo, but another browser added it (see docs/design-notes.md). */
  photo: 'visible' | 'hidden' | null;
}

export interface PhotoResponse {
  /** JPEG bytes as base64. */
  jpeg: string;
}

/** The stored facts about a delivery. Status is never stored; see status.ts. */
export interface DeliveryRecord {
  id: string;
  vendorId: string;
  warehouseId: string;
  poNumber: string;
  expectedDate: IsoDate;
  originalExpectedDate: IsoDate;
  confirmedAt: IsoInstant | null;
  arrivedAt: IsoInstant | null;
  flagged: boolean;
  short: boolean;
  damaged: boolean;
}

export type Status = 'late' | 'at_risk' | 'on_track' | 'arrived';

export interface StatusResult {
  status: Status;
  /** The reason in plain words, shown next to the status. */
  reason: string;
}

export interface DeliverySummary extends DeliveryRecord, StatusResult {
  vendor: Vendor;
  itemsSummary: string;
  /** What the buyer heard, while the delivery is flagged. Null if another browser typed it. */
  flagNote: string | null;
}

export interface DeliveryDetail extends DeliverySummary {
  warehouse: Warehouse;
  lines: DeliveryLine[];
  events: DeliveryEvent[];
  today: IsoDate;
  /** The event this browser and role can undo now, if any. */
  undo: number | null;
}

/** The answer to a recorded event. `undo` is the id to send to take it back; null when it can't be undone. */
export interface RecordResponse {
  ok: true;
  kinds: EventKind[];
  undo: number | null;
}

export interface BoardResponse {
  warehouse: Warehouse;
  date: IsoDate;
  today: IsoDate;
  deliveries: DeliverySummary[];
}

export interface MetaResponse {
  today: IsoDate;
  warehouses: Warehouse[];
}

export interface RateCell {
  /** Deliveries that meet the measure. */
  hits: number;
  /** Deliveries the measure applies to. */
  total: number;
}

export interface VendorScore {
  vendor: Vendor;
  deliveries: number;
  onTime: RateCell;
  inFull: RateCell;
  quality: RateCell;
  topLateReason: string | null;
  lateReasons: { reason: string; count: number }[];
}

export interface ScorecardResponse {
  from: IsoDate;
  to: IsoDate;
  weeks: number;
  vendors: VendorScore[];
  overall: Omit<VendorScore, 'vendor' | 'topLateReason'>;
  byWeek: { weekStart: IsoDate; onTime: RateCell }[];
}
