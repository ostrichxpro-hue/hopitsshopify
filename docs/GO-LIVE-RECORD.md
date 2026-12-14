# Go-live record — 14 December 2026

The new theme was published to www.hopits.com at the user's explicit
instruction.

| | |
|---|---|
| Now live (MAIN) | `131173548078` — Hopits D2C by Vivek, Dec |
| Previous live, now UNPUBLISHED | `130129756206` — Fastrr<Vivek> of Hopits - Vivek June 01_Update |
| Repo commit at publish | see `git log -1` on claude/hopits-shopify-d2c-yqz5yy |
| Files verified in sync | 108 of 108 |

## ROLLBACK — one action, instant

Shopify admin → Online Store → Themes → find
**"Fastrr<Vivek> of Hopits - Vivek June 01_Update"** in the theme library →
**Publish**.

It was not modified or deleted, only unpublished. Rolling back restores the
exact theme that was serving before, with its own settings intact. Nothing
about the new theme's files is lost either — it just goes back to unpublished.

## Baseline to judge against

Measured immediately before publishing:

- Orders: 278 in 30 days, 70 in 7 days, **8 already on 14 Dec by 10:37 UTC
  (16:07 IST)**
- Daily orders over the previous 12 days: 3, 6, 9, 10, 10, 9, 6, 9, 8, 11, 9, 8
- Sessions: 1,581–3,000/day, averaging ~1,960

So roughly **9–10 orders/day, ~2,000 sessions/day**. A healthy first evening
should add another 2–4 orders. Zero further orders by ~21:00 IST would be
outside normal variation and is the signal to roll back.

## Known-unverified at publish time

- Fastrr was confirmed working by the user in the theme preview, but no order
  was observed end-to-end through payment on this theme.
- GA4 showed no user data. Shopify was recording ~2,000 sessions/day
  throughout, so GA4 was very likely already disconnected at store level
  BEFORE this theme went live. Check whether GA4 shows users for 13 Dec
  (Shopify counted 2,368 sessions that day); if it shows none, the fault
  predates this theme.

## Safety net shipped with this release

`snippets/checkout-switcher.liquid` carries a dead man's switch: if Fastrr
has not initialised within 8 seconds, Shopify's own checkout button is
restored and Fastrr's dead button hidden. A Fastrr outage therefore costs the
conversion benefit, not the sale.

## Still outstanding (not blockers)

- Five products carry placeholder shoppable videos.
- Search & Discovery has only a Colour filter; Size, Price and Availability
  are not configured.
- Hero slide 2, press logos, Instagram grid, "Shop the look" and the three
  promo cards have no images — all stand down cleanly rather than rendering
  empty.
- Judge.me review requests have never been switched on.
