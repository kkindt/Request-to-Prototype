/**
 * Seed data generator. Everything here is invented: vendors, places, items
 * and people. A fixed seed makes the output the same on every run, so the
 * migration it writes is reviewable and the demo is repeatable.
 *
 * Kristopher will outline the synthetic data he wants later (vendor mix,
 * how often deliveries run late, typical reasons). Until then this stays
 * minimal and obviously made up.
 */
import { addDays, shortDate, zonedInstant, type IsoDate } from '../src/shared/dates.ts';
import { DAMAGED_REASONS, DATE_CHANGE_REASONS, type ShortReason } from '../src/shared/reasons.ts';
import type { DeliveryRecord, Warehouse } from '../src/shared/types.ts';

export const SEED = 20261217;
export const DEMO_TODAY: IsoDate = '2026-12-17';
const PAST_DAYS = 56;
const FUTURE_DAYS = 10;

export const WAREHOUSES: Warehouse[] = [
  { id: 'wh-alder', name: 'Alder Park DC', city: 'Alder Park', timeZone: 'America/Chicago' },
  { id: 'wh-brindle', name: 'Brindle Junction DC', city: 'Brindle Junction', timeZone: 'America/New_York' },
  { id: 'wh-wexmoor', name: 'Wexmoor DC', city: 'Wexmoor', timeZone: 'America/Denver' },
];

interface VendorSeed {
  id: string;
  name: string;
  category: string;
  contact: string;
  onTime: number;
  short: number;
  damaged: number;
  confirms: number;
  items: string[];
}

const v = (
  id: string,
  name: string,
  category: string,
  onTime: number,
  short: number,
  damaged: number,
  confirms: number,
  items: string[],
): VendorSeed => ({
  id,
  name,
  category,
  contact: `orders@${id.slice(2)}.example`,
  onTime,
  short,
  damaged,
  confirms,
  items,
});

export const VENDORS: VendorSeed[] = [
  v('v-hollowmere', 'Hollowmere Dairy', 'Dairy', 0.93, 0.04, 0.02, 0.9, ['Whole milk, 4 gal case', 'Heavy cream, 1 qt', 'Butter, 1 lb block']),
  v('v-quillfeather', 'Quillfeather Packaging', 'Packaging', 0.78, 0.08, 0.03, 0.7, ['Shipping cartons, medium', 'Stretch wrap roll', 'Label stock']),
  v('v-brightfield', 'Brightfield Grains', 'Dry goods', 0.9, 0.03, 0.02, 0.85, ['Rolled oats, 50 lb', 'Flour, 50 lb', 'Rice, 25 lb']),
  v('v-tansy', 'Tansy Creek Produce', 'Produce', 0.72, 0.1, 0.07, 0.6, ['Apples, case', 'Carrots, 25 lb', 'Romaine, case']),
  v('v-ironleaf', 'Ironleaf Spice Co.', 'Spices', 0.95, 0.02, 0.01, 0.95, ['Black pepper, 5 lb', 'Cinnamon, 5 lb', 'Vanilla extract, 1 gal']),
  v('v-marrowby', 'Marrowby Meats', 'Meat', 0.85, 0.05, 0.04, 0.8, ['Chicken thighs, 40 lb', 'Ground beef, 20 lb', 'Bacon, 15 lb']),
  v('v-pebblestone', 'Pebblestone Paper Goods', 'Paper', 0.88, 0.06, 0.01, 0.75, ['Napkins, case', 'Paper towels, case', 'Cups, 16 oz sleeve']),
  v('v-larkspur', 'Larkspur Sugar Co.', 'Sweeteners', 0.8, 0.03, 0.02, 0.7, ['Cane sugar, 50 lb', 'Corn syrup, 5 gal', 'Honey, 1 gal']),
  v('v-fennick', 'Fennick Bottling', 'Beverages', 0.83, 0.05, 0.05, 0.75, ['Sparkling water, case', 'Lemonade, case', 'Cold brew, case']),
  v('v-oxbow', 'Oxbow Frozen Foods', 'Frozen', 0.75, 0.06, 0.08, 0.65, ['Frozen peas, case', 'Frozen berries, case', 'Waffles, case']),
  v('v-wickham', 'Wickham Cleaning Supply', 'Cleaning', 0.92, 0.04, 0.01, 0.85, ['Sanitizer, 1 gal', 'Floor cleaner, 5 gal', 'Gloves, case']),
  v('v-saltmarsh', 'Saltmarsh Seafood', 'Seafood', 0.7, 0.07, 0.06, 0.6, ['Cod fillets, 10 lb', 'Shrimp, 5 lb', 'Salmon sides, 10 lb']),
];

/** mulberry32: a small, fast, repeatable random number generator. */
/**
 * The short reasons that existed when the seed was first applied. The deployed
 * database already holds that seed, so reasons added later stay out of it.
 */
