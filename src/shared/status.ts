import { addDays, daysBetween, localDate, shortDate, type IsoDate } from './dates.ts';
import type { DeliveryRecord, Status, StatusResult } from './types.ts';

/**
 * The status rule, in one place. The Worker uses it to build every
 * response, and the client uses the same constants for the words on the
 * board, so the two can't drift apart.
 *
 * Agreed in discovery (docs/discovery.md, section 7):
 * - Vendors confirm 2 days before the expected date.
 * - Late: not arrived by the end of the expected date, warehouse local time.
 * - At risk: inside the 2-day window without a confirmation, or flagged by a buyer.
 */
export const CONFIRM_DAYS_BEFORE = 2;

export const STATUS_ORDER: Status[] = ['late', 'at_risk', 'on_track', 'arrived'];

export const STATUS_LABELS: Record<Status, string> = {
  late: 'Late',
  at_risk: 'At risk',
  on_track: 'On track',
  arrived: 'Arrived',
};

/** The rule in words, shown on the board so nobody has to guess. */
export const STATUS_RULES: Record<Status, string> = {
  late: 'Not arrived by the end of the expected date.',
  at_risk: `Not confirmed ${CONFIRM_DAYS_BEFORE} days before the expected date, or flagged by a buyer.`,
  on_track: 'Confirmed by the vendor, or not yet due to confirm.',
  arrived: 'Marked arrived at the dock.',
};

/** The last day a vendor can confirm before a delivery counts as at risk. */
export function confirmBy(expectedDate: IsoDate): IsoDate {
  return addDays(expectedDate, -CONFIRM_DAYS_BEFORE);
}

type StatusInput = Pick<DeliveryRecord, 'expectedDate' | 'confirmedAt' | 'arrivedAt' | 'flagged' | 'short' | 'damaged'>;

export function deriveStatus(d: StatusInput, now: Date, timeZone: string): StatusResult {
  if (d.arrivedAt) {
    const issues = [d.short && 'short', d.damaged && 'damaged'].filter(Boolean).join(' and ');
    const day = shortDate(localDate(d.arrivedAt, timeZone));
    return { status: 'arrived', reason: issues ? `Arrived ${day}, ${issues}` : `Arrived ${day}` };
  }

  const today = localDate(now, timeZone);
  const daysLeft = daysBetween(today, d.expectedDate);

  if (daysLeft < 0) {
    return { status: 'late', reason: `Expected ${shortDate(d.expectedDate)}, not arrived` };
  }
  if (d.flagged) {
    return { status: 'at_risk', reason: 'Flagged by a buyer' };
  }
  if (!d.confirmedAt && daysLeft <= CONFIRM_DAYS_BEFORE) {
    return { status: 'at_risk', reason: `Not confirmed ${CONFIRM_DAYS_BEFORE} days before expected date` };
  }
  if (d.confirmedAt) {
    return { status: 'on_track', reason: 'Confirmed by vendor' };
  }
  return { status: 'on_track', reason: `Confirmation due by ${shortDate(confirmBy(d.expectedDate))}` };
}

/**
 * On time means arrived by the end of the date the vendor first promised,
 * in warehouse local time. A later date change records why, but it does not
 * move the target (see docs/design-notes.md).
 */
export function arrivedOnTime(d: Pick<DeliveryRecord, 'arrivedAt' | 'originalExpectedDate'>, timeZone: string): boolean {
  if (!d.arrivedAt) return false;
  return localDate(d.arrivedAt, timeZone) <= d.originalExpectedDate;
}
