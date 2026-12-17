import { describe, expect, it } from 'vitest';
import type { DeliveryRecord } from '../shared/types.ts';
import { planEvent } from './events.ts';

const AT = '2026-12-17T13:00:00.000Z';
const open: DeliveryRecord = {
  id: 'D-1',
  vendorId: 'v',
  warehouseId: 'w',
  poNumber: 'PO-1',
  expectedDate: '2026-12-17',
  originalExpectedDate: '2026-12-17',
  confirmedAt: null,
  arrivedAt: null,
  flagged: false,
  short: false,
  damaged: false,
};

describe('planEvent', () => {
  it('marks arrived once', () => {
    const plan = planEvent(open, { kind: 'arrived' }, AT);
    expect(plan.ok && plan.next.arrivedAt).toBe(AT);
    expect(planEvent({ ...open, arrivedAt: AT }, { kind: 'arrived' }, AT)).toEqual({ ok: false, error: 'This delivery is already marked arrived.' });
  });

  it('records arrival too when marking short on a delivery that was not marked arrived', () => {
    const plan = planEvent(open, { kind: 'short', reason: 'vendor_short', note: 'Two cases missing' }, AT);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.events.map((e) => e.kind)).toEqual(['arrived', 'short']);
    expect(plan.events[1]).toMatchObject({ reason: 'vendor_short', detail: 'Two cases missing' });
    expect(plan.next).toMatchObject({ arrivedAt: AT, short: true });
  });

  it('does not add a second arrival when the delivery already arrived', () => {
    const plan = planEvent({ ...open, arrivedAt: AT }, { kind: 'damaged', reason: 'temperature' }, AT);
    expect(plan.ok && plan.events.map((e) => e.kind)).toEqual(['damaged']);
  });

  it('moves the expected date but never the original one', () => {
    const plan = planEvent(open, { kind: 'date_changed', newDate: '2026-12-19', reason: 'carrier_delay' }, AT);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.next.expectedDate).toBe('2026-12-19');
    expect(plan.next.originalExpectedDate).toBe('2026-12-17');
    expect(plan.events[0].detail).toBe('Thu 17 Dec → Sat 19 Dec');
  });

  it('refuses changes that make no sense for the current state', () => {
    const arrived = { ...open, arrivedAt: AT };
    expect(planEvent(arrived, { kind: 'confirmed' }, AT).ok).toBe(false);
    expect(planEvent(arrived, { kind: 'date_changed', newDate: '2026-12-20', reason: 'other' }, AT).ok).toBe(false);
    expect(planEvent(arrived, { kind: 'flagged', note: 'x' }, AT).ok).toBe(false);
    expect(planEvent(open, { kind: 'unflagged' }, AT).ok).toBe(false);
    expect(planEvent(open, { kind: 'date_changed', newDate: '2026-12-17', reason: 'other' }, AT).ok).toBe(false);
  });

  it('records a note without changing anything else', () => {
    const plan = planEvent(open, { kind: 'note', note: 'Driver called ahead' }, AT);
    expect(plan.ok && plan.next).toEqual(open);
  });
});
