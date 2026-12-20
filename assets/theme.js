/* =============================================================================
   Hopits theme scripts
   Vanilla JS, no dependencies. Everything is progressive: the storefront works
   with JS disabled (forms post normally, links navigate), and these behaviours
   layer speed on top.
   ========================================================================== */
(function () {
  'use strict';

  var Hopits = window.Hopits || {};
  var routes = Hopits.routes || {};
  var strings = Hopits.strings || {};

  /* --- Utilities --------------------------------------------------------- */

  function on(el, evt, handler, opts) {
    if (el) el.addEventListener(evt, handler, opts);
  }

  function $(sel, scope) {
    return (scope || document).querySelector(sel);
  }

  function $$(sel, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(sel));
  }

  function debounce(fn, wait) {
    var t;
    return function () {
      var args = arguments;
      var ctx = this;
      clearTimeout(t);
      t = setTimeout(function () {
        fn.apply(ctx, args);
      }, wait);
    };
  }

  /**
   * Formats cents into the shop's money format.
   * Supports the amount, amount_no_decimals, amount_with_comma_separator and
   * amount_no_decimals_with_comma_separator placeholders.
   */
  function formatMoney(cents, format) {
    if (typeof cents === 'string') cents = cents.replace('.', '');
    var fmt = format || Hopits.moneyFormat || '{{amount}}';
    var placeholder = /\{\{\s*(\w+)\s*\}\}/;

    function thousands(num, precision, thousandSep, decimalSep) {
      thousandSep = thousandSep == null ? ',' : thousandSep;
      decimalSep = decimalSep == null ? '.' : decimalSep;
      if (isNaN(num) || num == null) return '0';
      var value = (num / 100.0).toFixed(precision);
      var parts = value.split('.');
      var whole = parts[0].replace(/(\d)(?=(\d\d\d)+(?!\d))/g, '$1' + thousandSep);
      var dec = parts[1] ? decimalSep + parts[1] : '';
      return whole + dec;
    }

    var value = '';
    var match = fmt.match(placeholder);
    switch (match && match[1]) {
      case 'amount':
        value = thousands(cents, 2);
        break;
      case 'amount_no_decimals':
        value = thousands(cents, 0);
        break;
      case 'amount_with_comma_separator':
        value = thousands(cents, 2, '.', ',');
        break;
      case 'amount_no_decimals_with_comma_separator':
        value = thousands(cents, 0, '.', ',');
        break;
      default:
        value = thousands(cents, 2);
    }
    return fmt.replace(placeholder, value);
  }

  function toast(message, isError) {
    var region = document.getElementById('ToastRegion');
    if (!region) return;
    var el = document.createElement('div');
    el.className = 'toast' + (isError ? ' toast--error' : '');
    el.textContent = message;
    region.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .3s ease';
      el.style.opacity = '0';
      setTimeout(function () {
        el.remove();
      }, 320);
    }, 2600);
  }

  /* --- Focus trapping ----------------------------------------------------- */

  var FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  var trapState = { el: null, previous: null, handler: null };

  function trapFocus(container) {
    releaseFocus();
    trapState.previous = document.activeElement;
    trapState.el = container;

    var first = $(FOCUSABLE, container);
    if (first) first.focus();

    trapState.handler = function (e) {
      if (e.key !== 'Tab') return;
      var items = $$(FOCUSABLE, container).filter(function (el) {
        return el.offsetParent !== null;
      });
      if (!items.length) return;
      var firstEl = items[0];
      var lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener('keydown', trapState.handler);
  }

  function releaseFocus() {
    if (trapState.handler) document.removeEventListener('keydown', trapState.handler);
    if (trapState.previous && typeof trapState.previous.focus === 'function') {
      trapState.previous.focus();
    }
    trapState = { el: null, previous: null, handler: null };
  }

  /* --- Overlay panels (drawers, modals) ----------------------------------- */

  var openPanels = [];

  function ensureOverlay() {
    var overlay = $('#Overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'Overlay';
      overlay.className = 'overlay';
      document.body.appendChild(overlay);
      on(overlay, 'click', function () {
        closePanel();
      });
    }
    return overlay;
  }

  function openPanel(el) {
    if (!el) return;
    ensureOverlay().classList.add('is-open');
    el.classList.add('is-open');
    el.removeAttribute('hidden');
    el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    openPanels.push(el);
    trapFocus(el);
  }

  function closePanel(el) {
    var target = el || openPanels[openPanels.length - 1];
    if (!target) return;
    target.classList.remove('is-open');
    target.setAttribute('aria-hidden', 'true');
    openPanels = openPanels.filter(function (p) {
      return p !== target;
    });
    if (!openPanels.length) {
      var overlay = $('#Overlay');
      if (overlay) overlay.classList.remove('is-open');
      document.body.classList.remove('no-scroll');
    }
    releaseFocus();
  }

  window.HopitsPanels = { open: openPanel, close: closePanel };

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && openPanels.length) closePanel();
  });

  document.addEventListener('click', function (e) {
    var opener = e.target.closest('[data-panel-open]');
    if (opener) {
      e.preventDefault();
      openPanel($('#' + opener.getAttribute('data-panel-open')));
      return;
    }
    var closer = e.target.closest('[data-panel-close]');
    if (closer) {
      e.preventDefault();
      var id = closer.getAttribute('data-panel-close');
      closePanel(id ? $('#' + id) : null);
    }
  });

  /* --- Cart --------------------------------------------------------------- */

  var Cart = {
    /**
     * Sections we ask Shopify to re-render on every cart mutation.
     * The Section Rendering API keys off section IDs, which differ between the
     * layout-rendered drawer and the cart template, so read them off the DOM.
     */
    sectionsToRender: function () {
      return $$('[data-cart-root]')
        .map(function (el) {
          return el.getAttribute('data-section-id');
        })
        .filter(Boolean);
    },

    add: function (items, opts) {
      opts = opts || {};
      var body = {
        items: items,
        sections: this.sectionsToRender().join(','),
        sections_url: window.location.pathname
      };
      return fetch(routes.cartAdd, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body)
      })
        .then(function (res) {
          return res.json().then(function (data) {
            if (!res.ok) throw data;
            return data;
          });
        })
        .then(
          function (data) {
            Cart.renderSections(data.sections);
            Cart.refreshCount();
            if (Hopits.cartType === 'drawer' && !opts.silent) {
              openPanel($('#CartDrawer'));
            } else if (!opts.silent) {
              toast(strings.added || 'Added');
            }
            document.dispatchEvent(new CustomEvent('hopits:cart:updated', { detail: data }));
            return data;
          },
          function (err) {
            toast((err && err.description) || strings.cartError || 'Error', true);
            throw err;
          }
        );
    },

    change: function (payload) {
      payload.sections = this.sectionsToRender().join(',');
      payload.sections_url = window.location.pathname;
      return fetch(routes.cartChange, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          return res.json();
        })
        .then(function (data) {
          Cart.renderSections(data.sections);
          Cart.refreshCount(data.item_count);
          document.dispatchEvent(new CustomEvent('hopits:cart:updated', { detail: data }));
          return data;
        })
        .catch(function () {
          toast(strings.cartError || 'Error', true);
        });
    },

    /**
     * Swaps in freshly rendered section markup. Shopify returns a full section
     * wrapper, so we pull out the inner container by its data attribute.
     */
    renderSections: function (sections) {
      if (!sections) return;
      Object.keys(sections).forEach(function (id) {
        var parsed = new DOMParser().parseFromString(sections[id], 'text/html');
        var incoming = parsed.querySelector('[data-cart-root]');
        var current = $('[data-cart-root][data-section-id="' + id + '"]');
        if (incoming && current) {
          current.innerHTML = incoming.innerHTML;
          paintFreeShipping();
        }
      });
    },

    refreshCount: function (count) {
      function paint(n) {
        $$('[data-cart-count]').forEach(function (el) {
          el.textContent = n;
          el.hidden = n === 0;
        });
      }
      if (typeof count === 'number') return paint(count);
      fetch(routes.cart + '.js')
        .then(function (r) {
          return r.json();
        })
        .then(function (cart) {
          paint(cart.item_count);
        })
        .catch(function () {});
    }
  };

  window.HopitsCart = Cart;

  /* --- Add to cart forms --------------------------------------------------- */

  document.addEventListener('submit', function (e) {
    var form = e.target.closest('form[data-cart-form]');
    if (!form) return;
    e.preventDefault();

    var button = form.querySelector('[type="submit"]');
    var idInput = form.querySelector('[name="id"]');
    if (!idInput || !idInput.value) {
      toast(strings.selectSize || 'Please choose an option', true);
      return;
    }

    var qtyInput = form.querySelector('[name="quantity"]');
    var item = { id: Number(idInput.value), quantity: Number(qtyInput ? qtyInput.value : 1) || 1 };

    var properties = {};
    $$('[name^="properties["]', form).forEach(function (input) {
      var key = input.name.replace('properties[', '').replace(']', '');
      if (input.value) properties[key] = input.value;
    });
    if (Object.keys(properties).length) item.properties = properties;

    var originalLabel = button ? button.textContent : '';
    if (button) {
      button.setAttribute('aria-disabled', 'true');
      button.textContent = strings.adding || 'Adding…';
    }

    Cart.add([item]).finally(function () {
      if (button) {
        button.removeAttribute('aria-disabled');
        button.textContent = originalLabel;
      }
    });
  });

  /* Cart quantity + remove controls (delegated so re-rendered markup works) */
  document.addEventListener('click', function (e) {
    var step = e.target.closest('[data-quantity-step]');
    if (step) {
      var wrap = step.closest('.quantity');
      var input = wrap && wrap.querySelector('input');
      if (!input) return;
      var delta = step.getAttribute('data-quantity-step') === 'up' ? 1 : -1;
      var min = Number(input.min || 1);
      var next = Math.max(min, (Number(input.value) || min) + delta);
      input.value = next;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    var remove = e.target.closest('[data-cart-remove]');
    if (remove) {
      e.preventDefault();
      Cart.change({ line: Number(remove.getAttribute('data-cart-remove')), quantity: 0 });
    }
  });

  document.addEventListener(
    'change',
    debounce(function (e) {
      var input = e.target.closest('[data-cart-quantity]');
      if (!input) return;
      Cart.change({ line: Number(input.getAttribute('data-cart-quantity')), quantity: Number(input.value) });
    }, 300)
  );

  document.addEventListener(
    'change',
    debounce(function (e) {
      var note = e.target.closest('[data-cart-note]');
      if (!note) return;
      fetch(routes.cartUpdate, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: note.value })
      });
    }, 500)
  );

  /* --- Free shipping progress --------------------------------------------- */

  function paintFreeShipping(cart) {
    var bars = $$('[data-free-shipping]');
    if (!bars.length || !Hopits.freeShipping || !Hopits.freeShipping.enabled) return;
    var threshold = Hopits.freeShipping.threshold;
    // cart/add returns only the added items, with no total_price, so fall back
    // to the total the freshly rendered bar carries when the event has none.
    var total = cart && typeof cart.total_price === 'number'
      ? cart.total_price
      : Number(bars[0].getAttribute('data-cart-total') || 0);
    var remaining = Math.max(0, threshold - total);
    var pct = threshold > 0 ? Math.min(100, (total / threshold) * 100) : 100;

    bars.forEach(function (bar) {
      var fill = bar.querySelector('[data-free-shipping-fill]');
      var label = bar.querySelector('[data-free-shipping-label]');
      if (fill) fill.style.width = pct + '%';
      if (label) {
        if (remaining <= 0) {
          label.textContent = bar.getAttribute('data-unlocked-text') || '';
          bar.classList.add('free-shipping--unlocked');
        } else {
          var tpl = bar.getAttribute('data-progress-text') || '';
          label.textContent = tpl.replace('[amount]', formatMoney(remaining));
          bar.classList.remove('free-shipping--unlocked');
        }
      }
    });
  }

  document.addEventListener('hopits:cart:updated', function (e) {
    paintFreeShipping(e.detail);
  });

  /* --- Variant picker ------------------------------------------------------ */

  function VariantPicker(root) {
    /* The variant JSON is expected inside the picker root. It once sat just
       outside it, which made this lookup return null and the function return
       before binding a single change handler -- the picker still highlighted
       the size the shopper clicked, but the hidden id never moved off the
       first variant, so every size added the smallest one to the cart. Falling
       back to a document-level lookup means that markup mistake can never
       silently cost an order again. */
    var dataEl = root.querySelector('[data-variant-json]') || document.querySelector('[data-variant-json]');
    if (!dataEl) return;

    var variants;
    try {
      variants = JSON.parse(dataEl.textContent);
    } catch (err) {
      return;
    }

    var form = root.querySelector('form[data-cart-form]');
    var idInput = form && form.querySelector('[name="id"]');
    var priceTarget = root.querySelector('[data-price-target]');
    var stockTarget = root.querySelector('[data-stock-target]');
    var skuTarget = root.querySelector('[data-sku-target]');
    var submit = form && form.querySelector('[type="submit"]');

    function selectedOptions() {
      return $$('[data-option-input]:checked', root).map(function (input) {
        return input.value;
      });
    }

    function findVariant(opts) {
      return variants.find(function (v) {
        return v.options.every(function (opt, i) {
          return opt === opts[i];
        });
      });
    }

    /** Greys out option values that cannot combine with the current selection. */
    function markAvailability(opts) {
      $$('[data-option-input]', root).forEach(function (input) {
        var index = Number(input.getAttribute('data-option-index'));
        var candidate = opts.slice();
        candidate[index] = input.value;
        var match = variants.find(function (v) {
          return v.options.every(function (opt, i) {
            return i === index ? opt === input.value : opt === candidate[i] || candidate[i] == null;
          });
        });
        var label = root.querySelector('label[for="' + input.id + '"]');
        if (!label) return;
        label.classList.toggle('variant-option--unavailable', !match || !match.available);
      });
    }

    function update() {
      var opts = selectedOptions();
      var variant = findVariant(opts);
      markAvailability(opts);

      if (!variant) {
        if (idInput) idInput.value = '';
        if (submit) {
          submit.setAttribute('aria-disabled', 'true');
          submit.textContent = strings.unavailable || 'Unavailable';
        }
        return;
      }

      if (idInput) idInput.value = variant.id;

      // Keep the URL shareable without a reload.
      if (window.history.replaceState) {
        var url = new URL(window.location.href);
        url.searchParams.set('variant', variant.id);
        window.history.replaceState({}, '', url.toString());
      }

      if (priceTarget && variant.price_html) priceTarget.innerHTML = variant.price_html;
      if (skuTarget) skuTarget.textContent = variant.sku || '';

      if (stockTarget) {
        stockTarget.className = 'stock-line' + (variant.available ? (variant.low ? ' stock-line--low' : '') : ' stock-line--out');
        var text = variant.available
          ? variant.low
            ? stockTarget.getAttribute('data-low-text').replace('[count]', variant.inventory)
            : stockTarget.getAttribute('data-in-text')
          : stockTarget.getAttribute('data-out-text');
        var textEl = stockTarget.querySelector('[data-stock-text]');
        if (textEl) textEl.textContent = text;
      }

      if (submit) {
        if (variant.available) {
          submit.removeAttribute('aria-disabled');
          submit.textContent = strings.addToCart || 'Add to cart';
        } else {
          submit.setAttribute('aria-disabled', 'true');
          submit.textContent = strings.soldOut || 'Sold out';
        }
      }

      // Jump the gallery to the variant's image.
      if (variant.media_id) {
        var thumb = root.querySelector('[data-media-id="' + variant.media_id + '"]');
        if (thumb) thumb.click();
      }

      document.dispatchEvent(new CustomEvent('hopits:variant:changed', { detail: variant }));
    }

    $$('[data-option-input]', root).forEach(function (input) {
      on(input, 'change', update);
    });

    update();
  }

  /* --- Product gallery ----------------------------------------------------- */

  function Gallery(root) {
    var slides = $$('[data-gallery-slide]', root);
    var thumbs = $$('[data-gallery-thumb]', root);

    function show(index) {
      slides.forEach(function (slide, i) {
        slide.classList.toggle('is-active', i === index);
      });
      thumbs.forEach(function (thumb, i) {
        thumb.setAttribute('aria-current', i === index ? 'true' : 'false');
      });
    }

    thumbs.forEach(function (thumb, i) {
      on(thumb, 'click', function () {
        show(i);
      });
    });
  }

  /* --- Quick add from a product card --------------------------------------- */

  document.addEventListener('click', function (e) {
    var sizeBtn = e.target.closest('.card-sizes__btn');
    if (sizeBtn && !sizeBtn.disabled) {
      e.preventDefault();
      var group = sizeBtn.closest('.card-sizes');
      $$('.card-sizes__btn', group).forEach(function (b) {
        b.setAttribute('aria-pressed', b === sizeBtn ? 'true' : 'false');
      });
      var card = sizeBtn.closest('[data-product-card]');
      var hidden = card && card.querySelector('[data-quick-add-variant]');
      if (hidden) hidden.value = sizeBtn.getAttribute('data-variant-id');
      return;
    }

    var quickAdd = e.target.closest('[data-quick-add]');
    if (!quickAdd) return;
    e.preventDefault();

    var cardRoot = quickAdd.closest('[data-product-card]');
    var variantInput = cardRoot && cardRoot.querySelector('[data-quick-add-variant]');
    var variantId = variantInput && variantInput.value;

    if (!variantId) {
      var sizes = cardRoot && cardRoot.querySelector('.card-sizes');

      // First tap on a card whose sizes are hidden opens them rather than
      // scolding the shopper for not picking one they could not see.
      if (sizes && sizes.classList.contains('is-collapsed')) {
        sizes.classList.remove('is-collapsed');
        return;
      }

      // No size chosen yet — nudge rather than guessing one for the shopper.
      if (sizes) {
        sizes.animate(
          [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }],
          { duration: 320 }
        );
      }
      toast(strings.selectSize || 'Please pick a size', true);
      return;
    }

    var original = quickAdd.textContent;
    quickAdd.setAttribute('aria-disabled', 'true');
    quickAdd.textContent = strings.adding || 'Adding…';

    Cart.add([{ id: Number(variantId), quantity: 1 }]).finally(function () {
      quickAdd.removeAttribute('aria-disabled');
      quickAdd.textContent = original;
    });
  });

  /* --- Accordions ---------------------------------------------------------- */

  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('[data-accordion-trigger]');
    if (!trigger) return;
    var expanded = trigger.getAttribute('aria-expanded') === 'true';
    var panel = document.getElementById(trigger.getAttribute('aria-controls'));
    trigger.setAttribute('aria-expanded', expanded ? 'false' : 'true');
    if (panel) panel.hidden = expanded;
  });

  /* --- Mobile nav sub-menus ------------------------------------------------ */

  document.addEventListener('click', function (e) {
    var toggle = e.target.closest('[data-mobile-submenu]');
    if (!toggle) return;
    e.preventDefault();
    var expanded = toggle.getAttribute('aria-expanded') === 'true';
    var list = document.getElementById(toggle.getAttribute('aria-controls'));
    toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
    if (list) list.classList.toggle('is-open', !expanded);
  });

  /* --- Predictive search --------------------------------------------------- */

  function PredictiveSearch(root) {
    var input = root.querySelector('[data-search-input]');
    var results = root.querySelector('[data-search-results]');
    if (!input || !results || !routes.predictiveSearch) return;

    var controller;

    var run = debounce(function () {
      var term = input.value.trim();
      if (term.length < 2) {
        results.innerHTML = '';
        return;
      }
      if (controller) controller.abort();
      controller = new AbortController();

      var url =
        routes.predictiveSearch +
        '?q=' +
        encodeURIComponent(term) +
        '&resources[type]=product,collection,page&resources[limit]=6&section_id=predictive-search';

      fetch(url, { signal: controller.signal })
        .then(function (res) {
          return res.text();
        })
        .then(function (html) {
          var parsed = new DOMParser().parseFromString(html, 'text/html');
          var inner = parsed.querySelector('[data-predictive-root]');
          results.innerHTML = inner ? inner.innerHTML : '';
        })
        .catch(function () {});
    }, 250);

    on(input, 'input', run);
  }

  /* --- Announcement rotator ------------------------------------------------ */

  function Announcement(root) {
    var items = $$('.announcement__item', root);
    if (items.length < 2) return;
    var interval = Number(root.getAttribute('data-interval') || 5) * 1000;
    var index = 0;
    setInterval(function () {
      items[index].classList.remove('is-active');
      index = (index + 1) % items.length;
      items[index].classList.add('is-active');
    }, interval);
  }

  /* --- Slideshow ----------------------------------------------------------- */

  function Slideshow(root) {
    var slides = $$('[data-slide]', root);
    if (slides.length < 2) return;
    var dots = $$('[data-slide-dot]', root);
    var autoplay = root.getAttribute('data-autoplay') === 'true';
    var speed = Number(root.getAttribute('data-speed') || 6) * 1000;
    var index = 0;
    var timer;

    function show(i) {
      index = (i + slides.length) % slides.length;
      slides.forEach(function (s, n) {
        s.classList.toggle('is-active', n === index);
      });
      dots.forEach(function (d, n) {
        d.setAttribute('aria-current', n === index ? 'true' : 'false');
      });
    }

    function start() {
      if (!autoplay) return;
      stop();
      timer = setInterval(function () {
        show(index + 1);
      }, speed);
    }
    function stop() {
      if (timer) clearInterval(timer);
    }

    dots.forEach(function (dot, n) {
      on(dot, 'click', function () {
        show(n);
        start();
      });
    });

    on(root, 'mouseenter', stop);
    on(root, 'mouseleave', start);
    show(0);
    start();
  }

  /* --- Marquee -------------------------------------------------------------- */

  /**
   * A two-track CSS marquee only loops seamlessly while each track is at least
   * as wide as its container — otherwise the -100% translate opens a gap and
   * the strip appears to stop. Clone the items until that holds, then set the
   * duration from the final width so speed stays constant however many items
   * the merchant adds.
   */
  function Marquee(root) {
    var tracks = $$('[data-marquee-track]', root);
    if (!tracks.length) return;

    var pxPerSecond = Number(root.getAttribute('data-speed')) || 60;

    function layout() {
      var containerWidth = root.clientWidth;
      if (!containerWidth) return;

      tracks.forEach(function (track) {
        var originals = track.__hopitsOriginals;
        if (!originals) {
          originals = Array.prototype.slice.call(track.children);
          track.__hopitsOriginals = originals;
        } else {
          // Reset to the original set before re-measuring on resize.
          while (track.children.length > originals.length) {
            track.removeChild(track.lastChild);
          }
        }
        if (!originals.length) return;

        var guard = 0;
        while (track.scrollWidth < containerWidth && guard < 20) {
          originals.forEach(function (node) {
            var clone = node.cloneNode(true);
            clone.setAttribute('aria-hidden', 'true');
            track.appendChild(clone);
          });
          guard++;
        }

        track.style.setProperty('--marquee-duration', track.scrollWidth / pxPerSecond + 's');
      });
    }

    layout();
    on(window, 'resize', debounce(layout, 200));

    // Fonts land after first paint and change the measured width.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(layout).catch(function () {});
    }
  }

  /* --- Tabs + scroll progress ----------------------------------------------- */

  function Tabs(root) {
    var tabs = $$('[data-tab]', root);
    var panels = $$('[data-tab-panel]', root);
    if (!tabs.length) return;

    function select(index) {
      tabs.forEach(function (tab, i) {
        tab.setAttribute('aria-selected', i === index ? 'true' : 'false');
      });
      panels.forEach(function (panel, i) {
        panel.hidden = i !== index;
      });
      // Rows inside a hidden panel measure as zero, so refresh once visible.
      $$('[data-scroller]', panels[index]).forEach(paintProgress);
    }

    tabs.forEach(function (tab, i) {
      on(tab, 'click', function () {
        select(i);
      });
      // Arrow keys move between tabs, per the tablist pattern.
      on(tab, 'keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        if (next === null) return;
        e.preventDefault();
        select(next);
        tabs[next].focus();
      });
    });
  }

  function paintProgress(scroller) {
    var wrap = scroller.parentElement;
    var bar = wrap && wrap.querySelector('[data-scroll-progress]');
    var thumb = bar && bar.querySelector('[data-scroll-thumb]');
    if (!thumb) return;

    var scrollable = scroller.scrollWidth - scroller.clientWidth;
    if (scrollable <= 1) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;

    var visibleRatio = scroller.clientWidth / scroller.scrollWidth;
    thumb.style.width = Math.max(12, visibleRatio * 100) + '%';

    var progress = scroller.scrollLeft / scrollable;
    var travel = bar.clientWidth - thumb.clientWidth;
    thumb.style.transform = 'translateX(' + progress * travel + 'px)';
  }

  function ScrollProgress(scroller) {
    paintProgress(scroller);
    on(scroller, 'scroll', function () {
      paintProgress(scroller);
    }, { passive: true });
    on(window, 'resize', debounce(function () {
      paintProgress(scroller);
    }, 150));
  }

  /* --- Carousel arrows ------------------------------------------------------ */

  function Carousel(root) {
    var scroller = $('[data-scroller]', root);
    var prev = $('[data-carousel-prev]', root.closest('.section') || document);
    var next = $('[data-carousel-next]', root.closest('.section') || document);
    if (!scroller || (!prev && !next)) return;

    function step() {
      var first = scroller.firstElementChild;
      if (!first) return scroller.clientWidth;
      var styles = window.getComputedStyle(scroller);
      var gap = parseFloat(styles.columnGap || styles.gap) || 0;
      return first.getBoundingClientRect().width + gap;
    }

    function sync() {
      var max = scroller.scrollWidth - scroller.clientWidth;
      if (prev) prev.disabled = scroller.scrollLeft <= 1;
      if (next) next.disabled = scroller.scrollLeft >= max - 1;
    }

    if (prev) {
      on(prev, 'click', function () {
        scroller.scrollBy({ left: -step(), behavior: 'smooth' });
      });
    }
    if (next) {
      on(next, 'click', function () {
        scroller.scrollBy({ left: step(), behavior: 'smooth' });
      });
    }

    on(scroller, 'scroll', debounce(sync, 80), { passive: true });
    on(window, 'resize', debounce(sync, 150));
    sync();
  }

  /* --- Shoppable image hotspots --------------------------------------------- */

  function Shoppable(root) {
    var dots = $$('[data-hotspot]', root);
    if (!dots.length) return;

    function closeAll(except) {
      dots.forEach(function (dot) {
        if (dot === except) return;
        dot.setAttribute('aria-expanded', 'false');
        var pop = document.getElementById(dot.getAttribute('aria-controls'));
        if (pop) pop.hidden = true;
      });
    }

    dots.forEach(function (dot) {
      on(dot, 'click', function (e) {
        e.stopPropagation();
        var pop = document.getElementById(dot.getAttribute('aria-controls'));
        if (!pop) return;
        var isOpen = dot.getAttribute('aria-expanded') === 'true';
        closeAll(dot);
        dot.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
        pop.hidden = isOpen;

        if (!isOpen) {
          // Keep the card inside the image rather than letting it clip.
          var parent = dot.parentElement;
          parent.classList.remove('hotspot--flip-up', 'hotspot--flip-left', 'hotspot--flip-right');
          var bounds = root.getBoundingClientRect();
          var box = pop.getBoundingClientRect();
          if (box.top < bounds.top) parent.classList.add('hotspot--flip-up');
          if (box.left < bounds.left) parent.classList.add('hotspot--flip-right');
          if (box.right > bounds.right) parent.classList.add('hotspot--flip-left');
        }
      });
    });

    on(document, 'click', function () {
      closeAll(null);
    });
    on(document, 'keydown', function (e) {
      if (e.key === 'Escape') closeAll(null);
    });
  }

  /* --- Kids size finder ---------------------------------------------------- */

  function SizeFinder(root) {
    var input = root.querySelector('[data-size-input]');
    var button = root.querySelector('[data-size-submit]');
    var output = root.querySelector('[data-size-result]');
    if (!input || !button || !output) return;

    var rows;
    try {
      rows = JSON.parse(root.getAttribute('data-size-rows') || '[]');
    } catch (err) {
      rows = [];
    }
    if (!rows.length) return;

    function run() {
      var cm = parseFloat(input.value);
      output.hidden = false;
      output.classList.remove('size-finder__result--error');

      if (isNaN(cm) || cm < 10 || cm > 26) {
        output.classList.add('size-finder__result--error');
        output.textContent = root.getAttribute('data-invalid-text') || '';
        return;
      }

      // Add half a centimetre of growing room, then take the first size that fits.
      var target = cm + 0.5;
      var match = rows.find(function (row) {
        return parseFloat(row.length) >= target;
      });

      $$('.size-table tbody tr', document).forEach(function (tr) {
        tr.classList.remove('is-match');
      });

      if (!match) {
        output.classList.add('size-finder__result--error');
        output.textContent = root.getAttribute('data-out-of-range-text') || '';
        return;
      }

      output.innerHTML =
        '<strong>' +
        (root.getAttribute('data-result-text') || 'Size [size]').replace('[size]', match.size) +
        '</strong><small>' +
        (root.getAttribute('data-grown-text') || '') +
        '</small>';

      var matchRow = $('.size-table tbody tr[data-size="' + match.size + '"]');
      if (matchRow) {
        matchRow.classList.add('is-match');
        matchRow.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }

    on(button, 'click', run);
    on(input, 'keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        run();
      }
    });
  }

  /* --- Product recommendations --------------------------------------------- */

  function Recommendations(root) {
    var url = root.getAttribute('data-url');
    if (!url) return;
    fetch(url)
      .then(function (res) {
        return res.text();
      })
      .then(function (html) {
        var parsed = new DOMParser().parseFromString(html, 'text/html');
        var incoming = parsed.querySelector('[data-recommendations]');
        // Only swap when Shopify actually returned products, so the
        // server-rendered fallback stays put on a cold cache.
        if (incoming && incoming.querySelector('.product-card')) {
          root.innerHTML = incoming.innerHTML;
          init(root);
        }
      })
      .catch(function () {});
  }

  /* --- Share --------------------------------------------------------------- */

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-share]');
    if (!btn) return;
    e.preventDefault();
    var url = btn.getAttribute('data-share') || window.location.href;
    if (navigator.share) {
      navigator.share({ title: document.title, url: url }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function () {
        toast(strings.copied || 'Link copied');
      });
    }
  });

  /* --- Copy a discount code ------------------------------------------------ */

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-copy-code]');
    if (!btn) return;
    e.preventDefault();
    var code = btn.getAttribute('data-copy-code');
    if (!code) return;

    function done() {
      btn.classList.add('is-copied');
      toast(strings.code_copied || 'Code copied');
      setTimeout(function () {
        btn.classList.remove('is-copied');
      }, 1600);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done).catch(fallback);
    } else {
      fallback();
    }

    function fallback() {
      // execCommand still covers older in-app browsers, which are common here.
      var ta = document.createElement('textarea');
      ta.value = code;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        done();
      } catch (err) {
        /* nothing more we can do; the code is visible on screen anyway */
      }
      document.body.removeChild(ta);
    }
  });

  /* --- Shoppable video reels ----------------------------------------------- */

  /**
   * A full-screen vertical reel viewer, shared by the homepage rail and the
   * product page. Slides are built once per open from the rail's JSON; videos
   * are hydrated only for the current slide and its neighbours, because a lot
   * of this traffic is on mobile data and a rail can hold twenty clips.
   */
  var Reels = (function () {
    var root = null;
    var track = null;
    var slides = [];
    var data = [];
    var current = 0;
    var muted = true;
    var observer = null;

    function hydrate(i) {
      var slide = slides[i];
      if (!slide || slide.dataset.hydrated === 'true') return;
      var video = slide.querySelector('video');
      if (!video) return;
      (data[i].sources || []).forEach(function (src) {
        var el = document.createElement('source');
        el.src = src.url;
        el.type = src.type;
        video.appendChild(el);
      });
      video.load();
      slide.dataset.hydrated = 'true';
    }

    function playOnly(i) {
      current = i;
      [i - 1, i, i + 1].forEach(hydrate);
      slides.forEach(function (slide, n) {
        var video = slide.querySelector('video');
        if (!video) return;
        if (n === i) {
          video.muted = muted;
          var p = video.play();
          if (p && p.catch) p.catch(function () {});
        } else {
          video.pause();
        }
      });
    }

    function buildSlide(reel, i) {
      var slide = document.createElement('div');
      slide.className = 'reel-slide';
      slide.setAttribute('data-reel-slide', String(i));

      var shop =
        '<a class="reel-slide__shop" href="' +
        reel.url +
        '">' +
        (reel.thumb ? '<img class="reel-slide__thumb" src="' + reel.thumb + '" alt="" width="56" height="56">' : '') +
        '<span class="reel-slide__meta">' +
        '<span class="reel-slide__title">' +
        reel.title +
        '</span>' +
        '<span class="reel-slide__price">' +
        (reel.price_html || '') +
        '</span>' +
        '</span>' +
        '<span class="reel-slide__cta button button--primary">' +
        (reel.available ? strings.reel_view || 'View product' : strings.reel_sold_out || 'Sold out') +
        '</span>' +
        '</a>';

      slide.innerHTML =
        '<video playsinline muted loop preload="none" poster="' +
        (reel.poster || '') +
        '"></video>' +
        '<div class="reel-slide__scrim"></div>' +
        shop;
      return slide;
    }

    function observe() {
      if (!('IntersectionObserver' in window)) return;
      observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
              playOnly(Number(entry.target.getAttribute('data-reel-slide')));
            }
          });
        },
        { root: track, threshold: [0.6] }
      );
      slides.forEach(function (slide) {
        observer.observe(slide);
      });
    }

    function close() {
      if (!root) return;
      slides.forEach(function (slide) {
        var v = slide.querySelector('video');
        if (v) {
          v.pause();
          v.removeAttribute('src');
          while (v.firstChild) v.removeChild(v.firstChild);
        }
      });
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      root.remove();
      root = null;
      track = null;
      slides = [];
      document.body.classList.remove('no-scroll');
    }

    function setMuted(next) {
      muted = next;
      var v = slides[current] ? slides[current].querySelector('video') : null;
      if (v) v.muted = muted;
      var btn = root && root.querySelector('[data-reel-mute]');
      if (btn) {
        btn.setAttribute('aria-pressed', String(!muted));
        btn.innerHTML = muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
        btn.setAttribute('aria-label', muted ? strings.reel_unmute || 'Unmute' : strings.reel_mute || 'Mute');
      }
    }

    function open(reels, start) {
      close();
      data = reels;
      root = document.createElement('div');
      root.className = 'reel-viewer';
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.innerHTML =
        '<button type="button" class="reel-viewer__btn reel-viewer__close" data-reel-close aria-label="' +
        (strings.reel_close || 'Close video') +
        '">' +
        ICON_CLOSE +
        '</button>' +
        '<button type="button" class="reel-viewer__btn reel-viewer__mute" data-reel-mute aria-pressed="false"></button>' +
        '<div class="reel-viewer__track" data-reel-track></div>';

      track = root.querySelector('[data-reel-track]');
      slides = reels.map(function (reel, i) {
        var slide = buildSlide(reel, i);
        track.appendChild(slide);
        return slide;
      });

      document.body.appendChild(root);
      document.body.classList.add('no-scroll');
      setMuted(true);

      // Jump to the tapped reel before anything is observed, so the viewer
      // never flashes the first clip on its way to the right one.
      var index = Math.max(0, Math.min(start || 0, slides.length - 1));
      track.scrollTop = index * track.clientHeight;
      hydrate(index);
      requestAnimationFrame(function () {
        track.scrollTop = index * track.clientHeight;
        playOnly(index);
        observe();
      });
    }

    return {
      open: open,
      close: close,
      toggleMute: function () {
        setMuted(!muted);
      },
      isOpen: function () {
        return !!root;
      }
    };
  })();

  var ICON_CLOSE =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  var ICON_SOUND_ON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h3.5L12 19V5L7.5 9z"/><path d="M16 9.2a4 4 0 0 1 0 5.6M18.6 6.6a7.5 7.5 0 0 1 0 10.8"/></svg>';
  var ICON_SOUND_OFF =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h3.5L12 19V5L7.5 9z"/><path d="m16.5 9.5 5 5m0-5-5 5"/></svg>';

  document.addEventListener('click', function (e) {
    var opener = e.target.closest('[data-reel-open]');
    if (opener) {
      var rail = opener.closest('[data-reel-rail]');
      var json = rail && rail.querySelector('[data-reel-json]');
      if (!json) return;
      var reels;
      try {
        reels = JSON.parse(json.textContent);
      } catch (err) {
        return;
      }
      if (!reels || !reels.length) return;
      e.preventDefault();
      Reels.open(reels, Number(opener.getAttribute('data-reel-open')) || 0);
      return;
    }
    if (e.target.closest('[data-reel-close]')) {
      Reels.close();
      return;
    }
    if (e.target.closest('[data-reel-mute]')) {
      Reels.toggleMute();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && Reels.isOpen()) Reels.close();
  });

  /* --- Facets: submit filter forms without a full reload ------------------- */

  function Facets(root) {
    var form = root.querySelector('[data-facet-form]');
    if (!form) return;

    function apply(url) {
      fetch(url)
        .then(function (res) {
          return res.text();
        })
        .then(function (html) {
          var parsed = new DOMParser().parseFromString(html, 'text/html');
          ['[data-facet-panel]', '[data-product-results]', '[data-active-filters]', '[data-facet-count]'].forEach(function (sel) {
            var incoming = parsed.querySelector(sel);
            var current = $(sel);
            if (incoming && current) current.innerHTML = incoming.innerHTML;
          });
          window.history.pushState({ url: url }, '', url);
          var grid = $('[data-product-results]');
          if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
        })
        .catch(function () {
          window.location.href = url;
        });
    }

    function submit() {
      var params = new URLSearchParams(new FormData(form));
      apply(window.location.pathname + '?' + params.toString());
    }

    on(form, 'change', submit);

    // The toolbar's sort select and in-stock switch sit outside the form and
    // are bound to it with the HTML form attribute. FormData reads them, but
    // their change events never reach the form element, so listen separately.
    document.addEventListener('change', function (e) {
      if (e.target.closest('[data-facet-external]')) submit();
    });

    document.addEventListener('click', function (e) {
      var link = e.target.closest('[data-facet-link]');
      if (!link) return;
      e.preventDefault();
      apply(link.href);
    });

    on(window, 'popstate', function () {
      window.location.reload();
    });
  }

  /* Long value lists show six and keep the rest behind a toggle. */
  document.addEventListener('click', function (e) {
    var more = e.target.closest('[data-facet-more]');
    if (!more) return;
    var panel = more.closest('.facet__panel');
    if (!panel) return;
    var expanded = panel.classList.toggle('is-expanded');
    more.textContent = expanded ? strings.showLess || 'Show less' : more.getAttribute('data-label');
  });

  /* --- Sticky header shadow on scroll -------------------------------------- */

  function stickyHeader() {
    var header = $('.header');
    if (!header) return;
    var last = 0;
    on(
      window,
      'scroll',
      function () {
        var y = window.scrollY;
        header.classList.toggle('is-stuck', y > 8);
        last = y;
      },
      { passive: true }
    );
  }

  /* --- Pincode delivery check ----------------------------------------------- */

  function DeliveryCheck(root) {
    var input = $('[data-pincode-input]', root);
    var button = $('[data-pincode-submit]', root);
    var output = $('[data-pincode-result]', root);
    if (!input || !button || !output) return;

    // "11 | 2 | 4" per line. Longest prefix wins, so a 3-digit rule beats a
    // 2-digit one for the same pincode.
    var rules = (root.getAttribute('data-rules') || '')
      .split('\n')
      .map(function (line) {
        var p = line.split('|').map(function (x) { return x.trim(); });
        if (p.length < 3 || !p[0]) return null;
        return { prefix: p[0], min: parseInt(p[1], 10), max: parseInt(p[2], 10) };
      })
      .filter(Boolean)
      .sort(function (a, b) { return b.prefix.length - a.prefix.length; });

    var fallback = (root.getAttribute('data-default-days') || '4 | 7')
      .split('|')
      .map(function (x) { return parseInt(x.trim(), 10); });

    var codBlocked = (root.getAttribute('data-cod-blocked') || '')
      .split(',')
      .map(function (x) { return x.trim(); })
      .filter(Boolean);

    function businessDate(days) {
      var d = new Date();
      var added = 0;
      while (added < days) {
        d.setDate(d.getDate() + 1);
        // Treat Sunday as non-delivering; most Indian couriers run Saturdays.
        if (d.getDay() !== 0) added++;
      }
      return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    }

    function run() {
      var pin = (input.value || '').replace(/\D/g, '');
      output.hidden = false;

      if (pin.length !== 6) {
        output.className = 'delivery-check__result is-error';
        output.textContent = root.getAttribute('data-invalid-label') || '';
        return;
      }

      var match = rules.find(function (r) { return pin.indexOf(r.prefix) === 0; });
      var min = match ? match.min : fallback[0];
      var max = match ? match.max : fallback[1];

      var cod = !codBlocked.some(function (p) { return pin.indexOf(p) === 0; });
      var codLabel = cod
        ? root.getAttribute('data-cod-label')
        : root.getAttribute('data-cod-no-label');

      output.className = 'delivery-check__result is-ok';
      output.innerHTML =
        '<strong>Arrives ' + businessDate(min) + ' \u2013 ' + businessDate(max) + '</strong>' +
        '<span>' + codLabel + '</span>';
    }

    on(button, 'click', run);
    on(input, 'keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); run(); }
    });
    on(input, 'input', function () {
      input.value = input.value.replace(/\D/g, '').slice(0, 6);
    });
  }

  /* --- Sticky add to cart (phones) ------------------------------------------ */

  function StickyAtc() {
    var bar = $('[data-sticky-atc]');
    var form = $('form[data-cart-form]');
    if (!bar || !form) return;

    var submit = form.querySelector('[type="submit"]');
    var addButton = bar.querySelector('[data-sticky-add]');
    var priceTarget = bar.querySelector('[data-sticky-price]');

    // Tapping the bar runs the real form, so validation and the variant
    // picker's selection are never duplicated here.
    on(addButton, 'click', function () {
      if (addButton.getAttribute('aria-disabled') === 'true') return;
      form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    });

    document.addEventListener('hopits:variant:changed', function (e) {
      var variant = e.detail;
      if (priceTarget && variant.price_html) {
        var text = new DOMParser().parseFromString(variant.price_html, 'text/html');
        var regular = text.querySelector('.price__regular');
        priceTarget.textContent = regular ? regular.textContent.trim() : priceTarget.textContent;
      }
      if (variant.available) {
        addButton.removeAttribute('aria-disabled');
        addButton.textContent = strings.addToCart || 'Add to cart';
      } else {
        addButton.setAttribute('aria-disabled', 'true');
        addButton.textContent = strings.soldOut || 'Sold out';
      }
    });

    if (!submit || !('IntersectionObserver' in window)) return;

    // Show the bar only once the real button has scrolled away.
    var observer = new IntersectionObserver(
      function (entries) {
        var visible = entries[0].isIntersecting;
        bar.classList.toggle('is-visible', !visible);
        document.body.classList.toggle('has-sticky-atc', !visible);
      },
      { rootMargin: '0px 0px -40px 0px' }
    );
    observer.observe(submit);
  }

  /* --- Header that hides on the way down ------------------------------------ */

  function scrollAwareHeader() {
    if (!window.matchMedia('(max-width: 749px)').matches) return;
    var last = window.scrollY;
    var ticking = false;

    on(window, 'scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        var y = window.scrollY;
        var delta = y - last;
        // Ignore small jitters and never hide at the very top.
        if (Math.abs(delta) > 6 && y > 120) {
          document.body.classList.toggle('header-hidden', delta > 0);
        } else if (y <= 120) {
          document.body.classList.remove('header-hidden');
        }
        last = y;
        ticking = false;
      });
    }, { passive: true });
  }

  /* --- Fastrr checkout -----------------------------------------------------

     The cart drawer's Fastrr button carries onclick="hpFastrrBuy(event)". This
     function MUST live here, in a real external script, and not in
     snippets/sr-cart-button.liquid beside the button.

     Why: the cart root is re-rendered with `root.innerHTML = incoming.innerHTML`
     after every add to cart. A <script> inserted that way is parsed into the DOM
     but never executed. So a definition shipped next to the button was present
     in the markup and still undefined at click time -- the button threw
     "hpFastrrBuy is not defined" and did nothing. It only worked if the page
     happened to be loaded fresh with items already in the cart.

     That is the checkout path for Indian traffic, where Shopify's own button is
     hidden, so the failure left those shoppers with no way to pay at all.

     Fastrr's script can still be loading on a slow mobile connection, so a click
     waits up to 10 seconds for it before falling back to Shopify's checkout. */

  window.hpFastrrBuy = function (event) {
    var btn = event && event.currentTarget;
    var ready = function () {
      return window.shiprocketCheckoutEvents && typeof window.shiprocketCheckoutEvents.buyCart === 'function';
    };
    if (ready()) {
      window.shiprocketCheckoutEvents.buyCart(event);
      return;
    }
    if (btn) {
      if (btn.dataset.hpWaiting) return;
      btn.dataset.hpWaiting = '1';
      btn.style.opacity = '0.6';
    }
    var waited = 0;
    var timer = setInterval(function () {
      waited += 200;
      if (ready()) {
        clearInterval(timer);
        if (btn) {
          delete btn.dataset.hpWaiting;
          btn.style.opacity = '';
        }
        window.shiprocketCheckoutEvents.buyCart(event);
      } else if (waited >= 10000) {
        clearInterval(timer);
        window.location.href = '/checkout';
      }
    }, 200);
  };

  /* --- Boot ---------------------------------------------------------------- */

  function init(scope) {
    scope = scope || document;
    $$('[data-variant-picker]', scope).forEach(VariantPicker);
    $$('[data-gallery]', scope).forEach(Gallery);
    $$('[data-predictive-search]', scope).forEach(PredictiveSearch);
    $$('[data-announcement]', scope).forEach(Announcement);
    $$('[data-slideshow]', scope).forEach(Slideshow);
    $$('[data-marquee]', scope).forEach(Marquee);
    $$('[data-tabs-root]', scope).forEach(Tabs);
    $$('[data-scroller]', scope).forEach(ScrollProgress);
    $$('[data-shoppable]', scope).forEach(Shoppable);
    $$('[data-carousel]', scope).forEach(Carousel);
    $$('[data-delivery-check]', scope).forEach(DeliveryCheck);
    $$('[data-size-finder]', scope).forEach(SizeFinder);
    $$('[data-facets]', scope).forEach(Facets);
    $$('[data-recommendations]', scope).forEach(Recommendations);
    paintFreeShipping();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      init();
      stickyHeader();
    });
  } else {
    init();
    stickyHeader();
    StickyAtc();
    scrollAwareHeader();
  }

  // Re-initialise when the theme editor swaps a section.
  document.addEventListener('shopify:section:load', function (e) {
    init(e.target);
  });

  window.HopitsInit = init;
  window.HopitsFormatMoney = formatMoney;
})();
