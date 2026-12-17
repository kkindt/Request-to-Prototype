import { toCsv } from '../shared/csv.ts';
import { rate } from '../shared/scorecard.ts';
import type { RateCell, ScorecardResponse } from '../shared/types.ts';

const pct = (cell: RateCell) => {
  const r = rate(cell);
  return r === null ? '' : (r * 100).toFixed(1);
};

export function scorecardCsv(data: ScorecardResponse): string {
  const header = [
    'Vendor',
    'Category',
    'Deliveries',
    'On-time %',
    'On time',
    'In-full %',
    'In full',
    'Quality %',
    'No damage',
    'Top late reason',
  ];
  const rows = data.vendors.map((v) => [
    v.vendor.name,
    v.vendor.category,
    v.deliveries,
    pct(v.onTime),
    `${v.onTime.hits}/${v.onTime.total}`,
    pct(v.inFull),
    `${v.inFull.hits}/${v.inFull.total}`,
    pct(v.quality),
    `${v.quality.hits}/${v.quality.total}`,
    v.topLateReason ?? '',
  ]);
  const o = data.overall;
  rows.push([
    'All vendors',
    '',
    o.deliveries,
    pct(o.onTime),
    `${o.onTime.hits}/${o.onTime.total}`,
    pct(o.inFull),
    `${o.inFull.hits}/${o.inFull.total}`,
    pct(o.quality),
    `${o.quality.hits}/${o.quality.total}`,
    o.lateReasons[0]?.reason ?? '',
  ]);
  return toCsv(header, rows);
}
