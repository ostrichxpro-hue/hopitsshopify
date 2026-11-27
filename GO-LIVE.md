# Go-live checklist

Draft theme: **Hopits D2C (Claude draft)** — `gid://shopify/OnlineStoreTheme/131173548078`
Preview: https://www.hopits.com/?preview_theme_id=131173548078
Current live theme: **Fastrr\<Vivek\> of Hopits - Vivek June 01_Update** — `gid://shopify/OnlineStoreTheme/130129756206`

Goal: nothing changes except UI and UX. Checkout stays Fastrr, payments stay
Razorpay, Judge.me keeps working.

---

## 1. Not affected by publishing a theme — no action needed

These are store-level, not theme-level. Swapping the theme cannot change them.

| Thing | Where it lives |
| --- | --- |
| Razorpay | Configured in **both** Shopify Settings → Payments and the Fastrr dashboard, so both checkout paths are covered. No Razorpay code exists in either theme (all 443 live theme files checked). |
| Shiprocket shipping, tracking, COD rules | Shiprocket dashboard |
| Products, variants, metafields, collections | Store data |
| Discounts, customers, orders | Store data |
| Judge.me review *data* | Store data, synced into `judgeme.badge` / `judgeme.widget` product metafields |

## 2. Theme-level — found and fixed

### App embeds (this was the real landmine)

App embeds are stored per theme in `config/settings_data.json` under `"blocks"`.
This theme's `settings_data.json` was written from scratch, so that map was
empty. Publishing as-is would have silently switched off both apps.

The live theme had two enabled. Judge.me is carried across; Meera is dropped
by decision (see section 3).

- `shopify://apps/judge-me-reviews/blocks/judgeme_core/61ccd3b1-…` — kept

Why this mattered for Judge.me in particular: the HTML in the `judgeme.widget`
metafield ships with its own `<style class='jdgm-temp-hiding-style'>
.jdgm-rev-widg{display:none}</style>`, and `judgeme.badge` carries an inline
`display:none`. Without the embed's script to unhide them, both render
**nothing at all** — no error, just gone.

### Fastrr headless checkout

Ported from `snippets/sr-checkout.liquid` and verified against the live file:

- `sellerDomain` uses `{{ shop.domain }}`; the shop's primary domain resolves to
  `www.hopits.com`, identical to the live hardcoded value.
- Same scripts: `channels/shopify.js`, `shiprocket-sns`, `shiprocket-pad`.
  `shiprocketMarketing.js` stays commented out, as live.
- `template: custom-text`, `customText: "Buy it Now"` — matches.
- Button: 40px radius and `#90C379` background — `radius_button` is already 40
  and `--hp-primary` is `#90C379`, so visually identical.
- `snippets/checkout-switcher.liquid`: `Asia/Kolkata` and `Asia/Calcutta` get
  Fastrr and Shopify's button is hidden; everyone else gets Shopify's and
  `.shiprocket-headless` is hidden. Verified in a browser across four
  timezones.

### Mount points — a blocker that was missed and is now fixed

Porting `sr-checkout.liquid` loads Fastrr's script and styles, but Fastrr does
**not** find the product form and inject itself. It fills elements the theme
provides, matched by class and `data-type`. Without them there is no Buy it Now
anywhere, which is exactly what this theme had until it was caught.

The live theme has three anchors; this theme now matches all three:

| Surface | Anchor |
| --- | --- |
| Product page | `<div class="shiprocket-headless" data-type="product">`, inside the product form after add-to-cart, with the `fastrrCollectionPage` and `productUrl` hidden inputs |
| Cart drawer | `<div class="shiprocket-headless" data-type="mini-cart">`, inside the cart form |
| Cart page | `<div class="shiprocket-headless" data-type="cart">`, inside the cart form |

One deliberate difference: the live cart page ships pre-rendered button markup
inside its anchor, while the product and drawer anchors are empty and Fastrr
fills them. Since the empty form demonstrably works on two of three surfaces,
all three are empty here. If the cart page turns out to need the pre-rendered
markup, that is the one spot to check.

The switcher was also hardened. For India it now hides the whole
`.shopify-payment-button` container rather than only its unbranded child. A
browser test across four timezones confirmed the live theme's narrower selector
leaves Shop Pay visible to Indian shoppers — a route straight past Fastrr. It
is latent on the live site only because the payment button block is disabled
there; this closes it properly.

