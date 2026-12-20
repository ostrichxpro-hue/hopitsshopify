# Hopits theme — working rules

## The store is LIVE

`www.hopits.com` serves theme **`gid://shopify/OnlineStoreTheme/132021190702`**
("Hopits D2C by Vivek - 20 Dec fastrr fix"), published 20 Dec 2026. It takes
roughly 9-10 orders and 2,000 sessions a day. Treat every change as a change to
a shop that is trading.

Rollback, if a change goes wrong: Shopify admin → Online Store → Themes →
publish **`132015521838`** ("Hopits D2C by Vivek - 19 Dec coupons"). It is the
theme this one was duplicated from, so it is identical apart from the Fastrr
fix, and it is unpublished but intact. Older fallbacks: `132015161390`
("Hopits D2C by Vivek - 19 Dec"), `132001071150` ("Hopits D2C by Vivek -
18 Dec"), `131173548078` ("Hopits D2C by Vivek, Dec") and `130129756206`
("Fastrr<Vivek> of Hopits - Vivek June 01_Update").

⚠️ **Every one of those fallbacks still has the dead Buy It Now described under
RULE 3.** Rolling back to any of them restores that bug: in the cart drawer,
Indian shoppers get no working way to pay. If a rollback is genuinely needed,
port the `hpFastrrBuy` definition from `assets/theme.js` into the theme you roll
back to, in the same session.

Each duplicate-and-publish leaves the previous theme behind as a rollback, so
the theme list grows. Prune the oldest once a release has held for a few days.

Because the theme is live, a `theme_commit` is saved as a version but is NOT
shown to customers until the theme is published again. Say so when you commit,
and do not publish without the user asking.

---

## RULE 1 — Never push merchant-owned files. Pull them only.

These files are written by the **Shopify theme editor** whenever the merchant
changes a banner, an image, a heading, a menu, a colour or any section setting:

```
templates/*.json            <- index.json holds every homepage banner
sections/header-group.json
sections/footer-group.json
config/settings_data.json
```

The copies in this repo are a **snapshot taken at some past moment**. They go
stale the instant the merchant touches the theme editor.

**Pushing any of them destroys the merchant's work without warning.** Writing
`templates/index.json` from this repo replaces every hero image, every promo
card, every section setting with whatever was true when the snapshot was taken.
The banners simply vanish. This has already been a problem on this project and
the merchant has asked explicitly for it not to happen again.

So:

- **Pull**: read these files off the theme into the repo whenever they differ.
  That is always safe.
- **Push**: do not. Not as part of a bulk sync, not "while you're in there",
  not because the repo looks out of date.

If a push to one of them is genuinely unavoidable — say a template needs a new
section that cannot be added from the editor — then:

1. Pull the live version first.
2. Apply the change **to that pulled version**, surgically, as a line-level
   edit. Never from the repo's stale copy.
3. Show the merchant the exact diff and get a yes before committing.

Code files (`*.liquid`, `assets/*.css`, `assets/*.js`, `locales/*.json`,
`config/settings_schema.json`) are developer-owned. Push those freely.

### theme_bash's sandbox goes stale. Never trust it alone.

The sandbox is checked out once and does NOT refresh when the merchant edits
the theme. It will keep showing you the old file for the rest of the session,
with no warning. This has already caused real damage once: the merchant's
banner edits were reported back to them as "not saved" when they had saved
fine, because the sandbox was showing a copy from before their edit.

Before telling anyone a file is unchanged, and before any publish, check the
Admin API, which always reflects Shopify's current state:

```graphql
{ theme(id: "gid://shopify/OnlineStoreTheme/131173548078") {
    files(filenames: ["templates/index.json"], first: 1) {
      nodes { filename size checksumMd5 updatedAt } } } }
```

`size` and `checksumMd5` are the plain file bytes and md5, so they compare
directly against a local `wc -c` / `md5sum`.

**`body.content` does NOT round trip to the stored bytes. Not for any JSON
file.** It prepends Shopify's auto-generated header; for settings_data.json it
also merges in a presets block from settings_schema; and for templates it
re-serialises the JSON in its own layout. A template the theme editor wrote at
14,463 bytes came back as 23,690 bytes of the same data, because the editor
writes arrays compactly and the API expands them one entry per line.

The practical consequence is severe: **once the merchant edits a template in
the theme editor, a session whose sandbox predates that edit cannot resync it.**
The content can be read, but not reproduced byte-for-byte, so the sandbox's
stale copy is the only copy that session can publish. Publishing then rolls the
merchant's edit back.

So when `theme_publish` reports `changed_on_shopify` on a template, do NOT try
to rebuild the file from `body.content` and do NOT use `force`. Say so, and
either have the merchant make the change in the theme editor (which writes to
the live theme at once and needs no publish), or wait for a session whose
sandbox is checked out after their edit.

### Publishing: what actually happens, and the safe way to do it

`theme_publish` does NOT refuse when the merchant has edited the theme. On
18 Dec it returned `published: true`, `userErrors: []`, `rejectedReason: null`
and overwrote `templates/index.json`, destroying a homepage edited seven hours
earlier. There is no guard. Do not expect one.

**The mechanism.** A publish re-applies every file THIS session has committed
to that theme. Files you never committed are left alone — `settings_data.json`
and the two section groups sat untouched through four publishes. The trap is a
merchant-owned file you committed *earlier in the session*: it stays in the
committed set and is re-applied by every later publish, silently reverting
whatever the merchant did in between. Committing `index.json` once poisons
every publish from that session onwards.

You also cannot read the merchant's file out of the sandbox to fix it: the
sandbox's checkout of a JSON file is the API-served form — expanded layout plus
the `/* */` header — not the stored bytes. The theme editor writes compact JSON.
A homepage stored at 14,332 bytes checks out at 23,590.

**So: duplicate, work, publish the duplicate.** This is the safe pattern and it
needs no transcription:

1. `themeDuplicate` the live theme. The copy holds the merchant's templates,
   settings and section groups as its own stored bytes, byte-for-byte.
2. Work on the duplicate. Touch only developer-owned files. Confirm the
   merchant-owned files are absent from the `pending` list before committing.
3. Compare the duplicate's merchant-owned files to the live theme by md5 — they
   must be identical — and check the live `index.json` has not moved since the
   duplicate was made.
4. Commit and publish the duplicate. It becomes live with the merchant's work
   intact; the old theme stays as an exact rollback.
5. Update the theme ID at the top of this file.

`force: true` is never the answer. Neither is rebuilding a template from
`body.content`.

### Checking sync without breaking anything

Compare by hash, pull what differs, push nothing:

```
# on the theme
find . -type f | sed 's|^\./||' | sort | while read f; do
  case "$f" in
    *.json) if [ "$(head -c2 "$f")" = "/*" ]; then
              echo "$(sed '1,/\*\//d' "$f" | sed '1{/^$/d}' | md5sum | cut -d' ' -f1) $f"
            else echo "$(md5sum < "$f" | cut -d' ' -f1) $f"; fi ;;
    *) echo "$(md5sum < "$f" | cut -d' ' -f1) $f" ;;
  esac
done
```

Shopify prepends an auto-generated `/* ... */` header to JSON files it writes;
strip it before comparing, as above, or every JSON file looks changed.

After writing any file to the theme, read its md5 and byte count back and
compare against local. Do not assume a write landed.

---

## RULE 2 — Sections stand down when they have no image

Several homepage sections render nothing rather than an empty shell. This is
deliberate and it reverses itself the moment content is added — no code change
needed. If the merchant asks "where did my section go", it is one of these:

| Section | Hidden when | Returns when |
|---|---|---|
| `logo-list` ("As featured in") | no block has an image | any logo uploaded |
| `follow-us` (@hopits) | no block has an image | any photo uploaded |
| `shoppable-image` ("Shop the look") | section image unset | image set |
| `image-with-text` | section image unset | drops the media column only; copy still shows |
| `promo-cards` | never hidden | image-less cards take a brand pastel and dark ink |
| `hero` slide | **some** slides have images and this one does not | give it an image, or remove images from all slides |

The hero rule is the one that can surprise. A deliberately text-only slide
sitting alongside photographic slides will be hidden. If the merchant wants a
text-only slide in a photo slideshow, remove the auto-hide in
`sections/hero.liquid` (`require_image` / `skip_slide`) rather than telling
them it cannot be done.

---

## RULE 3 — The checkout path is revenue. Be careful.

- Indian traffic checks out through **Shiprocket Fastrr**, not Shopify's
  checkout. `snippets/checkout-switcher.liquid` hides Shopify's button for
  Indian timezones.
- That switcher carries a **dead man's switch**: if Fastrr has not initialised
  within 8 seconds, Shopify's checkout is restored. Do not remove it. Without
  it, a Fastrr outage leaves shoppers with no way to pay at all.
- `snippets/sr-cart-button.liquid` ships Fastrr's cart button in the markup
  rather than waiting for injection, because the drawer re-renders after every
  add-to-cart and wiped the injected button.
- Mount points Fastrr needs: `data-type="product"` (inside the product form),
  `data-type="cart"`, `data-type="mini-cart"`.
- **Never put a `<script>` inside the cart drawer, or any region the theme
  re-renders.** `theme.js` refreshes the cart with
  `root.innerHTML = incoming.innerHTML`, and a script inserted that way is
  parsed into the DOM but **never executed**. It looks present in devtools and
  is not running.

  This has already cost real orders. The drawer's Fastrr button calls
  `onclick="hpFastrrBuy(event)"`; the function was defined in a `<script>`
  inside `snippets/sr-cart-button.liquid`, right next to the button. After any
  add to cart the drawer re-rendered, the definition never ran, and the click
  threw `hpFastrrBuy is not defined` and did nothing. Because Shopify's own
  button is hidden for Indian timezones, those shoppers had no way to pay at
  all. It only worked when the page was loaded fresh with items already in the
  cart, which is why it looked intermittent. Live from 12 Dec, found 20 Dec.

  `hpFastrrBuy` now lives in `assets/theme.js`. Anything the re-rendered markup
  calls belongs there too.
- Payments are Razorpay and COD. COD is the majority flow.
- **Coupon codes live in two separate places and do not sync.** Shiprocket
  Fastrr has its own coupon engine; Shopify Discounts is a different list. As of
  19 Dec, `HOP100` exists only in Fastrr and `HOP2` (buy any 2, flat ₹150 off)
  only in Shopify. A code advertised on the storefront but missing from Fastrr
  fails for Indian traffic, which is nearly all of it. Create a new code in both
  before advertising it.
- The storefront only *advertises* codes. The coupon flip bar and the cart both
  read `settings.coupon_list` (Theme settings → Offers & coupons), one line per
  coupon: `CODE | offer text | minimum items | minimum spend`. The minimums are
  the theme's own display logic — they decide whether the cart shows a coupon as
  usable or greyed with "Add 1 more item". They do NOT enforce anything; the
  real conditions live in Fastrr and in Shopify Discounts, so keep the three in
  step by hand.

Test any checkout change in a browser with timezone emulation across three
cases: India + Fastrr loads, India + Fastrr never loads, outside India.

---

## Conventions

- Branch: `claude/hopits-shopify-d2c-yqz5yy`.
- Colour option values are normalised: `Multicolor`, `Navy Blue`,
  `Lemon Turquoise`, `Pink & White`. Keep new ones consistent.
- Baby sizes use the no-space form: `9-12M`, not `9-12 M`. SKUs match.
- Shoe size option is named `Shoe size`; colour is `Color`.
