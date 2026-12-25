# Design notes

Decisions made while building the prototype, and why. Discovery decisions
(what to build) are in `discovery.md` and `brief.md`. This file covers how.

> Fictional client, synthetic data. See the README.

## Figma step: done after the first build

The plan puts a short Figma file (Today board at phone and desktop width,
the mark-short flow) before the build. The first build skipped it, because
Figma access wasn't settled yet. The screens were designed in code from the
brief's layout rules instead: dock-first, one column on a phone, 44px
targets, status as icon plus word, most urgent group first.

The [Figma file](https://www.figma.com/design/8GOepobMV5eqr7M3jXSQZW) was
made on 22 Dec 2026. Claude Code drew it from the running first build, so it
records the built screens. It is not the design they were built from. It has
the board at both widths, the mark-short flow in five steps (with the
missing-reason error), and components that use the app's color and spacing
tokens. It's the starting point for design changes from here.

Where it differs from the app:
- Light theme only. The Figma plan allows one set of variable values.
- Inter and Roboto Mono stand in for the device's system fonts, so some
  lines wrap differently.

## Images on short and damaged reports

Kristopher added an optional image to the mark-short dialog in Figma. How it
works:

- The browser redraws the picture as a JPEG, at most 1280px on its long side
  and about 300 KB. That also drops the file's metadata, such as where a
  phone photo was taken.
- It's saved in D1 in its own table, in the same batch as the event. D1 keeps
  the prototype to one database. A real system would use file storage (R2).
- **Only the browser that added an image can see it.** The live demo is public
  and has no sign-in, so showing every upload to every visitor would let
  anyone put any picture on the page. Each browser makes a random id and
  sends it in an `X-Demo-Visitor` header. Switching role in the same browser
  still shows the image, so the receiving lead to buyer handoff can be
  demonstrated. Like the role header, this is not sign-in.

"Split shipments" counts as short, like the other three reasons, so it lowers
the vendor's in-full rate and not its on-time rate.

## Typed text is private, and the demo resets every night

The live demo is public and has no sign-in, so two things follow:

- **Text a visitor types is only sent back to their own browser**, by the same
  rule as images. Other visitors see that text was added, not what it says.
  Typed text is in its own column (`note`). `detail` holds only text the app
  or the seed wrote, which everyone sees. The changes themselves (arrived,
  short, a new date) are shared.
- **Every night at 09:00 UTC, everything visitors recorded is deleted.** A
  Cron Trigger rebuilds only the deliveries that were touched, from the seed
  events in the log. It takes four statements however busy the day was,
  because the free plan limits a scheduled run to 10 ms of CPU time. It only
  runs when `DEMO_TODAY` is set, so a real deployment would never clear data.

## Undo

Marking arrived is one tap, so a mis-tap needs a way back. Undo is in the
confirmation message and, with no time limit, in the delivery's history.

- Nothing is erased. The original event stays, marked "(undone)", and the undo
  is an event of its own. The delivery is then rebuilt from the events that
  still count.
- Only the last change can be undone, because undoing an older one could
  contradict what came after it. Notes don't count as changes.
- Only the browser that made the change can undo it, and only in a role that
  could make it.
- "Mark short" on a truck not yet marked arrived records two events in one
  tap, so undo takes back both.

## Late deliveries ask why

"No reason logged" was the most common late reason in the seed data, and the
app would have led to the same gap: a reason was only recorded if a buyer
changed the date first. Now marking a late delivery arrived, short or damaged
asks why, using the same list as date changes. It is optional, because the
dock may not know. If the buyer and the dock both gave a reason, the later
one counts. Deliveries that aren't late are still one tap.

## The status rule lives in one file

`src/shared/status.ts` holds the rule agreed in discovery: vendors confirm 2
days before the expected date; late means not arrived by the end of the
expected date in the warehouse's local time; at risk means inside the 2-day
window without a confirmation, or flagged by a buyer. The Worker uses it to
build every response. The client uses the same file for the group names and
the rule text shown under each group heading. Status is never stored.

Order of precedence: Arrived, then Late, then Flagged, then Unconfirmed in the
window, then On track. Late wins over a buyer's flag because the truck is
already overdue.

## On time is measured against the first promised date

When a buyer changes the expected date, the board uses the new date (that's
when the dock should expect the truck), but the scorecard still measures on
time against `original_expected_date`. Otherwise a vendor could stay "on
time" by calling ahead every time. The date change records the reason,
which feeds the "why deliveries were late" table. Claude proposed this
during the build; Kristopher confirmed it on 23 Dec 2026, because the revised
date and its reason show why a delivery was delayed.

## Three rates, never averaged

On time, in full and no damage are each hits over total across every
delivery in the 8-week window. Weekly rates are shown, but the 8-week figure
is never an average of them (Project 1's rule). Short and damaged deliveries
count against in full and no damage, not against on time (agreed in
discovery). A delivery that is past due and still missing counts as late,
but not in the in-full or damage rates, because nothing arrived to check.

## Marking short or damaged also marks it arrived

At the dock, finding a short delivery means the truck is here. So "Mark
short or damaged" on a delivery not yet marked arrived records two events,
arrived and short, in one tap. This keeps the timed task (under 30 seconds)
to one dialog.

## Event log with a projection

Every change is a row in `delivery_events` with who (role) and when. The
columns on `deliveries` (expected date, confirmed, arrived, flagged, short,
damaged) are a projection of those events, written in the same D1 batch.
Reads stay simple and the history is complete.

## Permissions

| Action | Receiving lead | Buyer | Manager |
|---|---|---|---|
| Mark arrived, short, damaged | Yes | No | No |
| Record confirmation, change date, flag, remove flag | No | Yes | No |
| Undo the last change | Own actions | Own actions | No |
| Add a note | Yes | Yes | Yes |
| Vendor scorecard and CSV | Hidden | Yes | Yes |
| Vendor contact details | Left out of the data | Yes | Yes |

The policy is `src/shared/permissions.ts`, with the same allow / hide /
explain shape as the Project 2 library. The Worker checks it on every write
and shapes reads with it (contact details are removed from the JSON, not
hidden in the page). The client uses it only to decide what to draw. On the
dock screen, actions a role can't take are left out rather than shown
disabled, to keep cards short; the page says in one line what each role can
do.

The role travels in an `X-Demo-Role` header from the role switcher. That is
a demo stand-in for sign-in and is not security: anyone can send any role.
The app and the README both say so.

## The demo clock

The seed data is fixed around 17 Dec 2026 (`DEMO_TODAY` in `wrangler.jsonc`),
so the demo doesn't go stale. The Worker treats "now" as the real time of
day at the warehouse, moved onto that date in the warehouse's own time zone.
An earlier version moved the UTC date instead, which showed the previous
day's board to anyone in the US evening (see the build log). A real
deployment would drop `DEMO_TODAY` and use the real clock.

## Reused from Project 2, and where it didn't fit

Copied into `src/client/ui/` (Project 2 is not published as a package):
tokens, base styles, Button, StatusBadge, EmptyState, Alert, Toast, Dialog,
FormField, TextField, Select, RadioGroup, CheckboxGroup (for its shared
styles and option type), ErrorSummary, DataTable, and the icons, announce and
focus helpers. All used as they were.

Where it didn't fit:
- `EmptyState` only takes heading levels 2 to 4, so the page-level empty and
  no-permission screens put their own `h1` above it.
- Project 2's `permissions.ts` lives in the client. Here the rule must be
  shared with the Worker, so the same Decision shape was re-declared in
  `src/shared/permissions.ts` instead of importing the client copy.
- The Dialog focuses its close button first, which is the library's
  behavior. For the flag dialog the note box would be a better first stop;
  left as is to keep the component unchanged.

## Platform: Vite plugin 1.x and Wrangler

At build time the newest Cloudflare Vite plugin (2.x, released 8 Dec 2026)
no longer reads `wrangler.jsonc` and expects a new `cloudflare.config.ts`
with the new `cf` CLI. Its migration left manual steps for D1 migrations,
and D1 migration commands in `cf` need a database id rather than a name.
Cloudflare's own React template still uses Wrangler and plugin 1.x, and
1.72.2 (11 Dec 2026) supports Vite 8. So the project pins plugin 1.72.2 and
deploys with Wrangler, which also works with Workers Builds' default
`npx wrangler deploy`. Moving to `cloudflare.config.ts` is in
`next-steps.md`.

## Hash routing

Three pages (`#/`, `#/delivery/:id`, `#/scorecard`) don't need a router
library. Focus moves to the new page's `h1` on every navigation.
