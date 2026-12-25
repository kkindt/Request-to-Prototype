import { describe, expect, it } from 'vitest';
import type { DeliveryRecord, EventKind } from '../shared/types.ts';
import { lastUndoable, planEvent } from './events.ts';

const AT = '2026-12-17T13:00:00.000Z';
const TODAY = '2026-12-17';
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
    const plan = planEvent(open, { kind: 'arrived' }, AT, TODAY);
    expect(plan.ok && plan.next.arrivedAt).toBe(AT);
    expect(planEvent({ ...open, arrivedAt: AT }, { kind: 'arrived' }, AT, TODAY)).toEqual({ ok: false, error: 'This delivery is already marked arrived.' });
  });

  it('records arrival too when marking short on a delivery that was not marked arrived', () => {
    const plan = planEvent(open, { kind: 'short', reason: 'vendor_short', note: 'Two cases missing' }, AT, TODAY);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.events.map((e) => e.kind)).toEqual(['arrived', 'short']);
    expect(plan.events[1]).toMatchObject({ reason: 'vendor_short', note: 'Two cases missing', detail: null });
    expect(plan.next).toMatchObject({ arrivedAt: AT, short: true });
  });

  it('does not add a second arrival when the delivery already arrived', () => {
    const plan = planEvent({ ...open, arrivedAt: AT }, { kind: 'damaged', reason: 'temperature' }, AT, TODAY);
    expect(plan.ok && plan.events.map((e) => e.kind)).toEqual(['damaged']);
  });

  it('moves the expected date but never the original one', () => {
    const plan = planEvent(open, { kind: 'date_changed', newDate: '2026-12-19', reason: 'carrier_delay' }, AT, TODAY);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.next.expectedDate).toBe('2026-12-19');
    expect(plan.next.originalExpectedDate).toBe('2026-12-17');
    expect(plan.events[0].detail).toBe('Thu 17 Dec → Sat 19 Dec');
  });

  it('refuses changes that make no sense for the current state', () => {
    const arrived = { ...open, arrivedAt: AT };
    expect(planEvent(arrived, { kind: 'confirmed' }, AT, TODAY).ok).toBe(false);
    expect(planEvent(arrived, { kind: 'date_changed', newDate: '2026-12-20', reason: 'other' }, AT, TODAY).ok).toBe(false);
    expect(planEvent(arrived, { kind: 'flagged', note: 'x' }, AT, TODAY).ok).toBe(false);
    expect(planEvent(open, { kind: 'unflagged' }, AT, TODAY).ok).toBe(false);
    expect(planEvent(open, { kind: 'date_changed', newDate: '2026-12-17', reason: 'other' }, AT, TODAY).ok).toBe(false);
  });

  it('records a note without changing anything else', () => {
    const plan = planEvent(open, { kind: 'note', note: 'Driver called ahead' }, AT, TODAY);
    expect(plan.ok && plan.next).toEqual(open);
  });

  it('refuses a new date before today, but takes today', () => {
    const late = { ...open, expectedDate: '2026-12-15' };
    expect(planEvent(late, { kind: 'date_changed', newDate: '2026-12-16', reason: 'other' }, AT, TODAY)).toMatchObject({ ok: false, error: expect.stringMatching(/has passed/) });
    expect(planEvent(late, { kind: 'date_changed', newDate: '2026-12-17', reason: 'other' }, AT, TODAY).ok).toBe(true);
  });

  it('keeps a typed note out of the text everyone sees', () => {
    const plan = planEvent(open, { kind: 'date_changed', newDate: '2026-12-19', reason: 'other', note: 'secret' }, AT, TODAY);
    expect(plan.ok && plan.events[0]).toMatchObject({ detail: 'Thu 17 Dec → Sat 19 Dec', note: 'secret', newDate: '2026-12-19' });
  });

  it('puts the late reason on the arrival, only when the delivery is late', () => {
    const late = { ...open, expectedDate: '2026-12-16' };
    const plan = planEvent(late, { kind: 'short', reason: 'vendor_short', lateReason: 'weather' }, AT, TODAY);
    expect(plan.ok && plan.events.map((e) => [e.kind, e.reason])).toEqual([['arrived', 'weather'], ['short', 'vendor_short']]);
    expect(planEvent(late, { kind: 'arrived' }, AT, TODAY).ok).toBe(true);
    expect(planEvent(open, { kind: 'arrived', lateReason: 'weather' }, AT, TODAY).ok).toBe(false);
    expect(planEvent({ ...late, arrivedAt: AT }, { kind: 'damaged', reason: 'packaging', lateReason: 'weather' }, AT, TODAY).ok).toBe(false);
  });
});

describe('lastUndoable', () => {
  const e = (id: number, kind: EventKind, over = {}) => ({ id, at: AT, kind, undoneBy: null, mine: true, ...over });
  const seed = e(1, 'created', { mine: false, at: '2026-12-10T16:00:00.000Z' });

  it('takes arrived and short together when they were one tap, and apart when not', () => {
    expect(lastUndoable([seed, e(2, 'arrived'), e(3, 'short')], 'receiving')).toEqual({ from: 2, through: 3 });
    expect(lastUndoable([seed, e(2, 'arrived', { at: '2026-12-17T12:00:00.000Z' }), e(3, 'short')], 'receiving')).toEqual({ from: 3, through: 3 });
  });
  it('looks past notes', () => {
    expect(lastUndoable([seed, e(2, 'arrived'), e(3, 'note')], 'receiving')).toEqual({ from: 2, through: 2 });
  });
  it("offers nothing for seed data, another browser's change, another role's action, or twice", () => {
    expect(lastUndoable([seed], 'receiving')).toBeNull();
    expect(lastUndoable([seed, e(2, 'arrived'), e(3, 'damaged', { mine: false })], 'receiving')).toBeNull();
    expect(lastUndoable([seed, e(2, 'arrived')], 'buyer')).toBeNull();
    expect(lastUndoable([seed, e(2, 'arrived', { undoneBy: 3 }), e(3, 'undone')], 'receiving')).toBeNull();
  });
});
