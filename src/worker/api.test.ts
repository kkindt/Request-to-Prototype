import { beforeEach, describe, expect, it } from 'vitest';
import type { BoardResponse, DeliveryDetail, RecordResponse, Role, ScorecardResponse } from '../shared/types.ts';
import { generate } from '../../scripts/seed-data.ts';
import { createApp, ROLE_HEADER, VISITOR_HEADER } from './app.ts';
import { resetDemo } from './db.ts';
import { TestD1 } from './test/d1.ts';

// 7:00 AM in Chicago on the demo date.
const clock = () => new Date('2026-12-17T13:00:00Z');
const app = createApp({ clock });

let d1: TestD1;
let env: { DB: D1Database; DEMO_TODAY: string };

beforeEach(() => {
  d1 = new TestD1(['0001_init.sql', '0002_seed.sql', '0003_event_photos.sql', '0004_demo_reset_and_undo.sql']);
  env = { DB: d1.asD1(), DEMO_TODAY: '2026-12-17' };
});

function call(path: string, role: Role | null, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (role) headers.set(ROLE_HEADER, role);
  return app.request(`/api${path}`, { ...init, headers }, env);
}

function post(id: string, role: Role, body: unknown) {
  return call(`/deliveries/${id}/events`, role, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/** An open delivery on today's board at the first warehouse. */
async function openDeliveryId(): Promise<string> {
  const res = await call('/deliveries?warehouse=wh-alder', 'manager');
  const board = (await res.json()) as { deliveries: { id: string; status: string; flagged: boolean; confirmedAt: string | null }[] };
  const found = board.deliveries.find((d) => d.status !== 'arrived' && !d.flagged && !d.confirmedAt);
  if (!found) throw new Error('seed has no open delivery');
  return found.id;
}

describe('role header', () => {
  it('asks for a role when none is sent', async () => {
    expect((await call('/meta', null)).status).toBe(401);
  });
  it('rejects a role that does not exist', async () => {
    const res = await app.request('/api/meta', { headers: { [ROLE_HEADER]: 'admin' } }, env);
    expect(res.status).toBe(401);
  });
});

describe('GET /api/deliveries', () => {
  it('returns today for a warehouse, grouped most urgent first, with every status present', async () => {
    const res = await call('/deliveries?warehouse=wh-alder', 'receiving');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { date: string; deliveries: { status: string }[] };
    expect(body.date).toBe('2026-12-17');
    const statuses = body.deliveries.map((d) => d.status);
    expect(new Set(statuses)).toEqual(new Set(['late', 'at_risk', 'on_track', 'arrived']));
    const order = ['late', 'at_risk', 'on_track', 'arrived'];
    expect([...statuses].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(statuses);
  });

  it('shapes vendor contact out of the data for receiving leads', async () => {
    const lead = (await (await call('/deliveries?warehouse=wh-alder', 'receiving')).json()) as { deliveries: { vendor: object }[] };
    const buyer = (await (await call('/deliveries?warehouse=wh-alder', 'buyer')).json()) as { deliveries: { vendor: object }[] };
    expect(lead.deliveries[0].vendor).not.toHaveProperty('contact');
    expect(buyer.deliveries[0].vendor).toHaveProperty('contact');
  });

  it('returns 400 for a bad date and 404 for an unknown warehouse', async () => {
    expect((await call('/deliveries?warehouse=wh-alder&date=2026-13-01', 'buyer')).status).toBe(400);
    expect((await call('/deliveries', 'buyer')).status).toBe(400);
    expect((await call('/deliveries?warehouse=nope', 'buyer')).status).toBe(404);
  });
});

describe('GET /api/deliveries/:id', () => {
  it('returns the detail with lines and a history', async () => {
    const id = await openDeliveryId();
    const res = await call(`/deliveries/${id}`, 'manager');
    const body = (await res.json()) as { lines: unknown[]; events: { kind: string }[]; warehouse: { id: string } };
    expect(body.lines.length).toBeGreaterThan(0);
    expect(body.events[0].kind).toBe('created');
    expect(body.warehouse.id).toBe('wh-alder');
  });
  it('returns 404 for an unknown id', async () => {
    expect((await call('/deliveries/D-0', 'manager')).status).toBe(404);
  });
});

describe('POST /api/deliveries/:id/events, by role', () => {
  const cases: { kind: string; body: object; allowed: Role[] }[] = [
    { kind: 'arrived', body: { kind: 'arrived' }, allowed: ['receiving'] },
    { kind: 'short', body: { kind: 'short', reason: 'vendor_short' }, allowed: ['receiving'] },
    { kind: 'damaged', body: { kind: 'damaged', reason: 'packaging' }, allowed: ['receiving'] },
    { kind: 'confirmed', body: { kind: 'confirmed' }, allowed: ['buyer'] },
    { kind: 'date_changed', body: { kind: 'date_changed', newDate: '2026-12-19', reason: 'vendor_delay' }, allowed: ['buyer'] },
    { kind: 'flagged', body: { kind: 'flagged', note: 'Vendor unsure' }, allowed: ['buyer'] },
    { kind: 'note', body: { kind: 'note', note: 'Driver called' }, allowed: ['receiving', 'buyer', 'manager'] },
  ];
  const roles: Role[] = ['receiving', 'buyer', 'manager'];

  for (const { kind, body, allowed } of cases) {
    for (const role of roles) {
      const ok = allowed.includes(role);
      it(`${kind} as ${role}: ${ok ? '201' : '403'}`, async () => {
        const id = await openDeliveryId();
        const res = await post(id, role, body);
        expect(res.status).toBe(ok ? 201 : 403);
        const detail = (await (await call(`/deliveries/${id}`, 'manager')).json()) as { events: { kind: string; actorRole: string }[] };
        const last = detail.events[detail.events.length - 1];
        // Allowed: the event is the newest in the history. Forbidden: nothing was written.
        expect(last.kind === kind && last.actorRole === role).toBe(ok);
      });
    }
  }

  it('unflag is for buyers', async () => {
    const id = await openDeliveryId();
    await post(id, 'buyer', { kind: 'flagged', note: 'x' });
    expect((await post(id, 'manager', { kind: 'unflagged' })).status).toBe(403);
    expect((await post(id, 'buyer', { kind: 'unflagged' })).status).toBe(201);
  });

  it('writes persist and change the derived status', async () => {
    const id = await openDeliveryId();
    expect((await post(id, 'receiving', { kind: 'arrived' })).status).toBe(201);
    const detail = (await (await call(`/deliveries/${id}`, 'manager')).json()) as { status: string; lines: { qtyReceived: number | null; qtyExpected: number }[] };
    expect(detail.status).toBe('arrived');
    expect(detail.lines.every((l) => l.qtyReceived === l.qtyExpected)).toBe(true);
  });

  it('returns 409 when the action does not fit the current state', async () => {
    const id = await openDeliveryId();
    await post(id, 'receiving', { kind: 'arrived' });
    expect((await post(id, 'receiving', { kind: 'arrived' })).status).toBe(409);
  });

  it('returns 400 from Zod for bad bodies', async () => {
    const id = await openDeliveryId();
    const bad = [
      '{not json',
      { kind: 'teleported' },
      { kind: 'short' },
      { kind: 'short', reason: 'made_up' },
      { kind: 'date_changed', newDate: 'tomorrow', reason: 'vendor_delay' },
      { kind: 'note', note: '' },
      { kind: 'note', note: 'x'.repeat(281) },
      { kind: 'arrived', actorRole: 'manager' },
    ];
    const statuses = [];
    for (const body of bad) statuses.push((await post(id, 'receiving', body)).status);
    expect(statuses).toEqual(bad.map(() => 400));
  });

  it('checks the body before the role, so a bad body is 400 for every role', async () => {
    const id = await openDeliveryId();
    expect((await post(id, 'manager', { kind: 'arrived', extra: 1 })).status).toBe(400);
  });

  it('returns 404 for an unknown delivery', async () => {
    expect((await post('D-0', 'receiving', { kind: 'arrived' })).status).toBe(404);
  });

  it('never puts request values into SQL text', async () => {
    const id = await openDeliveryId();
    const sneaky = "x'); DROP TABLE deliveries; --";
    const visitor = { [VISITOR_HEADER]: '11111111-1111-4111-8111-111111111111' };
    await call(`/deliveries/${id}/events`, 'manager', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...visitor },
      body: JSON.stringify({ kind: 'note', note: sneaky }),
    });
    await call(`/deliveries?warehouse=${encodeURIComponent(sneaky)}`, 'manager');
    await call(`/deliveries/${encodeURIComponent(sneaky)}`, 'manager');
    expect(d1.log.some((sql) => sql.includes('DROP TABLE') || sql.includes(id))).toBe(false);
    const detail = (await (await call(`/deliveries/${id}`, 'manager', { headers: visitor })).json()) as DeliveryDetail;
    expect(detail.events.at(-1)?.note).toBe(sneaky);
  });
});

describe('photos on short and damaged', () => {
  const mine = '11111111-1111-4111-8111-111111111111';
  const other = '22222222-2222-4222-8222-222222222222';
  const jpeg = '/9j/4AAQSkZJRg==';
  const send = (id: string, body: object, visitor?: string, role: Role = 'receiving') =>
    call(`/deliveries/${id}/events`, role, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(visitor ? { [VISITOR_HEADER]: visitor } : {}) },
      body: JSON.stringify(body),
    });
  type History = { events: { id: number; kind: string; photo: string | null }[] };
  const history = async (id: string, visitor?: string) =>
    ((await (await call(`/deliveries/${id}`, 'buyer', { headers: visitor ? { [VISITOR_HEADER]: visitor } : {} })).json()) as History).events;

  for (const body of [{ kind: 'short', reason: 'split_shipment', photo: jpeg }, { kind: 'damaged', reason: 'packaging', photo: jpeg }]) {
    it(`saves a photo on ${body.kind} and only gives it back to the browser that added it`, async () => {
      const id = await openDeliveryId();
      expect((await send(id, body, mine)).status).toBe(201);

      // Marking an open delivery writes two events. The photo belongs to the second.
      expect((await history(id, mine)).slice(-2).map((e) => [e.kind, e.photo])).toEqual([['arrived', null], [body.kind, 'visible']]);
      expect((await history(id, other)).at(-1)?.photo).toBe('hidden');
      expect((await history(id)).at(-1)?.photo).toBe('hidden');

      const eventId = (await history(id, mine)).at(-1)?.id;
      const get = (visitor?: string, delivery = id) =>
        call(`/deliveries/${delivery}/photos/${eventId}`, 'buyer', { headers: visitor ? { [VISITOR_HEADER]: visitor } : {} });
      expect(await (await get(mine)).json()).toEqual({ jpeg });
      expect((await get(other)).status).toBe(404);
      expect((await get()).status).toBe(404);
      expect((await get(mine, 'D-1001')).status).toBe(404);
    });
  }

  it('leaves photo empty when none was added', async () => {
    const id = await openDeliveryId();
    expect((await send(id, { kind: 'short', reason: 'split_shipment' }, mine)).status).toBe(201);
    expect((await history(id, mine)).at(-1)?.photo).toBeNull();
  });

  it('refuses photos that are not a JPEG, are too large, or are on another kind of event', async () => {
    const id = await openDeliveryId();
    const short = { kind: 'short', reason: 'vendor_short' };
    expect((await send(id, { ...short, photo: 'PHN2Zz48L3N2Zz4=' }, mine)).status).toBe(400);
    expect((await send(id, { ...short, photo: '/9j/<script>' }, mine)).status).toBe(400);
    expect((await send(id, { ...short, photo: `/9j/${'A'.repeat(400_000)}` }, mine)).status).toBe(400);
    expect((await send(id, { kind: 'arrived', photo: jpeg }, mine)).status).toBe(400);
    expect((await send(id, { ...short, photo: jpeg })).status).toBe(400);
    expect((await send(id, { ...short, photo: jpeg }, mine, 'buyer')).status).toBe(403);
    expect((await history(id, mine)).some((e) => e.photo !== null || e.kind === 'short')).toBe(false);
  });
});

