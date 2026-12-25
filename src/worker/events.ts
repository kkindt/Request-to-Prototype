import { shortDate, type IsoDate, type IsoInstant } from '../shared/dates.ts';
import type { EventBody } from '../shared/schemas.ts';
import { canRecord } from '../shared/permissions.ts';
import type { DeliveryEvent, DeliveryRecord, EventKind, Role } from '../shared/types.ts';

export interface EventRow {
  at: IsoInstant;
  kind: EventKind;
  reason: string | null;
  /** Written by the app, so anyone may see it. */
  detail: string | null;
  /** Typed by the visitor, so only their browser gets it back. */
  note: string | null;
  newDate: IsoDate | null;
}

export type Plan =
  | { ok: true; next: DeliveryRecord; events: EventRow[]; fillReceived: boolean }
  | { ok: false; error: string };

const fail = (error: string): Plan => ({ ok: false, error });

/**
 * Turns a request into the events to record and the new projection.
 * Pure, so the rules about what can follow what are tested without a database.
 * `today` is the date at the warehouse.
 */
export function planEvent(current: DeliveryRecord, body: EventBody, at: IsoInstant, today: IsoDate): Plan {
  const next = { ...current };
  const events: EventRow[] = [];
  const push = (kind: EventKind, row: Partial<EventRow> = {}) =>
    events.push({ reason: null, detail: null, newDate: null, ...row, at, kind, note: row.note || null });
  const late = !current.arrivedAt && today > current.expectedDate;
  if ('lateReason' in body && body.lateReason && !late) return fail('This delivery is not late, so it needs no late reason.');

  switch (body.kind) {
    case 'arrived':
      if (current.arrivedAt) return fail('This delivery is already marked arrived.');
      next.arrivedAt = at;
      push('arrived', { reason: body.lateReason ?? null });
      return { ok: true, next, events, fillReceived: true };

    case 'short':
    case 'damaged': {
      const flag = body.kind === 'short' ? 'short' : 'damaged';
      if (current[flag]) return fail(`This delivery is already marked ${flag}.`);
      if (!current.arrivedAt) {
        // Marking short or damaged happens at the dock, so it means the truck is here.
        next.arrivedAt = at;
        push('arrived', { reason: body.lateReason ?? null });
      }
      next[flag] = true;
      push(body.kind, { reason: body.reason, note: body.note });
      return { ok: true, next, events, fillReceived: false };
    }

    case 'confirmed':
      if (current.arrivedAt) return fail('This delivery has already arrived.');
      if (current.confirmedAt) return fail('The vendor has already confirmed this delivery.');
      next.confirmedAt = at;
      push('confirmed');
      return { ok: true, next, events, fillReceived: false };

    case 'date_changed':
      if (current.arrivedAt) return fail('This delivery has already arrived.');
      if (body.newDate === current.expectedDate) return fail('That is already the expected date.');
      if (body.newDate < today) return fail('That date has passed. Pick today or later.');
      next.expectedDate = body.newDate;
      push('date_changed', {
        reason: body.reason,
        detail: `${shortDate(current.expectedDate)} → ${shortDate(body.newDate)}`,
        newDate: body.newDate,
        note: body.note,
      });
      return { ok: true, next, events, fillReceived: false };

    case 'flagged':
      if (current.arrivedAt) return fail('This delivery has already arrived.');
      if (current.flagged) return fail('This delivery is already flagged.');
      next.flagged = true;
      push('flagged', { note: body.note });
      return { ok: true, next, events, fillReceived: false };

    case 'unflagged':
      if (!current.flagged) return fail('This delivery is not flagged.');
      next.flagged = false;
      push('unflagged');
      return { ok: true, next, events, fillReceived: false };

    case 'note':
      push('note', { note: body.note });
      return { ok: true, next, events, fillReceived: false };
  }
}

export interface UndoRange {
  /** First and last event of the action, which is one event or two (arrived and short in one tap). */
  from: number;
  through: number;
}

/**
 * The last change on a delivery, if this browser made it and this role could
 * make it again. Only the last one: undoing an older change could contradict
 * what was recorded after it. Notes don't change the delivery, so they don't
 * get in the way.
 */
export function lastUndoable(
  history: Pick<DeliveryEvent, 'id' | 'at' | 'kind' | 'undoneBy' | 'mine'>[],
  role: Role,
): UndoRange | null {
  const changes = history.filter((e) => e.kind !== 'note').sort((a, b) => a.id - b.id);
  const last = changes.at(-1);
  if (!last || !last.mine || last.undoneBy !== null || last.kind === 'created' || last.kind === 'undone') return null;
  if (!canRecord(role, last.kind).allowed) return null;
  const before = changes.at(-2);
  const together =
    (last.kind === 'short' || last.kind === 'damaged') && before?.kind === 'arrived' && before.mine && before.at === last.at;
  return { from: together ? before.id : last.id, through: last.id };
}