### Shopify dynamic checkout button — divergence, fixed

The live `templates/product.json` has the `accelerated-checkout` block
`"disabled": true`, so no Shop Pay / GPay button appears on the PDP. This theme
defaulted `show_dynamic_checkout` to `true`, which would have put a wallet
button next to Fastrr's and let traffic bypass Fastrr entirely — breaking COD
and the Shiprocket order flow. Now `false` by default and `false` in
`templates/product.json`.

### Other ported integrations

- Shiprocket Eva chatbot (`snippets/sr-chatbot.liquid`)
- Snapmint instalments, mid `7918` (inline in `layout/theme.liquid`)
- Favicon `shopify://shop_images/Icon.jpg`

## 3. Deliberately not carried over

- **GoKwik** (`gokwik.liquid`, `gokwik-buy-now.liquid`, `gokwik-checkout.liquid`)
  — excluded on request. It was already commented out in the live
  `theme.liquid` and its `goEnable` / `mid` settings sit unused, so this changes
  nothing that is currently running.
- **KwikPass** (`kwikpass.liquid`, `kwikpass-add-button.liquid`) — removed by
  decision. Unlike GoKwik, this one is live and active today: it is the OTP /
  one-click login. Customers lose that path and fall back to Shopify's normal
  account and guest flow.
- **Meera** app embed — removed by decision. It was the floating chat pin on the
  right. The Shiprocket Eva chatbot stays, so there is still a chat entry point.
- **Booster SEO** (`booster-seo.liquid`) — not ported. `snippets/meta-tags.liquid`
  writes its own title, description, OG, Twitter and JSON-LD; running both would
  duplicate every tag. Anything Booster does app-side (sitemap, alt text,
  redirects) is unaffected.

## 3a. A silent deploy failure, now fixed

Worth recording, because it hid real work for weeks.

Shopify refuses a theme setting whose `default` is an empty string. The delivery
block's `cod_blocked_prefixes` had `"default": ""`, which made
`sections/main-product.liquid` invalid. Shopify therefore refused every upsert
of that file, and refused `templates/product.json` too, because it referenced
block types the last valid section did not define.

`themeFilesUpsert` reported each of these refusals as success: empty
`userErrors`, empty `upsertedThemeFiles`. So the PDP conversion blocks
(`size_help`, `payments`, `addons`, `delivery`) had never actually reached the
theme, while every deploy looked like it worked. `theme_commit` reports the
error properly, which is how it surfaced.

Separately, `themeFilesUpsert` with a URL body later failed to apply seven
files that had no schema to validate at all, including plain CSS and JS, again
reporting success. So the URL upsert path is not trustworthy in general here.

Three lessons for this repo: never give a setting a blank default; deploy with
`theme_bash` plus `theme_commit`, which reports real errors; and verify every
deploy by reading file sizes back rather than trusting the response.

## 4. Verified by rendering (desktop and mobile)

- Homepage, PDP and footer render correctly.
- All four PDP conversion blocks appear in the right order: sizing
  reassurance under the size grid, payment line, add-on charms, pincode
  delivery check.
- No Shopify wallet button on the PDP — "Add to cart" only, matching live.
- **Judge.me**: no review widget or stars on the draft. The *live* theme's same
  PDP was rendered for comparison and shows none either. This product has zero
  reviews, so Judge.me is hiding both. Behaviour is identical to live; nothing
  is broken.

## 5. Differences from live that remain, spotted while comparing

- ~~Welcome offer code.~~ **Done.** HOP100 is a Fastrr code configured in
  Shiprocket, not a Shopify discount, so publishing never threatened the code
  itself — only the PDP box that advertises it. An "Offer code" block now
  renders that box under the add-to-cart button, with tap-to-copy. Title,
  description, code and hint are all block settings, and the block can be used
  up to three times for stacked offers. Verified rendering.
- Live shows a "24-hour delivery active for Delhi & Gurugram" badge; this theme
  has a pincode delivery checker instead, which covers more ground.
- Live has real press logos (IndianRetailer); this theme still has placeholders.
- Live has the Meera chat pin; removed here by decision.