describe('GET /api/scorecard', () => {
  it('is hidden from receiving leads', async () => {
    expect((await call('/scorecard', 'receiving')).status).toBe(403);
    expect((await call('/scorecard.csv', 'receiving')).status).toBe(403);
  });

  it('returns weighted rates for buyers and managers', async () => {
    for (const role of ['buyer', 'manager'] as const) {
      const res = await call('/scorecard?weeks=8', role);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { vendors: { deliveries: number; onTime: { hits: number; total: number } }[]; overall: { onTime: { hits: number; total: number } } };
      expect(body.vendors).toHaveLength(12);
      const hits = body.vendors.reduce((s, v) => s + v.onTime.hits, 0);
      const total = body.vendors.reduce((s, v) => s + v.onTime.total, 0);
      expect(body.overall.onTime).toEqual({ hits, total });
    }
  });

  it('rejects a bad weeks value', async () => {
    expect((await call('/scorecard?weeks=0', 'manager')).status).toBe(400);
    expect((await call('/scorecard?weeks=abc', 'manager')).status).toBe(400);
  });

  it('exports CSV with a header row and an all-vendors row', async () => {
    const res = await call('/scorecard.csv', 'manager');
    expect(res.headers.get('Content-Type')).toContain('text/csv');
    const lines = (await res.text()).trim().split('\r\n');
    expect(lines[0]).toMatch(/^Vendor,Category,Deliveries,On-time %/);
    expect(lines).toHaveLength(14);
    expect(lines.at(-1)).toMatch(/^All vendors,/);
  });
});

