# Request to Prototype: notes for Claude

Read this first in every session. The project brief and session logs live in
the Claude project files (`claude/CLAUDE.md` there has the full rules). This
is the short version for working in the repo.

## What this is
Project 3 of 3 portfolio projects for Kristopher Kindt. A vague business
request ("we need a better way to track vendor deliveries") taken to a
deployed prototype: discovery, design, a Claude Code build, and an honest
build log. The client, Northfield Provisions, is fictional.

## Ground rules
- Synthetic data only. Never use or imply real data, code, schemas or names
  from any past employer.
- `docs/discovery.md` and `docs/brief.md` are signed off and are the source
  of truth for what to build. Scope creep goes in `docs/next-steps.md`.
- Every build step gets an entry in `docs/build-log.md`. Never present
  generated code as hand-written, or the reverse. Claude's own fixes go under
  "Corrected before handover", Kristopher's under "Changed by hand".
- Accessibility wording: "checked as listed", never "compliant". The role
  header is not security; say so.
- Seed data stays minimal and invented until Kristopher outlines his own.

## Commands
```bash
npm install
npm run db:migrate:local   # create and seed the local D1 database
npm run dev                # Vite dev server with the Worker in workerd
npm run check              # typecheck, lint, tests, build
npm run build && npx vite preview --port 4173   # then, in another shell:
CHROMIUM_PATH=/path/to/chrome npm run check:app # axe, targets, states, keyboard flow, screenshots
npm run seed               # regenerate migrations/0002_seed.sql (fixed seed)
npm run deploy             # build, wrangler deploy, apply remote migrations
```
Reset local data: delete `.wrangler/state`, then `npm run db:migrate:local`.

## Architecture
- `src/shared/` is used by both sides and imports neither (oxlint enforces
  it): `status.ts` (the one status rule), `permissions.ts`, `schemas.ts`
  (Zod), `scorecard.ts` (weighted rates), `dates.ts` (local dates and the
  demo clock), `csv.ts`, `reasons.ts`, `types.ts`.
- `src/worker/`: `app.ts` (Hono routes, role check on every write), `db.ts`
  (every query, bound parameters only), `events.ts` (pure state rules).
  Tests use `test/d1.ts`, a D1 stand-in over Node's SQLite.
- `src/client/`: `App.tsx` shell, `TodayBoard.tsx`, `DeliveryActions.tsx`,
  `DeliveryDetail.tsx`, `VendorScorecard.tsx`. `ui/` is copied from Project 2;
  change it only with a build-log note.
- Status is never stored. Every change is an event; `deliveries` columns are
  a projection written in the same batch.

## Platform
Cloudflare Worker with static assets and D1, deployed with Wrangler and the
Cloudflare Vite plugin pinned to 1.x (2.x needs `cloudflare.config.ts`; see
`docs/design-notes.md`). Check Cloudflare's docs before changing any of this.