## 6. Before publishing

- [ ] Ask Shiprocket support whether Fastrr needs anything re-enabled for a new
      theme on this store. Usually no — it reads `#sellerDomain` from the page.
- [ ] Open the preview on a real phone and put one product through to Fastrr's
      checkout screen. Don't pay; just confirm Fastrr opens with the right cart
      and price. This is the one thing a screenshot cannot prove, because
      Fastrr's button is injected by its own script against the live domain.

## 7. Publishing, and rollback

Publish from Online Store → Themes. The current theme stays in the store as an
unpublished theme, so rollback is one click.

Immediately after publishing:

- [ ] Re-open Theme settings → App embeds and confirm Judge.me is toggled on,
      and that Meera and KwikPass are off. The Judge.me entry was written by
      hand using the app-block UUID from the live theme; if the app has shipped
      a new block version since, Shopify may ignore a stale UUID. Toggling it in
      the editor rewrites it correctly.
- [ ] Place one real order end to end.
- [ ] Watch orders for the first hour.

## 8. Still open (UI only, not function)

- Instagram handle never supplied; tiles are placeholders at 1080×1350.
- Hero, promo card, shoppable-image and press-logo photography are placeholders.
- "Exclusive designs" still points at `shop` and duplicates Best sellers / New in.
- Free shipping threshold is ₹999 against an AOV of ₹1,754 — a margin decision.
- Zero reviews across 4,175 orders: Judge.me review *requests* are not switched
  on. This is why no review widget shows on either theme. Worth fixing
  regardless of the theme — it is the single cheapest conversion win available.

## 8a. Shoppable video

Added after the go-live audit, so it needs its own checks.

**Where the videos live.** A new product metafield, `custom.shoppable_video`
(file_reference, videos only), matching the existing `custom.a_plus_1..3`
pattern. This was the one store-side change: an additive metafield definition,
nothing existing was touched. Keeping the clip on the product means the
homepage rail and the product page cannot drift apart, and the link, title and
price come straight from the product.

**Homepage.** A "Shoppable video" section with product blocks. 2.2 cards on a
phone, 5 on desktop. Products without a reel are skipped, so the rail can be
set up before every clip is uploaded. Tapping a card opens a full-screen
vertical viewer: scroll-snap, one clip per screen, product image, title and
price pinned over the video, muted autoplay with a mute toggle.

**Product page.** The same clip as a "See it in motion" section, between the
buy area and the A+ imagery, opening the same viewer.

**Product description** now starts collapsed, which is what shortens the page
enough to reach the A+ imagery and the video without a long scroll. It is a
block setting if that ever needs reversing.

### Placeholder content to replace

Five products were given a reel so the feature could be verified. The clips
came from videos already in Content → Files, **not** from footage chosen for
these products, so they should be swapped for the real thing:

- `trotter-peach-butterfly-ballerinas`
- `surge-flutter-by-kicks-sports-shoes-for-girls`
- `explorer-wings-of-gold-loafers`
- `beige-butterfly-ballerinas-flat`
- `gardenia-beige-floral-ballerinas`

To add a reel to any other product: upload a vertical clip to Content → Files,
set that product's **Shoppable video** metafield to it, then add a block to the
homepage section. Nothing else is needed.

### What was and was not verified

Verified: both breakpoints render; the viewer opens on the reel that was
tapped rather than the first; slides build with the right titles, prices and a
"Sold out" CTA where the product is unavailable; body scroll locks and
releases; Escape closes; the mute toggle flips; no JS errors. The interaction
was driven in a browser against a local harness, since this container cannot
reach the storefront.

Not verified: actual video playback from Shopify's CDN, and autoplay behaviour
on a real iOS device. Worth one pass on a phone before publishing.

## 9. Apps left installed

Removing KwikPass and Meera from this theme stops them rendering, but both apps
stay installed on the store and may still be billing. Uninstall them from Apps
in the Shopify admin if they are not wanted anywhere. Do that **after** the new
theme is published and confirmed, not before — uninstalling an app can strip its
metafields.

## 10. Incidental fix

The live theme references `custom-hopits.css` and `custom-hopits.js`, neither of
which exists in it — two 404s on every page load today. Not carried over, so
publishing removes them.
