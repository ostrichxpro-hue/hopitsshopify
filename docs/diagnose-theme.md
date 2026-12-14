# Diagnosing: no orders + no GA4 on the new theme

Run this in your own browser (you're in India, so you hit the Fastrr code path;
a test from outside India does not).

## URLs

Live theme (working):   https://www.hopits.com/?preview_theme_id=130129756206
New theme (broken):     https://www.hopits.com/?preview_theme_id=131173548078

Do it on **three pages each**: home, any product page, and the cart with at
least one item in it.

## The check

Open DevTools (F12) -> Console, paste this, press Enter:

```js
(() => {
  const srcs = [...document.scripts].map(s => s.src).filter(Boolean);
  const vis = el => el && getComputedStyle(el).display !== 'none' && el.offsetParent !== null;
  const out = {
    page:               location.pathname,
    theme:              window.Shopify?.theme?.id,
    themeName:          window.Shopify?.theme?.name,
    timezone:           Intl.DateTimeFormat().resolvedOptions().timeZone,

    // --- analytics ---
    webPixelsManager:   srcs.some(s => s.includes('web-pixels-manager')),
    trekkie:            typeof window.trekkie,
    gtagFn:             typeof window.gtag,
    dataLayerLength:    Array.isArray(window.dataLayer) ? window.dataLayer.length : 'absent',
    googleScripts:      srcs.filter(s => s.includes('googletagmanager.com')),

    // --- fastrr / checkout ---
    fastrrScripts:      srcs.filter(s => s.includes('pickrr.com')),
    shiprocketEvents:   typeof window.shiprocketCheckoutEvents,
    buyCart:            typeof window.shiprocketCheckoutEvents?.buyCart,
    mounts:             [...document.querySelectorAll('.shiprocket-headless')]
                          .map(d => ({ type: d.dataset.type, injectedChildren: d.children.length })),
    fastrrButtons:      [...document.querySelectorAll('.sr-headless-checkout')]
                          .map(b => ({ visible: vis(b) })),
    shopifyCheckoutBtn: [...document.querySelectorAll('button[name="checkout"]')]
                          .map(b => ({ visible: vis(b) })),
    paymentButtons:     [...document.querySelectorAll('.shopify-payment-button')]
                          .map(b => ({ visible: vis(b) })),
  };
  console.log(JSON.stringify(out, null, 2));
  copy?.(JSON.stringify(out, null, 2));
  return out;
})()
```

It copies the result to your clipboard. Send me both sets.

## What each answer would mean

**`webPixelsManager: false` on the new theme, `true` on live**
Shopify's pixel loader isn't starting. That is the GA4 cause, and it points at
something in our `<head>` interfering with `content_for_header`.

**`webPixelsManager: true` on both**
The theme is not the GA4 cause at all. GA4 is then either a reporting-lag
artefact (standard reports lag 24-48h -- only Realtime shows same-day), or it
is wired as a custom pixel under Settings -> Customer events, which is
store-level and unaffected by which theme is live.

**`fastrrScripts: []` on the new theme**
Fastrr's script is being blocked or not requested. No Fastrr button can appear.

**`shiprocketEvents: "undefined"` but scripts present**
Fastrr loaded but failed to initialise -- usually a domain or config mismatch.

**`fastrrButtons` all `visible: false` AND `shopifyCheckoutBtn` all
`visible: false`**
This is the order-killer: the shopper has no way to check out. It would mean my
timezone switcher hid Shopify's button while Fastrr never rendered its own.

**`mounts` shows `injectedChildren: 0` for `data-type="product"`**
Fastrr never injected its PDP button, so the product page has no Buy Now.

## Also worth grabbing

Any **red errors** in the Console tab, and in the Network tab filter by
`pickrr` and by `web-pixels` and note any request that is not 200.