describe('demo clock', () => {
  it('defaults the board to the demo date even when it is still the evening before in the warehouse', async () => {
    // 02:00 UTC: 8 PM the previous evening in Chicago.
    const lateApp = createApp({ clock: () => new Date('2027-01-05T02:00:00Z') });
    const res = await lateApp.request('/api/deliveries?warehouse=wh-alder', { headers: { [ROLE_HEADER]: 'buyer' } }, env);
    expect(((await res.json()) as { date: string }).date).toBe('2026-12-17');
  });
});

const ME = '11111111-1111-4111-8111-111111111111';
const STRANGER = '22222222-2222-4222-8222-222222222222';
const as = (visitor: string) => ({ [VISITOR_HEADER]: visitor });
async function record(id: string, role: Role, body: object, visitor = ME) {
  const res = await call(`/deliveries/${id}/events`, role, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...as(visitor) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as RecordResponse };
}
const undo = (id: string, role: Role, eventId: unknown, visitor = ME) =>
  call(`/deliveries/${id}/undo`, role, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...as(visitor) },
    body: JSON.stringify({ eventId }),
  });
const detailOf = async (id: string, visitor = ME, role: Role = 'receiving') =>
  (await (await call(`/deliveries/${id}`, role, { headers: as(visitor) })).json()) as DeliveryDetail;
