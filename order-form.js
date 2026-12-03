// Arakyal — step-by-step order form for product pages. Replaces order.js.
// The page sets these before this file loads:
//   window.ORDER_ITEM  = 'Vine Hoodie';
//   window.ORDER_PRICE = 100;      // price of one item in CAD
//   window.ORDER_PRICE_USD = 75;   // and in USD
// A size can be pre-selected from the URL, e.g. product-vine-hoodie.html?size=M
(function () {
  // ===================== Settings: edit these =====================
  // What counts as an email address: something@domain.ending, e.g. name@gmail.com
  var EMAIL_RE = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/;

  var CONFIG = {
    // Where orders are sent: the Google Apps Script web app behind the orders spreadsheet
    // (see google-sheet-orders.gs). A Formspree URL also works. 'PREVIEW' = test mode,
    // nothing is sent; a URL containing REPLACE_ opens the order as a pre-filled email instead.
    endpoint: 'https://script.google.com/macros/s/AKfycbwiFrREtLfrTw3_MuHYBrD0y21GJU0gem1Z4Zw5IiAQyGnMx4E3mZBgomXQx_07INwf4w/exec',
    email: 'arakyalclothing@gmail.com',
    instagram: 'arakyalclothing',
    // Price of one item in each currency. Canada pays in CAD, the US in USD.
    prices: { CAD: Number(window.ORDER_PRICE) || 100, USD: Number(window.ORDER_PRICE_USD) || 75 },
    currencyFor: { 'Canada': 'CAD', 'United States': 'USD' },
    maxQty: 5,
    // Pickup spots, and the country each one is in (that decides how the buyer pays)
    // place/address/when: leave place empty while a spot isn't decided yet
    pickup: [
      { label: 'Detroit', place: 'St. John\'s Armenian Church', address: '22001 Northwestern Hwy, Southfield, MI 48075',
        when: '', country: 'United States' },
      { label: 'Toronto', place: 'St. Mary Armenian Apostolic Church', address: '45 Hallcrown Pl, North York, ON M2J 4Y4', when: '', country: 'Canada' }
    ],
    // Countries you ship to
    // Countries you ship to. 'Worldwide' asks for the country; those orders are priced in CAD
    // and we message the buyer about payment, since e-Transfer, Zelle and Venmo are local only.
    shipTo: ['Canada', 'United States', 'Worldwide'],
    // How buyers pay, by country. 'Cash' is only offered for pickup.
    payment: {
      'Canada': ['Interac e-Transfer', 'Cash'],
      'United States': ['Zelle', 'Venmo', 'Cash'],
      // Any other country (worldwide shipping)
      'Worldwide': ['Wise', 'Bank transfer']
    },
    // For each way to pay: what it means, and what we ask for so we can send them a request
    payInfo: {
      'Interac e-Transfer': { sub: 'We send you an e-Transfer request', ask: 'Where should we send the e-Transfer request?', help: 'The email or phone number linked to your bank', placeholder: 'you@email.com',
        valid: function (v) { return EMAIL_RE.test(v) || (/^\+?[0-9\s().-]+$/.test(v) && v.replace(/\D/g, '').length >= 10); }, invalid: 'Enter the email or phone number linked to your bank, like name@email.com.' },
      'Zelle': { sub: 'We send you a Zelle request', ask: 'What\'s your Zelle?', help: 'The email or phone number linked to your Zelle', placeholder: 'you@email.com or phone number',
        // An email, or a phone number with at least 10 digits
        valid: function (v) { return EMAIL_RE.test(v) || (/^\+?[0-9\s().-]+$/.test(v) && v.replace(/\D/g, '').length >= 10); }, invalid: 'Enter the email or phone number linked to your Zelle, like name@email.com.' },
      'Venmo': { sub: 'We send you a Venmo request', ask: 'What\'s your Venmo?', help: 'Your Venmo username, so we can send the request', placeholder: '@username',
        valid: function (v) { return /^@?[A-Za-z0-9_-]{4,30}$/.test(v); }, invalid: 'Enter your Venmo username, like @username.' },
      'Cash': { sub: 'Pay when you pick it up' },
      // Our bank details and Wise link are emailed after we confirm, never shown on the site
      'Wise': { sub: 'Pay in your own currency · we email you a Wise payment link' },
      'Bank transfer': { sub: 'International wire · we email you our bank details' }
    }
  };
  // ================================================================

  var ITEM = window.ORDER_ITEM || 'Item';
  var openBtn = document.getElementById('order-open');
  if (!openBtn) return;
  var sizeBtns = Array.prototype.slice.call(document.querySelectorAll('.size-btn'));
  var SIZES = sizeBtns.map(function (b) { return b.dataset.size; });
  var picked = document.getElementById('size-picked');
  var hint = document.getElementById('order-hint');
  var STEP_NAMES = ['Size', 'Delivery', 'About you', 'Payment'];
  var furthest = 0;
  var LAST = 3;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n, cur) {
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' ' + (cur || currency());
  }
  function currentSize() {
    var a = document.querySelector('.size-btn.active');
    return a ? a.dataset.size : '';
  }

  var ARROW = '<svg class="of-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var ICONS = {
    Pickup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    Shipping: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5l9-4.5 9 4.5-9 4.5-9-4.5z"/><path d="M3 7.5v9l9 4.5 9-4.5v-9M12 12v9"/></svg>'
  };

  function card(name, value, title, sub, icon) {
    return '<label class="of-card"><input type="radio" name="' + name + '" value="' + esc(value) + '" required>' +
      '<span class="of-card-in">' + (icon ? '<span class="of-card-icon">' + icon + '</span>' : '') +
      '<strong>' + esc(title) + '</strong>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></label>';
  }
  // A big delivery choice: the city (or "Ship it"), what it is, the details, and a tag
  function way(value, big, kind, sub, tag, i, name) {
    return '<label class="of-way" style="--accent:' + ['var(--red)', 'var(--blue)', 'var(--gold)'][i % 3] + '">' +
      '<input type="radio" name="' + (name || 'how') + '" value="' + esc(value) + '" required>' +
      '<span class="of-way-in"><span class="of-way-kind caps">' + esc(kind) + '</span>' +
      '<strong>' + esc(big) + '</strong><small>' + esc(sub) + '</small>' +
      (tag === null ? '' : tag ? '<em class="of-way-tag caps">' + esc(tag) + '</em>' : '<em class="of-way-tag caps of-way-go">→</em>') + '</span></label>';
  }
  function ask(question, help, input, cls) {
    return '<label class="of-field of-q' + (cls ? ' ' + cls : '') + '"><span class="of-q-label">' + question + '</span>' +
      (help ? '<span class="of-q-help">' + help + '</span>' : '') + input + '</label>';
  }
  // Wear it, tag us, get featured
  function tagCard(big) {
    return '<a class="of-tag' + (big ? ' of-tag-big' : '') + '" href="https://www.instagram.com/' + CONFIG.instagram + '/" target="_blank" rel="noopener">' +
      '<span class="of-tag-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none"/></svg></span>' +
      '<span class="of-tag-text"><strong>Wear it, tag us, get featured.</strong>' +
      '<span>Post a pic in your hoodie and tag <b>@' + esc(CONFIG.instagram) + '</b>. We\'ll share it on our page.</span></span></a>';
  }
  function field(label, input, cls) {
    return '<label class="of-field' + (cls ? ' ' + cls : '') + '"><span class="of-field-label">' + label + '</span>' + input + '</label>';
  }
  function step(i, title, sub, content) {
    return '<section class="of-step" data-step="' + i + '" hidden>' +
      '<div class="of-step-head"><div><h2 class="of-step-title" tabindex="-1">' + title + '</h2>' + (sub ? '<p class="of-step-sub">' + sub + '</p>' : '') + '</div></div>' +
      content + '</section>';
  }
  var OPTIONAL = ' <em>optional</em>';
  var pickupNames = CONFIG.pickup.map(function (p) { return p.label; }).join(' or ');
  function pickupSub(p) { return p.place ? p.place + (p.address ? ', ' + p.address : '') + (p.note || p.when ? ' · ' + (p.note || p.when) : '') : 'Spot coming soon · we\'ll be in touch'; }

  // ---------- Steps ----------
  // Every size gets its own counter, so one order can mix sizes (e.g. 1 S and 1 L)
  var LIST = SIZES.length ? SIZES : ['One size'];
  var stepSize = step(0, SIZES.length ? 'Pick your sizes' : 'How many?',
    SIZES.length ? 'Mix sizes in one order, up to ' + CONFIG.maxQty + ' in total.' : '',
    '<div class="of-sq-list">' + LIST.map(function (s) {
      return '<div class="of-sq" data-size="' + esc(s) + '">' +
        '<div class="of-sq-name"><strong>' + esc(s) + '</strong><small class="of-sq-fit"></small></div>' +
        '<div class="of-sq-step">' +
          '<button type="button" data-sq="-1" aria-label="One less ' + esc(s) + '"><span>−</span></button>' +
          '<output aria-live="polite">0</output>' +
          '<button type="button" data-sq="1" aria-label="One more ' + esc(s) + '"><span>+</span></button>' +
        '</div></div>';
    }).join('') + '</div>' +
    (document.getElementById('size-guide') ? '<button type="button" class="of-textlink of-sq-guide" data-guide>Size guide</button>' : ''));

  var stepGet = step(1, 'How do you want it?', '',
    '<div class="of-ways">' +
      CONFIG.pickup.map(function (p, i) { return way(p.label, p.label, 'Pickup', pickupSub(p), 'Free', i); }).join('') +
      way('Shipping', 'Ship it', 'To your door', 'Canada, the US or worldwide · we quote the cost', '', CONFIG.pickup.length) +
    '</div>' +
    // What the choice means, kept as plain fields for the rest of the form
    '<div hidden>' +
      '<input type="radio" name="delivery" value="Pickup"><input type="radio" name="delivery" value="Shipping">' +
      CONFIG.pickup.map(function (p) { return '<input type="radio" name="pickup_location" value="' + esc(p.label) + '">'; }).join('') +
    '</div>' +
    '<fieldset class="of-reveal" data-show="Shipping" hidden disabled>' +
      '<p class="of-label">Ship to</p>' +
      '<div class="of-seg">' + CONFIG.shipTo.map(function (c, i) {
        return '<label><input type="radio" name="country" value="' + esc(c) + '"' + (i === 0 ? ' checked' : '') + ' required><span>' + esc(c) + '</span></label>';
      }).join('') + '</div>' +
      '<div data-other-country hidden>' + field('Country', '<input name="country_other" autocomplete="country-name" required disabled>') + '</div>' +
      field('Street address', '<input name="address_line1" autocomplete="address-line1" required>') +
      field('Apartment, unit' + OPTIONAL, '<input name="address_line2" autocomplete="address-line2">') +
      '<div class="of-row">' +
        field('City', '<input name="city" autocomplete="address-level2" required>') +
        field('<span data-region>Province</span>', '<input name="region" autocomplete="address-level1" required>') +
      '</div>' +
      field('<span data-postal>Postal code</span>', '<input name="postal_code" autocomplete="postal-code" autocapitalize="characters" required>', 'half') +
      '<p class="of-hint" data-ship-hint>We\'ll email you the shipping cost before you pay.</p>' +
    '</fieldset>');

  var stepYou = step(2, 'About you', 'Four quick questions, so we can confirm your order.',
    ask('What\'s your name?', 'First and last', '<input name="name" autocomplete="name" placeholder="Full name" required>') +
    ask('Where should we email you?', 'Your order confirmation goes here', '<input name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@email.com" required>') +
    ask('Best number to reach you?', 'Only for questions about your order', '<input name="phone" type="tel" autocomplete="tel" placeholder="Phone number" pattern="(?:\\D*\\d){7}.*" required>') +
    ask('Your Instagram' + OPTIONAL, 'So we can tag you when you post it', '<input name="instagram" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="@yourhandle">'));

  var stepPay = step(3, 'How do you want to pay?', 'Nothing is charged now. You pay once we confirm your order.',
    '<div class="of-pay-options of-ways"></div>' +
    '<div class="of-handle" hidden>' + ask('<span data-ask></span>', '<span data-help></span>', '<input name="pay_handle" autocomplete="off" autocapitalize="off" spellcheck="false" required disabled>') + '</div>' +
    '<div class="of-summary"><p class="of-label">Your order</p><dl class="of-review"></dl></div>' +
    // Right before they place it: wear it, tag us
    tagCard(false) +
    ask('Anything else?' + OPTIONAL, 'Questions or special requests', '<textarea name="notes" rows="2"></textarea>'));

  // ---------- The dialog ----------
  var dlg = document.createElement('dialog');
  dlg.className = 'of';
  dlg.setAttribute('aria-label', 'Order ' + ITEM);
  dlg.innerHTML =
    '<div class="of-shell">' +
      '<aside class="of-side" aria-hidden="true"><div class="of-side-photo"><img class="of-side-img" alt=""></div>' +
        '<div class="of-side-info"><p class="caps">Your order</p><p class="of-side-name">' + esc(ITEM) + '</p><dl class="of-receipt"></dl></div>' +
      '</aside>' +
      '<form class="of-main" novalidate>' +
        '<div class="of-head">' +
          '<button type="button" class="of-back caps" data-back>← Back</button>' +
          '<p class="of-count caps" aria-live="polite"></p>' +
          '<button type="button" class="of-x" data-close aria-label="Close">✕</button>' +
        '</div>' +
        '<div class="of-line" aria-hidden="true"><i></i></div>' +
        '<div class="of-body">' + stepSize + stepGet + stepYou + stepPay +
          '<input type="text" name="_gotcha" class="of-trap" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        '</div>' +
        '<p class="of-error" role="alert"></p>' +
        '<div class="of-foot">' +
          '<div class="of-total"><span class="caps">Total</span><strong></strong><small></small></div>' +
          '<button type="submit" class="of-next"><span class="of-next-label"></span>' + ARROW + '</button>' +
        '</div>' +
      '</form>' +
      '<div class="of-done" hidden></div>' +
    '</div>';
  document.body.appendChild(dlg);

  var form = dlg.querySelector('form');
  var done = dlg.querySelector('.of-done');
  var els = form.elements;
  var body = form.querySelector('.of-body');
  var steps = Array.prototype.slice.call(form.querySelectorAll('.of-step'));
  var errorEl = form.querySelector('.of-error');
  var nextBtn = form.querySelector('.of-next');
  var nextLabel = form.querySelector('.of-next-label');
  var current = 0;

  function radio(name) {
    var r = form.querySelector('input[name="' + name + '"]:checked');
    return r ? r.value : '';
  }
  var counts = {};
  LIST.forEach(function (s) { counts[s] = 0; });
  function quantity() {
    return LIST.reduce(function (n, s) { return n + counts[s]; }, 0);
  }
  function currency() { return CONFIG.currencyFor[buyerCountry()] || 'CAD'; }
  function price() { return CONFIG.prices[currency()]; }
  // "M" when every item is one size, "S × 1, L × 1" when sizes are mixed
  function size() {
    if (!SIZES.length) return 'One size';
    var chosen = LIST.filter(function (s) { return counts[s] > 0; });
    if (chosen.length < 2) return chosen[0] || '';
    return chosen.map(function (s) { return s + ' × ' + counts[s]; }).join(', ');
  }
  function mixed(sz) { return String(sz).indexOf('×') !== -1; }
  // "Vine Hoodie, size M × 2", or "Vine Hoodie: S × 1, L × 1" when mixed
  function itemLine(d) {
    return d.item + (d.size === 'One size' ? ' × ' + d.quantity : mixed(d.size) ? ': ' + d.size : ', size ' + d.size + ' × ' + d.quantity);
  }
  function pickupSpot() {
    var name = radio('pickup_location');
    return CONFIG.pickup.filter(function (p) { return p.label === name; })[0];
  }
  // The buyer's country: where they pick up, or where it ships
  function buyerCountry() {
    var d = radio('delivery');
    if (d === 'Pickup') { var p = pickupSpot(); return p ? p.country : ''; }
    if (d === 'Shipping') return shipCountry();
    return '';
  }
  function pickupLine(p) {
    if (!p) return 'Pickup';
    return p.place ? p.place + ', ' + (p.address || p.label) + (p.when ? ' · ' + p.when : '') : p.label + ' (spot coming soon)';
  }
  function getItLine() {
    var d = radio('delivery');
    if (d === 'Pickup') return radio('pickup_location') ? 'Pickup in ' + radio('pickup_location') : 'Pickup';
    if (d === 'Shipping') return 'Ship to ' + (shipCountry() || '');
    return '—';
  }

  // ---------- Live parts: total, receipt, payment, review ----------
  function syncTotal() {
    var q = quantity(), total = price() * q, ship = radio('delivery') === 'Shipping', chosen = !!buyerCountry();
    form.querySelectorAll('.of-sq').forEach(function (row) {
      var n = counts[row.dataset.size] || 0;
      row.querySelector('output').textContent = n;
      row.querySelector('[data-sq="-1"]').disabled = n === 0;
      row.querySelector('[data-sq="1"]').disabled = q >= CONFIG.maxQty;
      row.classList.toggle('on', n > 0);
    });
    form.querySelector('.of-total strong').textContent = q ? money(total) : money(price());
    form.querySelector('.of-total small').textContent = !q ? 'each' : ship ? '+ shipping' : radio('delivery') === 'Pickup' ? 'Free pickup' :
      !chosen ? 'or ' + money(CONFIG.prices.USD * q, 'USD') + ' in the US' : '';
    var rows = [];
    if (SIZES.length) rows.push(['Size', size() || '—']);
    rows.push(['Qty', quantity()], ['Get it', getItLine()], ['Total', money(total) + (ship ? ' + shipping' : '')]);
    dlg.querySelector('.of-receipt').innerHTML = rows.map(function (r) {
      return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
    }).join('');
  }

  function syncDelivery() {
    var d = radio('delivery');
    form.querySelectorAll('.of-reveal').forEach(function (fs) {
      var on = fs.dataset.show === d;
      fs.hidden = !on;
      fs.disabled = !on;
    });
    syncPickup();
    syncCountry();
    syncTotal();
  }

  // The one tap sets the two plain fields the rest of the form reads
  function syncHow() {
    var how = radio('how');
    if (!how) return;
    var ship = how === 'Shipping';
    form.querySelector('input[name="delivery"][value="' + (ship ? 'Shipping' : 'Pickup') + '"]').checked = true;
    form.querySelectorAll('input[name="pickup_location"]').forEach(function (r) { r.checked = !ship && r.value === how; });
  }
  function syncPickup() {}

  // "Chest 70 · Length 69 …" from the page's size table, for the chosen size
  var FIT = {};
  (function () {
    var heads = Array.prototype.map.call(document.querySelectorAll('#size-guide .size-table thead th'), function (th) { return th.textContent.trim(); });
    document.querySelectorAll('#size-guide .size-table tbody tr').forEach(function (tr) {
      var cells = tr.children, parts = [];
      for (var c = 1; c < cells.length; c++) parts.push(heads[c] + ' ' + cells[c].textContent.trim());
      FIT[cells[0].textContent.trim()] = parts.join(' · ') + (heads[0] ? ' ' + heads[0].toLowerCase() : '');
    });
  })();
  function syncFit() {
    form.querySelectorAll('.of-sq').forEach(function (row) {
      row.querySelector('.of-sq-fit').textContent = FIT[row.dataset.size] || '';
    });
  }

  // The country picked, or the one typed in for worldwide shipping
  function shipCountry() {
    var c = radio('country');
    return c === 'Worldwide' ? (els.country_other.value.trim() || 'Worldwide') : c;
  }
  function syncCountry() {
    var c = radio('country'), world = c === 'Worldwide';
    var other = form.querySelector('[data-other-country]');
    other.hidden = !world; els.country_other.disabled = !world;
    // Not every country has states or postal codes, so they're optional outside Canada and the US
    els.region.required = !world; els.postal_code.required = !world;
    form.querySelector('[data-region]').innerHTML = (c === 'United States' ? 'State' : world ? 'State / region' : 'Province') + (world ? OPTIONAL : '');
    form.querySelector('[data-postal]').innerHTML = (c === 'United States' ? 'ZIP code' : 'Postal code') + (world ? OPTIONAL : '');
    form.querySelector('[data-ship-hint]').textContent = world
      ? 'We\'ll email you the shipping cost and how to pay. Import duties or taxes may be charged by your country.'
      : 'We\'ll email you the shipping cost before you pay.';
  }

  function payOptions() {
    var world = radio('delivery') === 'Shipping' && radio('country') === 'Worldwide';
    var list = (CONFIG.payment[world ? 'Worldwide' : buyerCountry()] || []).slice();
    if (radio('delivery') !== 'Pickup') list = list.filter(function (p) { return p.toLowerCase() !== 'cash'; });
    return list;
  }

  function renderPayment() {
    var box = form.querySelector('.of-pay-options');
    var was = radio('payment');
    var list = payOptions();
    if (!list.length) {
      box.innerHTML = '<p class="of-pay-one">We\'ll message you about payment.</p>';
    } else {
      box.innerHTML = list.map(function (p, i) {
        var info = CONFIG.payInfo[p] || {};
        return way(p, p, 'Pay with', info.sub || '', null, i, 'payment');
      }).join('');
      var keep = (was && box.querySelector('input[value="' + was.replace(/"/g, '') + '"]')) || (list.length === 1 && box.querySelector('input'));
      if (keep) keep.checked = true;
    }
    syncHandle();
  }

  // Zelle, Venmo or e-Transfer: ask where to send the payment request
  function syncHandle() {
    var info = CONFIG.payInfo[radio('payment')] || {}, wrap = form.querySelector('.of-handle'), input = els.pay_handle;
    var on = !!info.ask;
    wrap.hidden = !on; input.disabled = !on;
    if (!on) return;
    wrap.querySelector('[data-ask]').textContent = info.ask;
    wrap.querySelector('[data-help]').textContent = info.help || '';
    input.placeholder = info.placeholder || '';
    input.type = 'text';
    // An e-Transfer request usually goes to the email they already gave us
    if (radio('payment') === 'Interac e-Transfer' && !input.value) input.value = els.email.value.trim();
  }

  function renderReview() {
    var d = radio('delivery');
    var where = d === 'Shipping'
      ? [els.address_line1.value, els.address_line2.value, els.city.value, els.region.value, els.postal_code.value, shipCountry()]
          .map(function (s) { return s.trim(); }).filter(Boolean).join(', ')
      : pickupLine(pickupSpot());
    var rows = [
      [SIZES.length ? 'Size' : 'Item', (SIZES.length ? size() + ' · ' : '') + (mixed(size()) ? money(price()) + ' each' : quantity() + ' × ' + money(price())), 0],
      [d === 'Shipping' ? 'Ship to' : 'Pickup', where, 1]
    ];
    form.querySelector('.of-review').innerHTML = rows.map(function (r) {
      return '<div><dt class="caps">' + esc(r[0]) + '</dt><dd>' + esc(r[1]).replace(/\n/g, '<br>') + '</dd>' +
        '<button type="button" class="of-textlink" data-goto="' + r[2] + '">Edit</button></div>';
    }).join('');
  }

  // ---------- Steps ----------
  function go(i, back) {
    current = i;
    steps.forEach(function (s) {
      var on = Number(s.dataset.step) === i;
      s.hidden = !on;
      s.classList.remove('in-fwd', 'in-back');
      if (on) { void s.offsetWidth; s.classList.add(back ? 'in-back' : 'in-fwd'); }
    });
    furthest = Math.max(furthest, i);
    form.querySelector('.of-line').style.setProperty('--p', ((i + 1) / (LAST + 1) * 100) + '%');
    form.querySelector('.of-count').innerHTML = 'Step ' + (i + 1) + ' of ' + (LAST + 1) + ' <span>· ' + STEP_NAMES[i] + '</span>';
    form.querySelector('.of-back').style.visibility = i === 0 ? 'hidden' : 'visible';
    nextLabel.textContent = i === LAST ? 'Place order' : 'Continue';
    nextBtn.classList.toggle('final', i === LAST);
    errorEl.textContent = '';
    if (i === LAST) { renderPayment(); renderReview(); }
    syncTotal();
    body.scrollTop = 0;
    if (window.matchMedia('(pointer: fine)').matches) steps[i].querySelector('.of-step-title').focus({ preventScroll: true });
  }

  // Outline whatever still needs an answer in this step
  function mark(sec) {
    sec.querySelectorAll('.of-field, .of-cards, .of-sizes, .of-seg, .of-qty-row').forEach(function (box) {
      var bad = Array.prototype.some.call(box.querySelectorAll('input, select, textarea'), function (i) {
        return !i.disabled && !i.checkValidity();
      });
      box.classList.toggle('invalid', bad);
    });
  }

  var MESSAGES = ['Pick at least one size to continue.', 'Choose a pickup city, or ship it and add your address.', 'Fill in your name, email and phone number.', 'Choose how you\'ll pay, and fill in anything still empty.'];
  // The email must look like name@domain.com, and the Zelle or Venmo handle must match its kind
  function checkFormats() {
    var email = els.email.value.trim();
    els.email.setCustomValidity(email && !EMAIL_RE.test(email) ? 'Enter a real email address, like name@email.com.' : '');
    var info = CONFIG.payInfo[radio('payment')] || {}, handle = els.pay_handle.value.trim();
    els.pay_handle.setCustomValidity(!els.pay_handle.disabled && handle && info.valid && !info.valid(handle) ? info.invalid : '');
  }

  function stepValid() {
    var sec = steps[current];
    if (current === 0 && quantity() < 1) {
      sec.classList.add('tried');
      sec.querySelector('.of-sq-list').classList.add('invalid');
      errorEl.textContent = MESSAGES[0];
      return false;
    }
    checkFormats();
    var bad = Array.prototype.filter.call(sec.querySelectorAll('input, select, textarea'), function (i) {
      return !i.disabled && !i.checkValidity();
    });
    sec.classList.add('tried');
    mark(sec);
    if (!bad.length) return true;
    var first = bad[0];
    // Say exactly what's wrong when an email or payment handle doesn't look right
    errorEl.textContent = first.value && first.name === 'email' ? 'Enter a real email address, like name@email.com.'
      : first.value && first.name === 'pay_handle' ? (CONFIG.payInfo[radio('payment')] || {}).invalid || MESSAGES[current]
      : MESSAGES[current];
    var box = first.closest('.of-field, .of-cards, .of-sizes, .of-seg') || first;
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (first.type !== 'radio') first.focus({ preventScroll: true });
    return false;
  }

  // ---------- Page: size buttons, hint, order buttons ----------
  openBtn.innerHTML = '<span>Order now</span>' + ARROW;

  var sticky = document.createElement('div');
  sticky.className = 'of-sticky';
  sticky.innerHTML = '<div class="of-sticky-info"><strong>' + esc(ITEM) + '</strong><span class="of-sticky-size"></span></div>' +
    '<button type="button" class="order-open"><span>Order now</span>' + ARROW + '</button>';
  document.body.appendChild(sticky);
  document.body.classList.add('has-of-sticky');

  function refresh() {
    var s = currentSize();
    if (picked) picked.textContent = s || 'Select a size';
    syncFit();
    sticky.querySelector('.of-sticky-size').textContent = money(CONFIG.prices.CAD, 'CAD') + ' · ' + money(CONFIG.prices.USD, 'USD') + (s ? ' · Size ' + s : '');
    if (hint) hint.textContent = !SIZES.length || s
      ? (s ? 'Size ' + s + '. ' : '') + 'Pickup or shipping, and you pay once we confirm.'
      : 'Pick a size, then order. Pickup or shipping, and you pay once we confirm.';
    syncTotal();
  }

  window.selectSize = function (btn) {
    sizeBtns.forEach(function (b) { b.classList.remove('active'); });
    if (btn) btn.classList.add('active');
    refresh();
  };

  function openForm() {
    // Always the church photo (the first one), so the crop lands on the hoodie
    var main = document.querySelector('.gallery-thumbs img') || document.getElementById('gallery-main-img');
    if (main) {
      dlg.querySelector('.of-side-img').src = main.src;
    }
    var s = currentSize();
    if (!quantity() && counts[s || LIST[0]] !== undefined && (s || !SIZES.length)) counts[s || LIST[0]] = 1;
    refresh();
    if (!dlg.open) {
      dlg.showModal();
      document.documentElement.classList.add('of-lock');
      go(0);
    }
  }
  openBtn.addEventListener('click', openForm);
  sticky.querySelector('button').addEventListener('click', openForm);

  // The phone bar shows whenever the page's own order button is off screen
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var show = !entries[0].isIntersecting;
      sticky.classList.toggle('show', show);
      sticky.setAttribute('aria-hidden', String(!show));
    }).observe(openBtn);
  }

  // ---------- Form behaviour ----------
  form.addEventListener('click', function (e) {
    var t = e.target;
    var sq = t.closest('[data-sq]');
    if (sq && !sq.disabled) {
      var name = sq.closest('.of-sq').dataset.size, by = Number(sq.dataset.sq);
      if (by < 0 || quantity() < CONFIG.maxQty) {
        counts[name] = Math.max(0, counts[name] + by);
        var out = sq.parentNode.querySelector('output');
        out.classList.remove('bump'); void out.offsetWidth; out.classList.add('bump');
        form.querySelector('.of-sq-list').classList.remove('invalid');
        if (current === 0) errorEl.textContent = '';
        syncTotal();
      }
    }
    if (t.closest('[data-back]') && current > 0) go(current - 1, true);
    var jump = t.closest('[data-goto]');
    if (jump) { var to = Number(jump.dataset.goto); go(to, to < current); }
    if (t.closest('[data-guide]')) {
      dlg.close();
      var guide = document.getElementById('size-guide');
      guide.open = true;
      guide.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (t.closest('[data-email-order]')) emailOrder(collect());
  });

  form.addEventListener('change', function (e) {
    var n = e.target.name;
    if (n === 'how') {
      syncHow(); syncDelivery();
      // Picking a pickup city is the whole step, so move on by itself
      if (e.target.value !== 'Shipping') setTimeout(function () { if (current === 1 && radio('how') === e.target.value) form.requestSubmit ? form.requestSubmit() : nextBtn.click(); }, 420);
      else setTimeout(function () { var f = form.querySelector('[name="address_line1"]'); if (f && window.matchMedia('(pointer: fine)').matches) f.focus(); }, 60);
    }
    if (n === 'pickup_location') syncPickup();
    if (n === 'payment') {
      syncHandle();
      if (!els.pay_handle.disabled && window.matchMedia('(pointer: fine)').matches) setTimeout(function () { els.pay_handle.focus(); }, 60);
    }
    if (n === 'country') syncCountry();
    syncFit();
    syncTotal();
    if (steps[current].classList.contains('tried')) {
      mark(steps[current]);
      if (!steps[current].querySelector('.invalid')) errorEl.textContent = '';
    }
  });
  form.addEventListener('input', function (e) {
    syncTotal();
    checkFormats();
    if (steps[current].classList.contains('tried')) {
      mark(steps[current]);
      if (!steps[current].querySelector('.invalid')) errorEl.textContent = '';
    }
  });

  dlg.addEventListener('click', function (e) {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
  dlg.addEventListener('close', function () {
    document.documentElement.classList.remove('of-lock');
    if (!done.hidden) {
      form.reset();
      steps.forEach(function (s) { s.classList.remove('tried'); });
      form.querySelectorAll('.invalid').forEach(function (b) { b.classList.remove('invalid'); });
      done.hidden = true;
      form.hidden = false;
      LIST.forEach(function (s) { counts[s] = 0; });
      furthest = 0;
      syncDelivery();
      refresh();
    }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!stepValid()) return;
    if (current < LAST) { go(current + 1); return; }
    var d = collect();
    if (d._gotcha) { showDone(d); return; } // a bot filled the hidden field
    send(d);
  });

  // ---------- Sending ----------
  function orderId() {
    var d = new Date(), pad = function (n) { return ('0' + n).slice(-2); };
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', tail = '';
    for (var i = 0; i < 3; i++) tail += chars[Math.floor(Math.random() * chars.length)];
    return 'ARK-' + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + tail;
  }

  function collect() {
    var fd = new FormData(form), get = function (k) { return (fd.get(k) || '').toString().trim(); };
    var q = quantity();
    return {
      order_id: orderId(),
      submitted: new Date().toLocaleString(),
      item: ITEM,
      size: size(),
      quantity: q,
      unit_price: price(),
      total: price() * q,
      currency: currency(),
      name: get('name'),
      email: get('email'),
      phone: get('phone'),
      instagram: get('instagram'),
      delivery: get('delivery'),
      pickup_location: get('pickup_location'),
      pickup_times: get('pickup_times'),
      address_line1: get('address_line1'),
      address_line2: get('address_line2'),
      city: get('city'),
      region: get('region'),
      postal_code: get('postal_code'),
      country: buyerCountry(),
      payment: get('payment') || 'To be arranged',
      pay_handle: get('pay_handle'),
      notes: get('notes'),
      page: location.href.split('?')[0],
      _gotcha: get('_gotcha')
    };
  }

  function deliveryLine(d) {
    if (d.delivery === 'Pickup') return 'Pickup: ' + pickupLine(CONFIG.pickup.filter(function (p) { return p.label === d.pickup_location; })[0]) + (d.pickup_times ? ' (' + d.pickup_times + ')' : '');
    return 'Ship to ' + [d.address_line1, d.address_line2, d.city, d.region, d.postal_code, d.country].filter(Boolean).join(', ');
  }

  function summary(d) {
    return [
      'Order: ' + d.order_id,
      'Item: ' + itemLine(d),
      'Total: ' + money(d.total, d.currency) + (d.delivery === 'Shipping' ? ' + shipping' : ''),
      '',
      'Name: ' + d.name,
      'Email: ' + d.email,
      'Phone: ' + d.phone,
      d.instagram ? 'Instagram: ' + d.instagram : '',
      '',
      deliveryLine(d),
      'Payment: ' + d.payment + (d.pay_handle ? ' (send the request to ' + d.pay_handle + ')' : ''),
      d.notes ? '\nNotes: ' + d.notes : null
    ].filter(function (l) { return l !== null; }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function emailOrder(d) {
    var subject = 'Order ' + d.order_id + ': ' + itemLine(d);
    if (window.openEmail) window.openEmail(subject, summary(d), CONFIG.email);
    else location.href = 'mailto:' + CONFIG.email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(summary(d));
  }

  function showDone(d, byEmail) {
    var first = d.name.split(/\s+/)[0];
    var spot = CONFIG.pickup.filter(function (p) { return p.label === d.pickup_location; })[0];
    var pay = d.payment === 'Cash' ? 'Bring cash when you pick it up.'
      : d.payment === 'Wise' ? 'Once we confirm, we email you a Wise payment link for ' + money(d.total, d.currency) + ' plus shipping. Pay it in your own currency.'
      : d.payment === 'Bank transfer' ? 'Once we confirm, we email you our bank details for an international wire. Put ' + d.order_id + ' in the reference.'
      : d.payment === 'To be arranged' ? 'We\'ll sort out payment with you.'
      : d.pay_handle ? 'We send ' + (/^[AEIOU]/i.test(d.payment) ? 'an ' : 'a ') + d.payment + ' request to ' + d.pay_handle + ' once we confirm. Just accept it.'
      : 'Pay by ' + d.payment + ' once we confirm. We\'ll send you the details.';
    var getIt = d.delivery === 'Pickup'
      ? (spot && spot.place
          ? 'Grab it ' + (spot.when ? 'on a ' + spot.when.replace(/s$/, '') + ' after Badarak ' : '') + 'at ' + spot.place + (spot.address ? ', ' + spot.address : '') + '.'
          : 'We\'ll be in contact with the ' + d.pickup_location + ' pickup spot and time.')
      : 'We pack it up, ship it, and send you tracking.';
    var next = [
      ['We confirm your order', 'We\'ll be in contact shortly at ' + d.email + (d.delivery === 'Shipping' ? ' with your shipping cost.' : d.delivery === 'Pickup' && spot && spot.when ? ' to set your pickup day.' : '.')],
      ['You pay', pay],
      [d.delivery === 'Pickup' ? 'You pick it up' : 'It ships', getIt + (d.delivery === 'Pickup' && spot && spot.place ? ' We\'ll be in contact shortly to confirm the day.' : '')]
    ];
    done.innerHTML =
      '<div class="of-done-in">' +
        '<button type="button" class="of-x of-done-x" data-close aria-label="Close">✕</button>' +
        '<div class="of-done-badge" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
        '<p class="caps of-done-eyebrow">Order ' + esc(d.order_id) + '</p>' +
        '<h2 class="of-done-title">' + (byEmail ? 'Almost there, ' : 'You\'re in, ') + esc(first) + '.</h2>' +
        '<p class="of-done-msg">' + (byEmail
          ? 'Send the email that just opened to finish your order. Here\'s what happens after.'
          : 'Your order went through. Here\'s what happens next.') + '</p>' +
        '<ol class="of-next-steps">' + next.map(function (r, i) {
          return '<li><span class="of-ns-n">' + (i + 1) + '</span><div><strong>' + esc(r[0]) + '</strong><span>' + esc(r[1]) + '</span></div></li>';
        }).join('') + '</ol>' +
        '<div class="of-done-sum"><span>' + esc(itemLine(d)) + '</span>' +
          '<strong>' + money(d.total, d.currency) + (d.delivery === 'Shipping' ? ' + shipping' : '') + '</strong></div>' +
        // Pops in after the confetti: wear it, tag us, get featured
        tagCard(true) +
        '<button type="button" class="of-next" data-close><span>Back to the shop</span></button>' +
      '</div>';
    form.hidden = true;
    done.hidden = false;
    done.scrollTop = 0;
    if (!byEmail) confetti();
  }

  // A short burst of red, blue and orange when an order goes through
  function confetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var box = document.createElement('div');
    box.className = 'of-confetti';
    box.setAttribute('aria-hidden', 'true');
    var colors = ['var(--red)', 'var(--blue)', 'var(--gold)', 'var(--ink)'];
    for (var i = 0; i < 70; i++) {
      var bit = document.createElement('i');
      bit.style.left = (Math.random() * 100) + '%';
      bit.style.background = colors[i % colors.length];
      bit.style.setProperty('--x', (Math.random() * 160 - 80) + 'px');
      bit.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
      bit.style.animationDelay = (Math.random() * 0.35) + 's';
      bit.style.animationDuration = (1.6 + Math.random() * 1.2) + 's';
      if (i % 3 === 0) bit.style.width = '6px';
      box.appendChild(bit);
    }
    dlg.appendChild(box);
    setTimeout(function () { box.remove(); }, 3400);
  }

  function send(d) {
    var ep = CONFIG.endpoint;
    if (ep === 'PREVIEW') { // test mode: nothing is sent
      if (window.console) console.log('Test order (not sent):\n' + summary(d));
      nextBtn.disabled = true;
      nextLabel.textContent = 'Placing order…';
      setTimeout(function () {
        showDone(d);
        nextBtn.disabled = false;
        nextLabel.textContent = 'Place order';
      }, 900);
      return;
    }
    if (ep.indexOf('REPLACE_') !== -1) {
      emailOrder(d);
      showDone(d, true);
      return;
    }
    nextBtn.disabled = true;
    nextLabel.textContent = 'Sending…';
    var payload = Object.assign({}, d);
    delete payload._gotcha;
    var req = ep.indexOf('script.google.com') !== -1
      ? fetch(ep, { method: 'POST', body: new URLSearchParams(payload) })
      : fetch(ep, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(Object.assign({ _subject: 'New order ' + d.order_id + ': ' + itemLine(d), _replyto: d.email }, payload))
        });
    req.then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json().catch(function () { return {}; });
    }).then(function (json) {
      if (json && json.ok === false) throw new Error(json.error || 'rejected');
      showDone(d);
    }).catch(function () {
      errorEl.innerHTML = 'Your order didn\'t go through. Try again, or <button type="button" class="of-textlink" data-email-order>send it by email</button>.';
    }).then(function () {
      nextBtn.disabled = false;
      nextLabel.textContent = 'Place order';
    });
  }

  // ---------- Start ----------
  var fromUrl = new URLSearchParams(location.search).get('size');
  var match = fromUrl && sizeBtns.filter(function (b) { return b.dataset.size === fromUrl; })[0];
  if (match) match.classList.add('active');
  syncDelivery();
  refresh();
  go(0);
})();
