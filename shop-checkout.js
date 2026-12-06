// Checkout through Shopify, for a product page.
//
// The customer picks one or more sizes (with a quantity for each) on the page,
// presses Checkout, and lands on Shopify's checkout with those items in the cart.
// Shopify handles payment, shipping cost by address, pickup, stock and emails.
//
// The page sets, before loading this file:
//   window.SHOP_PRODUCT_ID = '15529135079598';   // the product's number in Shopify
//   window.ORDER_ITEM      = 'Vine Hoodie';      // shown in the phone bar
//
// The storefront token below is Shopify's public key for websites: it can only read
// products and start a checkout, so it is safe to have in the page.
(function () {
  var SHOP = {
    domain: '5xxkz2-sw.myshopify.com',
    token: '28d0c97c7f3ac09fc713f102d8dec1b5',
    api: '2025-01',
    maxEach: 5
  };

  var productId = window.SHOP_PRODUCT_ID;
  var ITEM = window.ORDER_ITEM || 'Order';
  var button = document.getElementById('order-open');
  var hint = document.getElementById('order-hint');
  var picked = document.getElementById('size-picked');
  var sizeBtns = Array.prototype.slice.call(document.querySelectorAll('.size-btn'));
  if (!productId || !button) return;

  var ARROW = '<svg class="of-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var HINT = 'Pick your size. For more than one, pick another size or change the quantity.';

  var variants = {};   // size -> { id, available }
  var counts = {};     // size -> quantity in the bag
  var order = sizeBtns.map(function (b) { return b.dataset.size; });

  // ---------- Talking to Shopify ----------
  function shopify(query, variables) {
    return fetch('https://' + SHOP.domain + '/api/' + SHOP.api + '/graphql.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': SHOP.token },
      body: JSON.stringify({ query: query, variables: variables || {} })
    }).then(function (r) {
      if (!r.ok) throw new Error('Shopify answered ' + r.status);
      return r.json();
    }).then(function (res) {
      if (res.errors && res.errors.length) throw new Error(res.errors[0].message);
      return res.data;
    });
  }

  // Canada or US from the visitor's time zone, so the checkout opens in the right
  // currency. Anyone else gets Shopify's own choice, and the address fixes it anyway.
  function guessCountry() {
    var tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    var CA = /^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Moncton|Montreal|Whitehorse|Yellowknife|Iqaluit|Glace_Bay|Goose_Bay|Swift_Current|Dawson_Creek|Fort_Nelson|Creston|Rankin_Inlet|Cambridge_Bay|Inuvik|Atikokan|Blanc-Sablon|Nipigon|Thunder_Bay|Rainy_River|Resolute)$/;
    if (CA.test(tz)) return 'CA';
    if (/^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Yakutat|Metlakatla|Adak|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)|Pacific\/Honolulu)$/.test(tz)) return 'US';
    return null;
  }

  function loadSizes() {
    return shopify(
      'query ($id: ID!) { product(id: $id) { variants(first: 50) { nodes { id title availableForSale } } } }',
      { id: 'gid://shopify/Product/' + productId }
    ).then(function (data) {
      if (!data.product) return;
      data.product.variants.nodes.forEach(function (v) {
        variants[v.title] = { id: v.id, available: v.availableForSale };
      });
      sizeBtns.forEach(function (b) {
        var v = variants[b.dataset.size];
        var soldOut = !v || !v.available;
        b.classList.toggle('disabled', soldOut);
        b.disabled = soldOut;
        b.title = soldOut ? 'Sold out' : '';
        b.setAttribute('aria-label', b.dataset.size + (soldOut ? ', sold out' : ''));
        if (soldOut) counts[b.dataset.size] = 0;
      });
      refresh();
    });
  }
  var sizesReady = loadSizes().catch(function (e) { console.error(e); });

  // ---------- The bag on the page ----------
  var bag = document.createElement('div');
  bag.className = 'sc-bag';
  bag.setAttribute('aria-live', 'polite');
  button.parentNode.insertBefore(bag, button);
  button.innerHTML = '<span>Checkout</span>' + ARROW;

  var sticky = document.createElement('div');
  sticky.className = 'of-sticky';
  sticky.innerHTML = '<div class="of-sticky-info"><strong></strong><span></span></div>' +
    '<button type="button" class="order-open"><span>Checkout</span>' + ARROW + '</button>';
  sticky.querySelector('strong').textContent = ITEM;
  document.body.appendChild(sticky);
  document.body.classList.add('has-of-sticky');

  function chosen() {
    return order.filter(function (s) { return counts[s] > 0; });
  }

  function refresh() {
    var list = chosen();
    sizeBtns.forEach(function (b) {
      var on = counts[b.dataset.size] > 0;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    var label = list.map(function (s) { return s + (counts[s] > 1 ? ' × ' + counts[s] : ''); }).join(', ');
    if (picked) picked.textContent = label || 'Select a size';
    sticky.querySelector('span').textContent = label ? 'Size ' + label : '$100 CAD · $75 USD';

    bag.innerHTML = list.map(function (s) {
      return '<div class="sc-line" data-size="' + s + '">' +
        '<span class="sc-size">Size ' + s + '</span>' +
        '<span class="sc-step">' +
          '<button type="button" data-by="-1" aria-label="One less ' + s + '">−</button>' +
          '<output aria-label="Quantity of ' + s + '">' + counts[s] + '</output>' +
          '<button type="button" data-by="1" aria-label="One more ' + s + '"' + (counts[s] >= SHOP.maxEach ? ' disabled' : '') + '>+</button>' +
        '</span></div>';
    }).join('');
    bag.hidden = !list.length;

    if (hint && !hint.classList.contains('warn')) hint.textContent = HINT;
  }

  bag.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-by]');
    if (!b) return;
    var s = b.closest('.sc-line').dataset.size;
    counts[s] = Math.max(0, Math.min(SHOP.maxEach, (counts[s] || 0) + Number(b.dataset.by)));
    refresh();
  });

  // Tapping a size adds it (quantity 1); tapping it again takes it out.
  window.selectSize = function (btn) {
    if (!btn || btn.disabled) return;
    var s = btn.dataset.size;
    counts[s] = counts[s] > 0 ? 0 : 1;
    if (hint) hint.classList.remove('warn');
    refresh();
  };

  // ---------- Checkout ----------
  var busy = false;
  function setBusy(on, text) {
    busy = on;
    [button, sticky.querySelector('button')].forEach(function (b) {
      b.disabled = on;
      b.querySelector('span').textContent = text || 'Checkout';
    });
  }

  function warn(text) {
    if (!hint) return;
    hint.textContent = text;
    hint.classList.add('warn');
  }

  function checkout() {
    if (busy) return;
    if (!chosen().length) {
      warn('Pick a size first.');
      document.querySelector('.size-row').scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setBusy(true, 'Opening checkout…');
    sizesReady.then(function () {
      var lines = chosen().map(function (s) {
        if (!variants[s]) throw new Error('No Shopify item for size ' + s);
        return { merchandiseId: variants[s].id, quantity: counts[s] };
      });
      var input = { lines: lines };
      var country = guessCountry();
      if (country) input.buyerIdentity = { countryCode: country };
      return shopify(
        'mutation ($input: CartInput!) { cartCreate(input: $input) { cart { checkoutUrl } userErrors { message } } }',
        { input: input }
      );
    }).then(function (data) {
      var res = data.cartCreate;
      if (res.userErrors && res.userErrors.length) throw new Error(res.userErrors[0].message);
      window.location.href = res.cart.checkoutUrl;
    }).catch(function (e) {
      console.error(e);
      setBusy(false);
      warn(/sold out|not enough|available/i.test(e.message)
        ? 'Sorry, one of those sizes just sold out. Refresh the page to see what is left.'
        : 'Checkout didn\'t open. Try again in a moment, or email arakyalclothing@gmail.com.');
    });
  }

  button.addEventListener('click', checkout);
  sticky.querySelector('button').addEventListener('click', checkout);

  // Coming back from checkout with the browser's back button: unfreeze the button
  window.addEventListener('pageshow', function () { setBusy(false); });

  // The phone bar shows whenever the page's own button is off screen
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var show = !entries[0].isIntersecting;
      sticky.classList.toggle('show', show);
      sticky.setAttribute('aria-hidden', String(!show));
    }).observe(button);
  }

  refresh();
})();