const boardOf = async (visitor = ME) =>
  (await (await call('/deliveries?warehouse=wh-alder', 'buyer', { headers: as(visitor) })).json()) as BoardResponse;
const lateId = async () => (await boardOf()).deliveries.find((d) => d.status === 'late')!.id;
/** Everything stored about deliveries, to compare before and after. */
const stored = () => ({
  deliveries: d1.db.prepare('SELECT * FROM deliveries ORDER BY id').all(),
  lines: d1.db.prepare('SELECT * FROM delivery_lines ORDER BY delivery_id, line_no').all(),
  events: d1.db.prepare('SELECT * FROM delivery_events ORDER BY id').all(),
  photos: d1.db.prepare('SELECT * FROM event_photos').all(),
});

describe('typed text stays with the browser that typed it', () => {
  const secret = 'typed by a visitor';
  const cases: [Role, object][] = [
    ['receiving', { kind: 'short', reason: 'vendor_short', note: secret }],
    ['buyer', { kind: 'date_changed', newDate: '2026-12-19', reason: 'other', note: secret }],
    ['buyer', { kind: 'flagged', note: secret }],
    ['manager', { kind: 'note', note: secret }],
  ];
  for (const [role, body] of cases) {
    it(`${(body as { kind: string }).kind}`, async () => {
      const id = await openDeliveryId();
      expect((await record(id, role, body)).status).toBe(201);
      expect((await detailOf(id)).events.at(-1)).toMatchObject({ note: secret, noteHidden: false });
      expect((await detailOf(id, STRANGER)).events.at(-1)).toMatchObject({ note: null, noteHidden: true });
      const noHeader = await (await call(`/deliveries/${id}`, 'buyer')).text();
      const others = JSON.stringify([await detailOf(id, STRANGER), await boardOf(STRANGER)]) + noHeader;
      expect(others).not.toContain(secret);
    });
  }

  it('shows the reason for a flag on the board: seeded for everyone, typed only to its author', async () => {
    const seeded = (await boardOf(STRANGER)).deliveries.find((d) => d.flagged);
    expect(seeded?.flagNote).toMatch(/truck left late/);
    const id = await openDeliveryId();
    await record(id, 'buyer', { kind: 'flagged', note: secret });
    const note = async (visitor: string) => (await boardOf(visitor)).deliveries.find((d) => d.id === id)?.flagNote;
    expect(await note(ME)).toBe(secret);
    expect(await note(STRANGER)).toBeNull();
    await record(id, 'buyer', { kind: 'unflagged' });
    expect(await note(ME)).toBeNull();
  });
});

