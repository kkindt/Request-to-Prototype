import { shortDate, type IsoInstant } from '../shared/dates.ts';
import type { EventBody } from '../shared/schemas.ts';
import type { DeliveryRecord, EventKind } from '../shared/types.ts';

export interface EventRow {
  at: IsoInstant;
  kind: EventKind;
  reason: string | null;
  detail: string | null;
}

export type Plan =
  | { ok: true; next: DeliveryRecord; events: EventRow[]; fillReceived: boolean }
  | { ok: false; error: string };

const fail = (error: string): Plan => ({ ok: false, error });

/**
 * Turns a request into the events to record and the new projection.
 * Pure, so the rules about what can follow what are tested without a database.
 */
export function planEvent(current: DeliveryRecord, body: EventBody, at: IsoInstant): Plan {
  const next = { ...current };
  const events: EventRow[] = [];
  const push = (kind: EventKind, reason: string | null = null, detail: string | null = null) =>
    events.push({ at, kind, reason, detail: detail || null });

  switch (body.kind) {
    case 'arrived':
      if (current.arrivedAt) return fail('This delivery is already marked arrived.');
      next.arrivedAt = at;
      push('arrived');
      return { ok: true, next, events, fillReceived: true };

    case 'short':
    case 'damaged': {
      const flag = body.kind === 'short' ? 'short' : 'damaged';
      if (current[flag]) return fail(`This delivery is already marked ${flag}.`);
      if (!current.arrivedAt) {
        // Marking short or damaged happens at the dock, so it means the truck is here.
        next.arrivedAt = at;
        push('arrived');
      }
      next[flag] = true;
      push(body.kind, body.reason, body.note);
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
      next.expectedDate = body.newDate;
      push(
        'date_changed',
        body.reason,
        `${shortDate(current.expectedDate)} → ${shortDate(body.newDate)}${body.note ? `. ${body.note}` : ''}`,
      );
      return { ok: true, next, events, fillReceived: false };

    case 'flagged':
      if (current.arrivedAt) return fail('This delivery has already arrived.');
      if (current.flagged) return fail('This delivery is already flagged.');
      next.flagged = true;
      push('flagged', null, body.note);
      return { ok: true, next, events, fillReceived: false };

    case 'unflagged':
      if (!current.flagged) return fail('This delivery is not flagged.');
      next.flagged = false;
      push('unflagged');
      return { ok: true, next, events, fillReceived: false };

    case 'note':
      push('note', null, body.note);
      return { ok: true, next, events, fillReceived: false };
  }
}
