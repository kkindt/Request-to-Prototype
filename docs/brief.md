# Brief for sign-off: Northfield Provisions delivery tracker

> Fictional client and stakeholder, invented for a portfolio project.
> **Status: SIGNED OFF by Kristopher (standing in for Dana), 2026-12-17.**

## The problem
Receiving leads learn a delivery is late only when the dock and line are
already waiting. Confirmations and date changes sit in buyers' inboxes, and
problems are logged on paper, so nobody can see vendor patterns.

## What we will build
A working web prototype, deployed, with a real database, that answers one
question well: **which deliveries are at risk today, and why.**

- **Today board** for a chosen warehouse and date, grouped as At risk, Late,
  On track, Arrived. Phone first, for use at the dock.
- **Quick actions:** mark arrived (one tap), mark short or damaged with one
  reason, update expected date with a note. Each records who and when.
- **Delivery detail** with items, dates and a history timeline.
- **Vendor scorecard:** over 8 weeks, weighted by deliveries: on-time rate,
  in-full rate (short deliveries) and quality rate (damaged deliveries), with
  top late reasons and CSV export.
- **Three roles** (receiving lead, buyer, manager) chosen from a role switcher.

## How we will know it worked
1. At-risk deliveries visible by 7am in one screen.
2. A short delivery logged with a reason in under 30 seconds on a phone.
3. Weekly on-time, in-full and quality rates by vendor without a spreadsheet.
4. Every change shows who and when.

## What we will not build (and why)
| Not in the prototype | Why | Next step size (rough) |
|---|---|---|
| Real login | Role switcher is enough to show permissions; stated in the app | 2–3 days |
| Vendor confirm link | Valuable, but adds an external user and security surface | 3–5 days |
| Email or text alerts | Need real contacts and delivery rules first | 2–4 days |
| Purchasing or ERP integration | Depends on the client's system; seed data stands in | 1–3 weeks |
| Route tracking, carrier APIs, inventory | Different problem | Not estimated |
| Native mobile app | Web app works on a phone at the dock | Not planned |

## Assumptions
- Vendors are expected to confirm 2 days before the expected date. *(confirmed)*
- Short and damaged deliveries do not count against on-time rate; they count
  against in-full and quality rates. *(confirmed)*
- "Late" uses the warehouse's local time. *(confirmed)*

## Sign-off
- [x] Kristopher (as Dana) approves the problem, scope and measures. Signed off 2026-12-17.