describe('late reasons from the dock', () => {
  const late = async (reason: string) => {
    const card = (await (await call('/scorecard', 'manager')).json()) as ScorecardResponse;
    return card.overall.lateReasons.find((r) => r.reason === reason)?.count ?? 0;
  };
  it('counts on the scorecard, and stops counting when undone', async () => {
    const id = await lateId();
    const [weather, none] = [await late('Weather'), await late('No reason logged')];
    const saved = await record(id, 'receiving', { kind: 'arrived', lateReason: 'weather' });
    expect([await late('Weather'), await late('No reason logged')]).toEqual([weather + 1, none - 1]);
    await undo(id, 'receiving', saved.body.undo);
    expect([await late('Weather'), await late('No reason logged')]).toEqual([weather, none]);
  });
  it('is refused with 409 when the delivery is not late, and 400 when made up', async () => {
    const onTime = (await boardOf()).deliveries.find((d) => d.status === 'on_track')!.id;
    expect((await record(onTime, 'receiving', { kind: 'arrived', lateReason: 'weather' })).status).toBe(409);
    expect((await record(await lateId(), 'receiving', { kind: 'arrived', lateReason: 'aliens' })).status).toBe(400);
  });
});

describe('POST /api/deliveries/:id/undo', () => {
  const cases: [Role, object][] = [
    ['receiving', { kind: 'arrived' }],
    ['receiving', { kind: 'short', reason: 'vendor_short' }],
    ['receiving', { kind: 'damaged', reason: 'packaging' }],
    ['buyer', { kind: 'confirmed' }],
    ['buyer', { kind: 'date_changed', newDate: '2026-12-19', reason: 'other' }],
    ['buyer', { kind: 'flagged', note: 'x' }],
  ];
  for (const [role, body] of cases) {
    it(`puts the delivery back after ${(body as { kind: string }).kind} and keeps both in the history`, async () => {
      const id = await openDeliveryId();
      const before = stored();
      const saved = await record(id, role, body);
      expect((await detailOf(id, ME, role)).undo).toBe(saved.body.undo);
      expect((await undo(id, role, saved.body.undo)).status).toBe(201);
      const after = stored();
      expect(after.deliveries).toEqual(before.deliveries);
      expect(after.lines).toEqual(before.lines);
      const added = after.events.slice(before.events.length);
      expect(added.map((e) => e.kind)).toEqual([...saved.body.kinds, 'undone']);
      expect(added.slice(0, -1).every((e) => e.undone_by === added.at(-1)?.id)).toBe(true);
      expect((await detailOf(id, ME, role)).undo).toBeNull();
    });
  }

  it('keeps an earlier change when a later one is undone', async () => {
    const id = await openDeliveryId();
    await record(id, 'buyer', { kind: 'date_changed', newDate: '2026-12-18', reason: 'other' });
    const second = await record(id, 'buyer', { kind: 'date_changed', newDate: '2026-12-21', reason: 'other' });
    await undo(id, 'buyer', second.body.undo);
    expect((await detailOf(id)).expectedDate).toBe('2026-12-18');
  });

  it('refuses another browser, another role, an older change, a repeat and a bad body', async () => {
    const id = await openDeliveryId();
    const first = (await record(id, 'buyer', { kind: 'confirmed' })).body.undo;
    const saved = (await record(id, 'receiving', { kind: 'arrived' })).body.undo;
    expect((await undo(id, 'receiving', saved, STRANGER)).status).toBe(409);
    expect((await undo(id, 'buyer', saved)).status).toBe(409);
    expect((await undo(id, 'buyer', first)).status).toBe(409);
    expect((await undo(id, 'receiving', 'x')).status).toBe(400);
    expect((await undo('D-0', 'receiving', saved)).status).toBe(404);
    expect((await undo(id, 'receiving', saved)).status).toBe(201);
    expect((await undo(id, 'receiving', saved)).status).toBe(409);
  });
});

