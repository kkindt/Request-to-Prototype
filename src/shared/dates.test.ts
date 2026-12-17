import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, demoNow, isIsoDate, localDate, shortDate, zonedInstant } from './dates.ts';

describe('dates', () => {
  it('reads the local calendar date in a time zone', () => {
    // 04:30 UTC on the 17th is still the evening of the 16th in Chicago.
    expect(localDate('2026-12-17T04:30:00Z', 'America/Chicago')).toBe('2026-12-16');
    expect(localDate('2026-12-17T04:30:00Z', 'America/New_York')).toBe('2026-12-16');
    expect(localDate('2026-12-17T06:30:00Z', 'America/New_York')).toBe('2026-12-17');
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-12-17', '2026-12-19')).toBe(2);
    expect(daysBetween('2026-12-17', '2026-12-15')).toBe(-2);
  });

  it('finds the instant of a local wall-clock time, including across daylight saving', () => {
    expect(zonedInstant('2026-12-17', 7, 0, 'America/Chicago')).toBe('2026-12-17T13:00:00.000Z');
    expect(zonedInstant('2026-07-01', 7, 0, 'America/Chicago')).toBe('2026-07-01T12:00:00.000Z');
    // The morning after clocks go back (1 Nov 2026 in the US).
    expect(zonedInstant('2026-11-01', 7, 0, 'America/Denver')).toBe('2026-11-01T14:00:00.000Z');
  });

  it('moves the real time of day onto the demo date, in the warehouse time zone', () => {
    const now = demoNow(new Date('2027-03-02T15:20:00Z'), '2026-12-17', 'America/Chicago');
    expect(now.toISOString()).toBe('2026-12-17T15:20:00.000Z');
    // 02:00 UTC is still the evening before in Chicago, so it maps onto the evening of the demo date.
    const evening = demoNow(new Date('2027-03-03T02:00:00Z'), '2026-12-17', 'America/Chicago');
    expect(localDate(evening, 'America/Chicago')).toBe('2026-12-17');
  });

  it('formats short dates the way people say them', () => {
    expect(shortDate('2026-12-15')).toBe('Tue 15 Dec');
  });

  it('accepts only real calendar dates', () => {
    expect(isIsoDate('2026-12-17')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('17/12/2026')).toBe(false);
  });
});
