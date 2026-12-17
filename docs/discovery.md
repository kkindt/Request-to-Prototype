# Discovery: vendor delivery tracking

> **Fictional client.** Northfield Provisions and Dana are invented for this
> portfolio project. This is not paid work, and no real company's data is used.
>
> **Status: APPROVED (2026-12-17).** The stakeholder answers were first drafted
> by Claude, then reviewed and approved by Kristopher against his own
> vendor-coordination experience (kept general). Q7 was rewritten from his
> input.

## 1. The request, as written

From Dana, operations manager at Northfield Provisions, a regional food
distributor with three warehouses:

> "Our vendor deliveries are a mess. Half the time we don't know if a shipment
> is late until the line is waiting on it. Can you build us something to track
> this better?"

What the request leaves out: who uses it, what "late" means, where the data
lives, who updates it, and how we'd know it worked.

## 2. Questions to ask before any design

**People**
1. Who feels the problem first when a delivery is late?
2. Who would open this tool every day, and who weekly?
3. Who talks to vendors when a date changes?

**Decisions**
4. What do you do differently when you learn a delivery is late? What would you
   do if you knew earlier?
5. How early is early enough to act?

**Definitions**
6. What does "late" mean: after the expected date, after the dock window, or
   after the line needed it?
7. Is a delivery that arrives on time but short or damaged a problem for this
   tool too?
8. What does a vendor "confirming" a delivery look like today?

**Data**
9. Where do purchase orders and expected dates live today?
10. Who updates an expected date when a vendor calls, and where?
11. How is a delivery recorded as received? Paper, email, a system?

**Consequences and measures**
12. What happens today when a delivery is late? Who gets told, and how?
13. What would you need to see in three months to say this worked?
14. What should this tool definitely not try to do?

## 3. Simulated interview with Dana

**Q1–2. Who feels it, who uses it?**
The receiving leads at the dock feel it first. They're the ones with
a crew and an empty bay. Buyers place the orders and hear from vendors when
dates slip. I look at vendor performance weekly and in quarterly reviews.

**Q3. Who talks to vendors?**
Buyers. Sometimes a vendor calls the dock directly, and then the news
doesn't make it back to the buyer.

**Q4–5. What changes when you know?**
If a lead knows by the start of the shift, they can move the crew,
call the buyer, and tell production to re-sequence. Finding out at 2pm is too
late. Start of shift, around 7am, is the deadline that matters.

**Q6. What is "late"?**
Late is not arrived by the end of the expected date. But what we
really want is "at risk": the vendor never confirmed, or a buyer has heard
something. Vendors are supposed to confirm two days ahead.

**Q7. Short or damaged?**
Yes, log it. A short or damaged delivery hurts the line too, but it is a
different failure from a late one. It does not count against on-time rate. It
counts against the vendor's in-full rate (short) or quality rate (damaged).
*(Confirmed by Kristopher, 2026-12-17.)*

**Q8. What does confirming look like?**
An email or a call to the buyer. Sometimes nothing, and we assume it's
coming.

**Q9–11. Where does the data live?**
POs are in our purchasing system. Expected dates are in the PO, but
updates live in buyers' inboxes. Receiving signs a paper packing slip, and
problems go into an email or a notebook at the dock.

**Q12. What happens today when it's late?**
The lead calls the buyer, the buyer calls the vendor, and someone
emails me. Nobody records why it was late, so we can't see patterns.

**Q13. What would success look like?**
Leads know at the start of the shift what's at risk. Problems get
logged with a reason, quickly, at the dock. I can see on-time rate by vendor
each week without building a spreadsheet.

**Q14. What should it not do?**
Don't replace our purchasing system. Don't make the dock crew type
paragraphs. And don't make me learn another login if you can avoid it.

## 4. Current-state flow

```
Buyer places PO (purchasing system)
  → Vendor confirms by email or phone (sometimes not at all)
  → Date changes live in the buyer's inbox
  → Truck arrives at the dock
  → Receiving checks against the paper packing slip
  → Problems logged on paper or in an email
  → Manager hears about it later, if at all
```

Where it breaks:
- Confirmation status is invisible to the dock.
- Date changes don't reach the people who need them.
- Late and short deliveries leave no record with a reason, so vendor patterns
  can't be seen.

## 5. Problem statement

Receiving leads at Northfield Provisions find out a vendor delivery is late
only when the dock and line are already waiting, because confirmations and
date changes sit in buyers' inboxes and problems are logged on paper. The team
needs one shared view of today's inbound deliveries that flags risk before the
shift starts and records what happened, with a reason, in a few seconds.

## 6. Success measures (for the prototype)

1. A receiving lead can see by 7am which of today's inbound deliveries are at
   risk, and why, in one screen.
2. A late, short or damaged delivery is logged with a reason in under 30
   seconds on a phone (timed by Kristopher).
3. The operations manager sees, by vendor for the last 8 weeks and weighted by
   deliveries: on-time rate, in-full rate and quality rate, with the most
   common late reasons.
4. Every change records who made it and when.

## 7. Working definitions

- **On track:** expected today or later, and confirmed by the vendor.
- **At risk:** expected date is within 2 days and the vendor has not confirmed,
  or a buyer has flagged it.
- **Late:** not arrived by the end of the expected date, in the warehouse's
  local time (confirmed by Kristopher, 2026-12-17).
- **Arrived:** marked arrived at the dock. May also be marked short or damaged.

Scorecard rates (each weighted by deliveries, never averaged across weeks):
- **On-time rate:** arrived by the end of the expected date. Short or damaged
  does not affect it.
- **In-full rate:** arrived with every line's received quantity equal to the
  expected quantity (not short).
- **Quality rate:** arrived without being marked damaged.

The 2-day confirmation window was confirmed by Kristopher on 2026-12-17
("vendors generally need a few days").