describe('nightly reset', () => {
  it('puts every table back to the seed after a busy day', async () => {
    const before = stored();
    const board = (await boardOf()).deliveries.filter((d) => d.status !== 'arrived').map((d) => d.id);
    for (const [i, id] of board.entries()) {
      await record(id, 'buyer', { kind: 'date_changed', newDate: '2026-12-20', reason: 'other', note: 'x' });
      if (i % 2) await record(id, 'buyer', { kind: 'flagged', note: 'x' });
      const saved = await record(id, 'receiving', { kind: 'short', reason: 'wrong_item', photo: '/9j/4AAQSkZJRg==' });
      if (i % 3 === 0) await undo(id, 'receiving', saved.body.undo);
      await record(id, 'receiving', { kind: 'arrived' });
    }
    expect(stored()).not.toEqual(before);
    await resetDemo(env.DB);
    expect(stored()).toEqual(before);
  });
});

describe('migration 0004', () => {
  it('marks exactly the seed events, and its new dates rebuild every seeded delivery', () => {
    const { deliveries } = generate();
    const seeded = deliveries.reduce((n, d) => n + d.events.length, 0);
    expect(d1.db.prepare('SELECT COUNT(*) AS n, SUM(is_seed) AS s FROM delivery_events').get()).toEqual({ n: seeded, s: seeded });
    const wrong = d1.db
      .prepare(
        `SELECT d.id FROM delivery_events e JOIN deliveries d ON d.id = e.delivery_id
         WHERE e.kind = 'date_changed' AND e.new_date IS NOT d.expected_date`,
      )
      .all();
    expect(wrong).toEqual([]);
  });

  it('moves text typed before it out of public view and keeps the dates', () => {
    const old = new TestD1(['0001_init.sql', '0002_seed.sql', '0003_event_photos.sql']);
    const add = old.db.prepare("INSERT INTO delivery_events (delivery_id, at, actor_role, kind, detail) VALUES ('D-1001', '2026-12-17T13:00:00.000Z', 'buyer', ?, ?)");
    add.run('note', 'typed');
    add.run('date_changed', 'Thu 17 Dec → Sat 2 Jan. typed. twice');
    old.apply('0004_demo_reset_and_undo.sql');
    expect(old.db.prepare('SELECT detail, note, new_date FROM delivery_events WHERE is_seed = 0 ORDER BY id').all()).toEqual([
      { detail: null, note: 'typed', new_date: null },
      { detail: 'Thu 17 Dec → Sat 2 Jan', note: 'typed. twice', new_date: '2027-01-02' },
    ]);
  });
});