const SEED_SHORT_REASONS: ShortReason[] = ['vendor_short', 'missing_on_truck', 'wrong_item'];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SeedEvent {
  at: string;
  actorRole: 'receiving' | 'buyer' | 'system';
  kind: string;
  reason: string | null;
  detail: string | null;
}

export interface SeedDelivery extends DeliveryRecord {
  lines: { item: string; qtyExpected: number; qtyReceived: number | null }[];
  events: SeedEvent[];
}

export interface SeedData {
  warehouses: Warehouse[];
  vendors: Omit<VendorSeed, 'onTime' | 'short' | 'damaged' | 'confirms' | 'items'>[];
  deliveries: SeedDelivery[];
}

type Scenario = 'random' | 'late' | 'at_risk_unconfirmed' | 'at_risk_flagged' | 'on_track' | 'arrived' | 'arrived_short';

export function generate(seed = SEED, today: IsoDate = DEMO_TODAY): SeedData {
  const random = rng(seed);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const chance = (p: number) => random() < p;
  const weighted = <T extends string>(pairs: [T, number][]): T => {
    let r = random();
    for (const [value, weight] of pairs) {
      if ((r -= weight) < 0) return value;
    }
    return pairs[pairs.length - 1][0];
  };

  const deliveries: SeedDelivery[] = [];
  let po = 40100;

  function makeDelivery(vendor: VendorSeed, warehouse: Warehouse, expected: IsoDate, scenario: Scenario) {
    const tz = warehouse.timeZone;
    const at = (date: IsoDate, hour: number, minute = 0) => zonedInstant(date, hour, minute, tz);
    const id = `D-${String(deliveries.length + 1001)}`;
    const events: SeedEvent[] = [
      { at: at(addDays(expected, -7), 10, Math.floor(random() * 50)), actorRole: 'system', kind: 'created', reason: null, detail: null },
    ];
    const lineCount = 1 + Math.floor(random() * 3);
    const items = [...vendor.items].sort(() => random() - 0.5).slice(0, lineCount);
    const lines = items.map((item) => ({ item, qtyExpected: 10 * (1 + Math.floor(random() * 12)), qtyReceived: null as number | null }));
    const d: SeedDelivery = {
      id,
      vendorId: vendor.id,
      warehouseId: warehouse.id,
      poNumber: `PO-${po++}`,
      expectedDate: expected,
      originalExpectedDate: expected,
      confirmedAt: null,
      arrivedAt: null,
      flagged: false,
      short: false,
      damaged: false,
      lines,
      events,
    };

    const confirm = () => {
      d.confirmedAt = at(addDays(expected, -3 - Math.floor(random() * 2)), 9 + Math.floor(random() * 7), Math.floor(random() * 60));
      events.push({ at: d.confirmedAt, actorRole: 'buyer', kind: 'confirmed', reason: null, detail: null });
    };
    const arrive = (date: IsoDate, hour: number) => {
      d.arrivedAt = at(date, hour, Math.floor(random() * 60));
      events.push({ at: d.arrivedAt, actorRole: 'receiving', kind: 'arrived', reason: null, detail: null });
    };
    const markShort = () => {
      d.short = true;
      const line = lines[0];
      line.qtyReceived = Math.max(0, line.qtyExpected - 10 * (1 + Math.floor(random() * 2)));
      const later = new Date(new Date(d.arrivedAt as string).getTime() + 20 * 60_000).toISOString();
      events.push({ at: later, actorRole: 'receiving', kind: 'short', reason: pick(SEED_SHORT_REASONS), detail: null });
    };
    const markDamaged = () => {
      d.damaged = true;
      const later = new Date(new Date(d.arrivedAt as string).getTime() + 25 * 60_000).toISOString();
      events.push({ at: later, actorRole: 'receiving', kind: 'damaged', reason: pick(Object.keys(DAMAGED_REASONS)), detail: null });
    };
    const fillReceived = () => {
      for (const line of lines) if (line.qtyReceived === null) line.qtyReceived = line.qtyExpected;
    };

    switch (scenario) {
      case 'late':
        // Expected yesterday, never confirmed, not here yet.
        break;
      case 'at_risk_unconfirmed':
        break;
      case 'at_risk_flagged':
        confirm();
        d.flagged = true;
        events.push({
          at: at(addDays(today, -1), 15, 10),
          actorRole: 'buyer',
          kind: 'flagged',
          reason: null,
          detail: 'Vendor called: truck left late, may miss the morning window.',
        });
        break;
      case 'on_track':
        confirm();
        break;
      case 'arrived':
        confirm();
        arrive(today, 6);
        fillReceived();
        break;
      case 'arrived_short':
        confirm();
        arrive(today, 6);
        markShort();
        fillReceived();
        break;
      case 'random': {
        if (chance(expected < today ? vendor.confirms : vendor.confirms * 0.8)) confirm();
        if (expected > today) {
          if (chance(0.06)) {
            d.flagged = true;
            events.push({ at: at(addDays(today, -1), 11, 30), actorRole: 'buyer', kind: 'flagged', reason: null, detail: 'Vendor unsure of the pickup time.' });
          }
          break;
        }
        if (expected === today) {
          if (chance(0.3)) {
            arrive(today, 6);
            fillReceived();
          }
          break;
        }
        // Past deliveries.
        let arrival = expected;
        if (!chance(vendor.onTime)) {
          const delay = 1 + Math.floor(random() * 3);
          arrival = addDays(expected, delay);
          if (chance(0.65)) {
            const reason = weighted<keyof typeof DATE_CHANGE_REASONS>([
              ['vendor_delay', 0.5],
              ['carrier_delay', 0.3],
              ['weather', 0.1],
              ['other', 0.1],
            ]);
            d.expectedDate = arrival;
            events.push({
              at: at(addDays(expected, -1), 13, Math.floor(random() * 60)),
              actorRole: 'buyer',
              kind: 'date_changed',
              reason,
              detail: `${shortDate(expected)} → ${shortDate(arrival)}`,
            });
          }
        }
        if (arrival >= today) break; // still on its way
        arrive(arrival, 6 + Math.floor(random() * 8));
        if (chance(vendor.short)) markShort();
        if (chance(vendor.damaged)) markDamaged();
        fillReceived();
        break;
      }
    }
    events.sort((a, b) => a.at.localeCompare(b.at));
    deliveries.push(d);
  }

  // Regular deliveries: each vendor runs on three set weekdays, to a rotating warehouse.
  for (const vendor of VENDORS) {
    const days = new Set<number>();
    while (days.size < 3) days.add(1 + Math.floor(random() * 6)); // Mon to Sat
    for (let offset = -PAST_DAYS; offset <= FUTURE_DAYS; offset++) {
      const date = addDays(today, offset);
      if (!days.has(new Date(`${date}T00:00:00Z`).getUTCDay())) continue;
      makeDelivery(vendor, pick(WAREHOUSES), date, 'random');
    }
  }

  // A fixed mix on today's board for every warehouse, so each group has something in it.
  const mix: [Scenario, number][] = [
    ['late', -1],
    ['at_risk_unconfirmed', 0],
    ['at_risk_flagged', 0],
    ['on_track', 0],
    ['on_track', 0],
    ['arrived', 0],
  ];
  WAREHOUSES.forEach((warehouse, w) => {
    mix.forEach(([scenario, offset], i) => {
      makeDelivery(VENDORS[(w * 4 + i) % VENDORS.length], warehouse, addDays(today, offset), scenario);
    });
    if (w === 0) makeDelivery(VENDORS[7], warehouse, today, 'arrived_short');
  });

  return {
    warehouses: WAREHOUSES,
    vendors: VENDORS.map(({ id, name, category, contact }) => ({ id, name, category, contact })),
    deliveries,
  };
}

