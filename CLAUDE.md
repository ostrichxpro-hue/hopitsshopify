# Hopits theme — working rules

## The store is LIVE

`www.hopits.com` serves theme **`gid://shopify/OnlineStoreTheme/131173548078`**
("Hopits D2C by Vivek, Dec"), published 14 Dec 2026. It takes roughly 9-10
orders and 2,000 sessions a day. Treat every change as a change to a shop that
is trading.

Rollback, if a change goes wrong: Shopify admin → Online Store → Themes →
publish **`130129756206`** ("Fastrr<Vivek> of Hopits - Vivek June 01_Update").
It is unpublished but intact.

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
- Payments are Razorpay and COD. COD is the majority flow.

Test any checkout change in a browser with timezone emulation across three
cases: India + Fastrr loads, India + Fastrr never loads, outside India.

---

## Conventions

- Branch: `claude/hopits-shopify-d2c-yqz5yy`.
- Colour option values are normalised: `Multicolor`, `Navy Blue`,
  `Lemon Turquoise`, `Pink & White`. Keep new ones consistent.
- Baby sizes use the no-space form: `9-12M`, not `9-12 M`. SKUs match.
- Shoe size option is named `Shoe size`; colour is `Color`.
