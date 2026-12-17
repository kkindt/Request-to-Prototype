/**
 * Date helpers. Business dates ("expected Tue 15 Dec") are plain
 * YYYY-MM-DD strings in the warehouse's local time. Instants (when
 * something happened) are ISO strings in UTC. The two never mix without
 * going through these functions.
 */

export type IsoDate = string; // YYYY-MM-DD
export type IsoInstant = string; // 2026-12-17T13:05:00.000Z

const DAY_MS = 86_400_000;

/** The calendar date of an instant in a time zone. */
export function localDate(instant: IsoInstant | Date, timeZone: string): IsoDate {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Adds whole days to a calendar date. */
export function addDays(date: IsoDate, days: number): IsoDate {
  const ms = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) + days * DAY_MS;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Whole days from a to b (b minus a). */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  const ms = (d: IsoDate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return Math.round((ms(b) - ms(a)) / DAY_MS);
}

/** Offset of a time zone from UTC at an instant, in minutes. */
function offsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'));
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/** The instant of a local wall-clock time in a time zone. */
export function zonedInstant(date: IsoDate, hour: number, minute: number, timeZone: string): IsoInstant {
  const guess = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), hour, minute));
  const first = new Date(guess.getTime() - offsetMinutes(guess, timeZone) * 60_000);
  // A second pass settles instants near a daylight-saving change.
  const second = new Date(guess.getTime() - offsetMinutes(first, timeZone) * 60_000);
  return second.toISOString();
}

/**
 * The demo clock. The seed data is fixed around DEMO_TODAY, so "now" is the
 * real time of day at the warehouse, moved onto that date in the warehouse's
 * own time zone. A real deployment would use the real clock; this keeps a
 * portfolio demo from going stale.
 */
export function demoNow(realNow: Date, demoToday: IsoDate, timeZone: string): Date {
  const shift = daysBetween(localDate(realNow, timeZone), demoToday);
  return new Date(realNow.getTime() + shift * DAY_MS);
}

const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** "Tue 15 Dec", the way people at the dock say it. */
export function shortDate(date: IsoDate): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${weekday.format(d)} ${dayMonth.format(d)}`;
}

/** "Tue 15 Dec, 6:40 AM" in the warehouse's time zone. */
export function shortDateTime(instant: IsoInstant, timeZone: string): string {
  const d = new Date(instant);
  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(d);
  return `${shortDate(localDate(d, timeZone))}, ${time}`;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return addDays(value, 0) === value;
}
