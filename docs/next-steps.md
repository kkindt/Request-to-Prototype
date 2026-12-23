# Next steps for the client

What we chose not to build in the prototype, with rough effort, as it would
be handed back to Northfield Provisions (a fictional company). Estimates are
for one developer who knows this codebase, and assume the client's systems
are available to test against.

| Next step | Why it was left out | Rough effort |
|---|---|---|
| Real sign-in (company SSO) replacing the role switcher | The switcher shows the permission model; real auth needs the client's identity provider | 2 to 3 days |
| Vendor confirm link (no login, signed token, confirm or propose a new date) | Valuable, but adds an outside user and a security surface | 3 to 5 days |
| Daily 6:30 AM at-risk summary email to receiving leads | Needs real contacts and agreed send rules | 2 to 4 days |
| Text alert when a delivery turns late | Same as above, plus SMS costs and opt-in | 2 to 3 days |
| Purchasing or ERP integration for POs and lines | Depends on the client's system; seed data stands in | 1 to 3 weeks |
| Received quantities per line at the dock (count, not just short) | The prototype records short with a reason; line counts were not a discovery ask | 2 days |
| Delivery images visible to the whole team | Needs sign-in first; the public demo shows an image only to the browser that added it. Includes moving images to file storage | 1 to 2 days, after sign-in |
| Manager-tunable at-risk window (2 days today) | One agreed rule is easier to trust first | 1 day |
| Route tracking, carrier APIs, inventory levels | A different problem from the one in the brief | Not estimated |
| Native mobile app | The web app works on a phone at the dock | Not planned |

## Platform follow-ups (not client-facing)

- Move from `wrangler.jsonc` and Cloudflare Vite plugin 1.x to
  `cloudflare.config.ts` and plugin 2.x once D1 migrations have a clear path
  there (see `design-notes.md`).
- Drop the demo clock (`DEMO_TODAY`) in any real deployment.
