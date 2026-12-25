import { Hono } from 'hono';
import { demoNow, localDate } from '../shared/dates.ts';
import { canRecord, canViewScorecard, canViewVendorContact, isRole } from '../shared/permissions.ts';
import { boardQuerySchema, eventBodySchema, scorecardQuerySchema, undoBodySchema } from '../shared/schemas.ts';
import { buildScorecard, windowStart } from '../shared/scorecard.ts';
import { deriveStatus, STATUS_ORDER } from '../shared/status.ts';
import type {
  BoardResponse,
  DeliveryDetail,
  DeliverySummary,
  MetaResponse,
  RecordResponse,
  Role,
  ScorecardResponse,
} from '../shared/types.ts';
import { scorecardCsv } from './csv.ts';
import * as db from './db.ts';
import { lastUndoable, planEvent } from './events.ts';

export interface AppEnv {
  DB: D1Database;
  DEMO_TODAY: string;
}

type Vars = { role: Role; clock: (timeZone: string) => Date };

export interface AppOptions {
  /** The real clock. Tests pass a fixed one. */
  clock?: () => Date;
}

/**
 * The role arrives in a header from the role switcher. This is a demo
 * stand-in for sign-in and is not security: anyone can send any role.
 * The README and the app both say so.
 */
export const ROLE_HEADER = 'X-Demo-Role';

/**
 * A random id each browser makes for itself. The demo is public and has no
 * sign-in, so a photo or typed text is only sent back to the browser that
 * added it. It keeps strangers' words and uploads off the page; it does not identify anyone.
 */
export const VISITOR_HEADER = 'X-Demo-Visitor';

function visitorId(header: string | undefined): string | null {
  return header && /^[0-9a-f-]{36}$/.test(header) ? header : null;
}

function summarize(item: db.BoardRow, now: Date, timeZone: string): DeliverySummary {
  const count = item.lines.length;
  const first = item.lines[0]?.item ?? 'No items';
  return {
    ...item.record,
    ...deriveStatus(item.record, now, timeZone),
    vendor: item.vendor,
    flagNote: item.flagNote,
    itemsSummary: count > 1 ? `${first} and ${count - 1} more` : first,
  };
}

