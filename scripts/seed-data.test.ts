import { describe, expect, it } from 'vitest';
import { deriveStatus } from '../src/shared/status.ts';
import { generate, toSql, WAREHOUSES } from './seed-data.ts';

describe('seed data', () => {
  it('is the same on every run', () => {
    expect(toSql(generate())).toBe(toSql(generate()));
  });

  it('matches the committed migration', async () => {
    const { readFileSync } = await import('node:fs');
    const committed = readFileSync(new URL('../migrations/0002_seed.sql', import.meta.url), 'utf8');
    expect(committed).toBe(toSql(generate()));
  });

  it('gives every warehouse something in every group on the demo date', () => {
    const { deliveries } = generate();
    const now = new Date('2026-12-17T14:00:00Z');
    for (const w of WAREHOUSES) {
      const today = deliveries.filter((d) => d.warehouseId === w.id && (d.expectedDate === '2026-12-17' || (d.expectedDate < '2026-12-17' && !d.arrivedAt && d.expectedDate >= '2026-12-10')));
      const statuses = new Set(today.map((d) => deriveStatus(d, now, w.timeZone).status));
      expect(statuses).toEqual(new Set(['late', 'at_risk', 'on_track', 'arrived']));
    }
  });

  it('uses only invented, reserved-domain contacts', () => {
    for (const v of generate().vendors) expect(v.contact).toMatch(/\.example$/);
  });
});
