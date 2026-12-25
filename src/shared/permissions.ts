import type { EventKind, Role } from './types.ts';

/**
 * Same Decision shape as the Project 2 library (allow, hide, explain).
 * This file is shared: the Worker enforces it on every write and every
 * read it shapes, and the client uses it only to decide what to draw.
 */
export type Decision =
  | { allowed: true }
  | { allowed: false; mode: 'hide' }
  | { allowed: false; mode: 'explain'; reason: string };

const allow = (): Decision => ({ allowed: true });
const hide = (): Decision => ({ allowed: false, mode: 'hide' });
const explain = (reason: string): Decision => ({ allowed: false, mode: 'explain', reason });

/** Event kinds a person can record directly. 'created' comes from the system, 'undone' from taking one of these back. */
export type ActionKind = Exclude<EventKind, 'created' | 'undone'>;

const DOCK = 'Receiving leads record this at the dock.';
const BUYER = 'Buyers record this when a vendor calls.';

const actionPolicy: Record<ActionKind, (role: Role) => Decision> = {
  arrived: (role) => (role === 'receiving' ? allow() : explain(DOCK)),
  short: (role) => (role === 'receiving' ? allow() : explain(DOCK)),
  damaged: (role) => (role === 'receiving' ? allow() : explain(DOCK)),
  confirmed: (role) => (role === 'buyer' ? allow() : explain(BUYER)),
  date_changed: (role) => (role === 'buyer' ? allow() : explain(BUYER)),
  flagged: (role) => (role === 'buyer' ? allow() : explain(BUYER)),
  unflagged: (role) => (role === 'buyer' ? allow() : explain(BUYER)),
  note: () => allow(),
};

export function canRecord(role: Role, kind: ActionKind): Decision {
  return actionPolicy[kind](role);
}

/** The scorecard is for people who manage vendors, not the dock. */
export function canViewScorecard(role: Role): Decision {
  return role === 'receiving' ? hide() : allow();
}

/** Vendor contact details are shaped out of the data for receiving leads. */
export function canViewVendorContact(role: Role): boolean {
  return role !== 'receiving';
}

export function isRole(value: unknown): value is Role {
  return value === 'receiving' || value === 'buyer' || value === 'manager';
}