export function createApp({ clock = () => new Date() }: AppOptions = {}) {
  const app = new Hono<{ Bindings: AppEnv; Variables: Vars }>().basePath('/api');

  app.use('*', async (c, next) => {
    const role = c.req.header(ROLE_HEADER);
    if (!isRole(role)) {
      return c.json({ error: 'Choose a role first. Send X-Demo-Role: receiving, buyer or manager.' }, 401);
    }
    c.set('role', role);
    const real = clock();
    c.set('clock', (timeZone) => demoNow(real, c.env.DEMO_TODAY, timeZone));
    await next();
  });

  app.get('/meta', async (c) => {
    const body: MetaResponse = { today: c.env.DEMO_TODAY, warehouses: await db.listWarehouses(c.env.DB) };
    return c.json(body);
  });

  app.get('/deliveries', async (c) => {
    const query = boardQuerySchema.safeParse(c.req.query());
    if (!query.success) return c.json({ error: 'Check the warehouse and date.', issues: query.error.issues }, 400);
    const warehouse = await db.getWarehouse(c.env.DB, query.data.warehouse);
    if (!warehouse) return c.json({ error: 'No warehouse with that id.' }, 404);

    const now = c.get('clock')(warehouse.timeZone);
    const today = localDate(now, warehouse.timeZone);
    const date = query.data.date ?? today;
    const rows = await db.listBoard(c.env.DB, warehouse, date, canViewVendorContact(c.get('role')), visitorId(c.req.header(VISITOR_HEADER)));
    const deliveries = rows
      .map((row) => summarize(row, now, warehouse.timeZone))
      .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
    const body: BoardResponse = { warehouse, date, today, deliveries };
    return c.json(body);
  });

  app.get('/deliveries/:id', async (c) => {
    const found = await db.getDelivery(c.env.DB, c.req.param('id'), canViewVendorContact(c.get('role')), visitorId(c.req.header(VISITOR_HEADER)));
    if (!found) return c.json({ error: 'No delivery with that id.' }, 404);
    const now = c.get('clock')(found.warehouse.timeZone);
    const body: DeliveryDetail = {
      ...summarize(found, now, found.warehouse.timeZone),
      warehouse: found.warehouse,
      lines: found.lines,
      events: found.events,
      today: localDate(now, found.warehouse.timeZone),
      undo: lastUndoable(found.events, c.get('role'))?.through ?? null,
    };
    return c.json(body);
  });

  app.get('/deliveries/:id/photos/:eventId{[0-9]+}', async (c) => {
    const visitor = visitorId(c.req.header(VISITOR_HEADER));
    const photo = visitor && (await db.getPhoto(c.env.DB, c.req.param('id'), Number(c.req.param('eventId')), visitor));
    // Same answer whether there is no photo or it belongs to another browser.
    if (!photo) return c.json({ error: 'No photo to show.' }, 404);
    c.header('Cache-Control', 'private, no-store');
    return c.json(photo);
  });

  app.post('/deliveries/:id/events', async (c) => {
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: 'Send a JSON body.' }, 400);
    }
    const parsed = eventBodySchema.safeParse(raw);
    if (!parsed.success) return c.json({ error: 'Check the details and try again.', issues: parsed.error.issues }, 400);

    // Checked on the server for every write, whatever the client showed.
    const decision = canRecord(c.get('role'), parsed.data.kind);
    if (!decision.allowed) {
      return c.json({ error: decision.mode === 'explain' ? decision.reason : 'Not allowed for this role.' }, 403);
    }

    const jpeg = 'photo' in parsed.data ? parsed.data.photo : undefined;
    const visitor = visitorId(c.req.header(VISITOR_HEADER));
    if (jpeg && !visitor) return c.json({ error: 'The photo could not be linked to this browser. Reload and try again.' }, 400);

    const id = c.req.param('id');
    const current = await db.getDeliveryRecord(c.env.DB, id);
    if (!current) return c.json({ error: 'No delivery with that id.' }, 404);
    const warehouse = await db.getWarehouse(c.env.DB, current.warehouseId);
    if (!warehouse) return c.json({ error: 'No warehouse for this delivery.' }, 500);

    const now = c.get('clock')(warehouse.timeZone);
    const plan = planEvent(current, parsed.data, now.toISOString(), localDate(now, warehouse.timeZone));
    if (!plan.ok) return c.json({ error: plan.error }, 409);

    const last = await db.saveEvents(c.env.DB, id, plan.next, plan.events, c.get('role'), plan.fillReceived, visitor, jpeg ?? null);
    const body: RecordResponse = {
      ok: true,
      kinds: plan.events.map((e) => e.kind),
      undo: visitor && parsed.data.kind !== 'note' ? last : null,
    };
    return c.json(body, 201);
  });

  app.post('/deliveries/:id/undo', async (c) => {
    const parsed = undoBodySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'Say which change to undo.', issues: parsed.error.issues }, 400);
    const visitor = visitorId(c.req.header(VISITOR_HEADER));
    const found = await db.getDelivery(c.env.DB, c.req.param('id'), false, visitor);
    if (!found) return c.json({ error: 'No delivery with that id.' }, 404);

    // Checks the role and the browser again, and that nothing was recorded since.
    const range = lastUndoable(found.events, c.get('role'));
    if (!visitor || !range || range.through !== parsed.data.eventId) {
      return c.json({ error: "That can't be undone any more. Something else was recorded, or your role changed." }, 409);
    }
    await db.saveUndo(c.env.DB, found.record.id, range, c.get('clock')(found.warehouse.timeZone).toISOString(), c.get('role'), visitor);
    return c.json({ ok: true }, 201);
  });

  async function scorecard(env: AppEnv, role: Role, weeks: number): Promise<ScorecardResponse> {
    const to = env.DEMO_TODAY;
    const vendors = await db.listVendors(env.DB, canViewVendorContact(role));
    const deliveries = await db.listForScorecard(env.DB, windowStart(to, weeks), to);
    return buildScorecard(deliveries, vendors, to, weeks);
  }

  app.get('/scorecard', async (c) => {
    if (!canViewScorecard(c.get('role')).allowed) return c.json({ error: 'The scorecard is for buyers and managers.' }, 403);
    const query = scorecardQuerySchema.safeParse(c.req.query());
    if (!query.success) return c.json({ error: 'Weeks must be a whole number from 1 to 26.' }, 400);
    return c.json(await scorecard(c.env, c.get('role'), query.data.weeks));
  });

  app.get('/scorecard.csv', async (c) => {
    if (!canViewScorecard(c.get('role')).allowed) return c.json({ error: 'The scorecard is for buyers and managers.' }, 403);
    const query = scorecardQuerySchema.safeParse(c.req.query());
    if (!query.success) return c.json({ error: 'Weeks must be a whole number from 1 to 26.' }, 400);
    const data = await scorecard(c.env, c.get('role'), query.data.weeks);
    return c.body(scorecardCsv(data), 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="vendor-scorecard-${data.from}-to-${data.to}.csv"`,
    });
  });

  app.notFound((c) => c.json({ error: 'Not found.' }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: 'Something went wrong on our side. Try again.' }, 500);
  });

  return app;
}
