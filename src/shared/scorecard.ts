import { addDays, daysBetween, type IsoDate } from './dates.ts';
import { reasonLabel } from './reasons.ts';
import { arrivedOnTime } from './status.ts';
import type { DeliveryRecord, RateCell, ScorecardResponse, Vendor, VendorScore } from './types.ts';

export interface ScoredDelivery extends DeliveryRecord {
  timeZone: string;
  /** Latest reason recorded for being late: from a date change, or from the dock on arrival. */
  lateReason: string | null;
}

const NO_REASON = 'No reason logged';

/** A rate as a number from 0 to 1, or null when nothing was measured. */
export function rate(cell: RateCell): number | null {
  return cell.total === 0 ? null : cell.hits / cell.total;
}

export function percent(cell: RateCell): string {
  const r = rate(cell);
  return r === null ? '–' : `${Math.round(r * 100)}%`;
}

function emptyScore() {
  return {
    deliveries: 0,
    onTime: { hits: 0, total: 0 },
    inFull: { hits: 0, total: 0 },
    quality: { hits: 0, total: 0 },
    lateReasons: new Map<string, number>(),
  };
}
type Acc = ReturnType<typeof emptyScore>;

function add(acc: Acc, d: ScoredDelivery, today: IsoDate) {
  const arrived = Boolean(d.arrivedAt);
  const overdue = !arrived && d.originalExpectedDate < today;
  // Only deliveries with an outcome count: arrived, or past due and still missing.
  if (!arrived && !overdue) return false;
  acc.deliveries += 1;
  acc.onTime.total += 1;
  const onTime = arrivedOnTime(d, d.timeZone);
  if (onTime) acc.onTime.hits += 1;
  else {
    const reason = reasonLabel(d.lateReason) ?? NO_REASON;
    acc.lateReasons.set(reason, (acc.lateReasons.get(reason) ?? 0) + 1);
  }
  // In-full and quality only apply once something has arrived to check.
  if (arrived) {
    acc.inFull.total += 1;
    if (!d.short) acc.inFull.hits += 1;
    acc.quality.total += 1;
    if (!d.damaged) acc.quality.hits += 1;
  }
  return true;
}

function sortedReasons(map: Map<string, number>) {
  return [...map.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}

/**
 * Vendor scorecard over the last `weeks` weeks ending on `today`.
 * Every rate is hits over total across all deliveries in the window, so a
 * busy week counts for more than a quiet one. Weekly percentages are never
 * averaged (the same rule as Project 1).
 */
/** First day of a window of `weeks` weeks that ends on `today`. */
export function windowStart(today: IsoDate, weeks: number): IsoDate {
  return addDays(today, -7 * weeks + 1);
}

export function buildScorecard(
  deliveries: ScoredDelivery[],
  vendors: Vendor[],
  today: IsoDate,
  weeks = 8,
): ScorecardResponse {
  const from = windowStart(today, weeks);
  const inWindow = deliveries.filter((d) => d.originalExpectedDate >= from && d.originalExpectedDate <= today);

  const byVendor = new Map<string, Acc>();
  const overall = emptyScore();
  const weekly = Array.from({ length: weeks }, () => ({ hits: 0, total: 0 }));

  for (const d of inWindow) {
    const acc = byVendor.get(d.vendorId) ?? emptyScore();
    byVendor.set(d.vendorId, acc);
    if (!add(acc, d, today)) continue;
    add(overall, d, today);
    const week = Math.floor(daysBetween(from, d.originalExpectedDate) / 7);
    weekly[week].total += 1;
    if (arrivedOnTime(d, d.timeZone)) weekly[week].hits += 1;
  }

  const scores: VendorScore[] = vendors.map((vendor) => {
    const acc = byVendor.get(vendor.id) ?? emptyScore();
    const lateReasons = sortedReasons(acc.lateReasons);
    return {
      vendor,
      deliveries: acc.deliveries,
      onTime: acc.onTime,
      inFull: acc.inFull,
      quality: acc.quality,
      lateReasons,
      topLateReason: lateReasons[0]?.reason ?? null,
    };
  });

  return {
    from,
    to: today,
    weeks,
    vendors: scores,
    overall: {
      deliveries: overall.deliveries,
      onTime: overall.onTime,
      inFull: overall.inFull,
      quality: overall.quality,
      lateReasons: sortedReasons(overall.lateReasons),
    },
    byWeek: weekly.map((onTime, i) => ({ weekStart: addDays(from, i * 7), onTime })),
  };
}

