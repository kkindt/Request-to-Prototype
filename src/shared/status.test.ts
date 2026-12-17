import { describe, expect, it } from 'vitest';
import { arrivedOnTime, confirmBy, deriveStatus } from './status.ts';

const TZ = 'America/Chicago';
// 7:00 AM in Chicago on Thu 17 Dec 2026.
const NOW = new Date('2026-12-17T13:00:00Z');

const base = {
  expectedDate: '2026-12-17',
  confirmedAt: null as string | null,
  arrivedAt: null as string | null,
  flagged: false,
  short: false,
  damaged: false,
};

describe('deriveStatus', () => {
  it('is on track when confirmed', () => {
    expect(deriveStatus({ ...base, confirmedAt: '2026-12-14T15:00:00Z' }, NOW, TZ)).toEqual({
      status: 'on_track',
      reason: 'Confirmed by vendor',
    });
  });

  it('is on track before the confirmation window opens, and says when it is due', () => {
    const r = deriveStatus({ ...base, expectedDate: '2026-12-20' }, NOW, TZ);
    expect(r).toEqual({ status: 'on_track', reason: 'Confirmation due by Fri 18 Dec' });
  });

  it('is at risk inside the 2-day window without a confirmation', () => {
    expect(deriveStatus({ ...base, expectedDate: '2026-12-19' }, NOW, TZ).status).toBe('at_risk');
    expect(deriveStatus({ ...base }, NOW, TZ).reason).toBe('Not confirmed 2 days before expected date');
  });

  it('is at risk when a buyer flags it, even if confirmed', () => {
    const r = deriveStatus({ ...base, confirmedAt: '2026-12-14T15:00:00Z', flagged: true }, NOW, TZ);
    expect(r).toEqual({ status: 'at_risk', reason: 'Flagged by a buyer' });
  });

  it('is late once the expected date has ended in warehouse local time', () => {
    const r = deriveStatus({ ...base, expectedDate: '2026-12-16', confirmedAt: '2026-12-13T15:00:00Z' }, NOW, TZ);
    expect(r).toEqual({ status: 'late', reason: 'Expected Wed 16 Dec, not arrived' });
  });

  it('uses the warehouse time zone, not UTC, to decide late', () => {
    // 03:00 UTC on the 17th is 9 PM on the 16th in Chicago: a delivery due the 16th is not late yet.
    const lateEvening = new Date('2026-12-17T03:00:00Z');
    expect(deriveStatus({ ...base, expectedDate: '2026-12-16' }, lateEvening, TZ).status).toBe('at_risk');
    // At 05:30 UTC it is already the 17th in New York, but still the 16th in Chicago.
    expect(deriveStatus({ ...base, expectedDate: '2026-12-16' }, new Date('2026-12-17T05:30:00Z'), 'America/New_York').status).toBe('late');
    expect(deriveStatus({ ...base, expectedDate: '2026-12-16' }, new Date('2026-12-17T05:30:00Z'), TZ).status).toBe('at_risk');
  });

  it('lets late win over flagged', () => {
    expect(deriveStatus({ ...base, expectedDate: '2026-12-15', flagged: true }, NOW, TZ).status).toBe('late');
  });

  it('is arrived once arrived, whatever else is true, and names short or damaged', () => {
    const arrived = { ...base, expectedDate: '2026-12-10', flagged: true, arrivedAt: '2026-12-17T12:40:00Z' };
    expect(deriveStatus(arrived, NOW, TZ)).toEqual({ status: 'arrived', reason: 'Arrived Thu 17 Dec' });
    expect(deriveStatus({ ...arrived, short: true, damaged: true }, NOW, TZ).reason).toBe('Arrived Thu 17 Dec, short and damaged');
  });

  it('works out the confirm-by date', () => {
    expect(confirmBy('2026-12-17')).toBe('2026-12-15');
  });
});

describe('arrivedOnTime', () => {
  it('measures against the original promised date in local time', () => {
    // 05:30 UTC is 11:30 PM on the 16th in Chicago, but 12:30 AM on the 17th in New York.
    const d = { originalExpectedDate: '2026-12-16', arrivedAt: '2026-12-17T05:30:00Z' };
    expect(arrivedOnTime(d, TZ)).toBe(true);
    expect(arrivedOnTime(d, 'America/New_York')).toBe(false);
  });

  it('is false when not arrived', () => {
    expect(arrivedOnTime({ originalExpectedDate: '2026-12-16', arrivedAt: null }, TZ)).toBe(false);
  });
});