const q = (value: string | number | null) => (value === null ? 'NULL' : typeof value === 'number' ? String(value) : `'${value.replace(/'/g, "''")}'`);

/**
 * Writes the seed as SQL. This is the one place SQL is assembled from
 * strings: the input is this file's own constants, never a request, and
 * the output is a reviewed migration file.
 */
export function toSql(data: SeedData): string {
  const out: string[] = [
    '-- Generated by scripts/seed.ts from a fixed seed. Do not edit by hand.',
    '-- All names, places and items are invented.',
    '',
  ];
  for (const w of data.warehouses) {
    out.push(`INSERT INTO warehouses (id, name, city, time_zone) VALUES (${q(w.id)}, ${q(w.name)}, ${q(w.city)}, ${q(w.timeZone)});`);
  }
  for (const vendor of data.vendors) {
    out.push(
      `INSERT INTO vendors (id, name, category, contact) VALUES (${q(vendor.id)}, ${q(vendor.name)}, ${q(vendor.category)}, ${q(vendor.contact)});`,
    );
  }
  for (const d of data.deliveries) {
    out.push(
      `INSERT INTO deliveries (id, vendor_id, warehouse_id, po_number, expected_date, original_expected_date, confirmed_at, arrived_at, flagged, is_short, is_damaged) VALUES (${[
        d.id,
        d.vendorId,
        d.warehouseId,
        d.poNumber,
        d.expectedDate,
        d.originalExpectedDate,
        d.confirmedAt,
        d.arrivedAt,
        d.flagged ? 1 : 0,
        d.short ? 1 : 0,
        d.damaged ? 1 : 0,
      ]
        .map(q)
        .join(', ')});`,
    );
    d.lines.forEach((l, i) => {
      out.push(
        `INSERT INTO delivery_lines (delivery_id, line_no, item, qty_expected, qty_received) VALUES (${[d.id, i + 1, l.item, l.qtyExpected, l.qtyReceived].map(q).join(', ')});`,
      );
    });
    for (const e of d.events) {
      out.push(
        `INSERT INTO delivery_events (delivery_id, at, actor_role, kind, reason, detail) VALUES (${[d.id, e.at, e.actorRole, e.kind, e.reason, e.detail].map(q).join(', ')});`,
      );
    }
  }
  return out.join('\n') + '\n';
}
