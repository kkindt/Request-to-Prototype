import { describe, expect, it } from 'vitest';
import { buildScorecard, percent, rate, type ScoredDelivery } from './scorecard.ts';

const TZ = 'America/Chicago';
const vendors = [
  { id: 'a', name: 'Vendor A', category: 'Dairy' },
  { id: 'b', name: 'Vendor B', category: 'Paper' },
];

let n = 0;
function delivery(vendorId: string, expected: string, arrived: string | null, extra: Partial<ScoredDelivery> = {}): ScoredDelivery {
  return {
    id: `d${n++}`,
    vendorId,
    warehouseId: 'w',
    poNumber: 'PO',
    expectedDate: expected,
    originalExpectedDate: expected,
    confirmedAt: null,
    arrivedAt: arrived,
    flagged: false,
    short: false,
    damaged: false,
    timeZone: TZ,
    lateReason: null,
    ...extra,
  };
}
// Midday local on a date, as an instant.
const noon = (date: string) => `${date}T18:00:00Z`;

describe('buildScorecard', () => {
  it('weights by deliveries instead of averaging weekly rates', () => {
    // Week 1: 1 of 1 on time (100%). Week 2: 1 of 4 on time (25%).
    // Averaged weeks would say 62.5%. Weighted is 2 of 5 = 40%.
    const today = '2026-12-17';
    const data = [
      delivery('a', '2026-12-04', noon('2026-12-04')),
      delivery('a', '2026-12-11', noon('2026-12-11')),
      delivery('a', '2026-12-11', noon('2026-12-12')),
      delivery('a', '2026-12-12', noon('2026-12-14')),
      delivery('a', '2026-12-13', noon('2026-12-15')),
    ];
    const card = buildScorecard(data, vendors, today, 2);
    const a = card.vendors.find((v) => v.vendor.id === 'a')!;
    expect(a.onTime).toEqual({ hits: 2, total: 5 });
    expect(rate(a.onTime)).toBeCloseTo(0.4);
    expect(card.overall.onTime).toEqual({ hits: 2, total: 5 });
  });

  it('keeps short and damaged out of on-time, and counts them in in-full and quality', () => {
    const data = [
      delivery('a', '2026-12-10', noon('2026-12-10'), { short: true }),
      delivery('a', '2026-12-11', noon('2026-12-11'), { damaged: true }),
      delivery('a', '2026-12-12', noon('2026-12-12')),
    ];
    const a = buildScorecard(data, vendors, '2026-12-17').vendors[0];
    expect(a.onTime).toEqual({ hits: 3, total: 3 });
    expect(a.inFull).toEqual({ hits: 2, total: 3 });
    expect(a.quality).toEqual({ hits: 2, total: 3 });
  });

  it('measures on time against the original date, not a changed one', () => {
    const moved = delivery('a', '2026-12-12', noon('2026-12-12'), { originalExpectedDate: '2026-12-10', lateReason: 'vendor_delay' });
    const a = buildScorecard([moved], vendors, '2026-12-17').vendors[0];
    expect(a.onTime).toEqual({ hits: 0, total: 1 });
    expect(a.topLateReason).toBe('Vendor delay');
  });

  it('counts a past-due missing delivery as late, but not in in-full or quality', () => {
    const missing = delivery('b', '2026-12-15', null);
    const b = buildScorecard([missing], vendors, '2026-12-17').vendors[1];
    expect(b.onTime).toEqual({ hits: 0, total: 1 });
    expect(b.inFull.total).toBe(0);
    expect(b.topLateReason).toBe('No reason logged');
  });

  it('leaves out deliveries that are not due yet or are outside the window', () => {
    const data = [delivery('a', '2026-12-17', null), delivery('a', '2026-12-20', null), delivery('a', '2026-10-01', noon('2026-10-01'))];
    const card = buildScorecard(data, vendors, '2026-12-17');
    expect(card.overall.deliveries).toBe(0);
    expect(percent(card.vendors[0].onTime)).toBe('–');
  });

  it('sorts late reasons by count and splits on-time by week', () => {
    const data = [
      delivery('a', '2026-12-14', noon('2026-12-16'), { lateReason: 'carrier_delay' }),
      delivery('a', '2026-12-15', noon('2026-12-16'), { lateReason: 'vendor_delay' }),
      delivery('a', '2026-12-15', noon('2026-12-17'), { lateReason: 'vendor_delay' }),
    ];
    const card = buildScorecard(data, vendors, '2026-12-17', 2);
    expect(card.vendors[0].lateReasons).toEqual([
      { reason: 'Vendor delay', count: 2 },
      { reason: 'Carrier delay', count: 1 },
    ]);
    expect(card.from).toBe('2026-12-04');
    expect(card.byWeek.map((w) => w.weekStart)).toEqual(['2026-12-04', '2026-12-11']);
    expect(card.byWeek[1].onTime).toEqual({ hits: 0, total: 3 });
  });
});
