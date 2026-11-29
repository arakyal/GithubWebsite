// Shared delivery + payment picker for product pages.
// Requires each page to define window.PAYMENT_CONFIG before this script loads:
// {
//   itemName: 'Vine Hoodie',
//   priceCAD: 100,          // listed price in CAD (used for e-Transfer + card)
//   priceUSD: 31,          // placeholder USD-equivalent price (used for Zelle/Venmo)
//   cardFeePct: 0.03,      // surcharge shown for card payments (must match the actual Stripe Payment Link price)
//   etransferEmail: 'REPLACE_ETRANSFER_EMAIL',
//   zelleInfo: 'REPLACE_ZELLE_EMAIL_OR_PHONE',
//   venmoHandle: 'REPLACE_VENMO_HANDLE',
//   contactEmail: 'arakyalclothing@gmail.com',
//   getSize: () => currentlySelectedSizeString
// }

(function () {
  function cfg() {
    return window.PAYMENT_CONFIG || {};
  }

  function fmt(amount) {
    return amount.toFixed(2);
  }

  function sizeSuffix() {
    const c = cfg();
    const size = typeof c.getSize === 'function' ? c.getSize() : '';
    return size ? ' (size ' + size + ')' : '';
  }

  function mailtoLink(subject, body) {
    return 'mailto:' + cfg().contactEmail + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }

  // ---- Delivery: ship vs pickup ----

  function chooseShipping() {
    document.querySelectorAll('.region-tab[data-delivery]').forEach(function (t) {
      t.classList.toggle('active', t.dataset.delivery === 'ship');
    });
    const pickupPointsEl = document.getElementById('pickup-points');
    if (pickupPointsEl) pickupPointsEl.hidden = true;
    const paymentSectionEl = document.getElementById('payment-section');
    if (paymentSectionEl) paymentSectionEl.hidden = true;

    const c = cfg();
    const subject = 'Order request — ' + c.itemName;
    const body = 'Hi, my name is [Your Name], I want to purchase the ' + c.itemName + sizeSuffix() +
      ', and I live at [Your Address]. Let me know the shipping cost and how to pay!';
    window.location.href = mailtoLink(subject, body);
  }
  window.chooseShipping = chooseShipping;

  function choosePickup() {
    document.querySelectorAll('.region-tab[data-delivery]').forEach(function (t) {
      t.classList.toggle('active', t.dataset.delivery === 'pickup');
    });
    const pickupPointsEl = document.getElementById('pickup-points');
    if (pickupPointsEl) pickupPointsEl.hidden = false;
    const paymentSectionEl = document.getElementById('payment-section');
    if (paymentSectionEl) paymentSectionEl.hidden = true;
  }
  window.choosePickup = choosePickup;

  function confirmPickup(point, label) {
    document.querySelectorAll('.region-tab[data-pickup]').forEach(function (t) {
      t.classList.toggle('active', t.dataset.pickup === point);
    });

    const c = cfg();
    const subject = 'Pickup request — ' + c.itemName;
    const body = 'Hi, my name is [Your Name], I\'d like to pick up the ' + c.itemName + sizeSuffix() +
      ' at ' + label + '. Let me know a time that works!';
    window.location.href = mailtoLink(subject, body);

    const paymentSectionEl = document.getElementById('payment-section');
    if (paymentSectionEl) paymentSectionEl.hidden = false;
  }
  window.confirmPickup = confirmPickup;

  // ---- Payment (shown once a pickup point is confirmed — pickup is free, so listed price stands) ----

  function selectRegion(region) {
    document.querySelectorAll('.region-tab[data-region]').forEach(function (t) {
      t.classList.toggle('active', t.dataset.region === region);
    });
    document.querySelectorAll('[data-region-panel]').forEach(function (p) {
      p.hidden = p.dataset.regionPanel !== region;
    });
  }
  window.selectRegion = selectRegion;

  function buildConfirmMailto(method) {
    const c = cfg();
    const subject = 'Payment sent — ' + c.itemName;
    const body = 'Hi, I just sent ' + method + ' for the ' + c.itemName + sizeSuffix() +
      ". Here's a screenshot of the payment — please confirm!";
    return mailtoLink(subject, body);
  }

  function renderPricing() {
    const c = cfg();
    if (!c.priceCAD) return;

    const etransferAmountEl = document.getElementById('etransfer-amount');
    if (etransferAmountEl) etransferAmountEl.textContent = '$' + fmt(c.priceCAD) + ' CAD';

    const etransferEmailEl = document.getElementById('etransfer-email');
    if (etransferEmailEl) etransferEmailEl.textContent = c.etransferEmail;

    const usAmountEl = document.getElementById('us-amount');
    if (usAmountEl && c.priceUSD) usAmountEl.textContent = '$' + fmt(c.priceUSD) + ' USD';

    const zelleEl = document.getElementById('zelle-info');
    if (zelleEl) zelleEl.textContent = c.zelleInfo;

    const venmoEl = document.getElementById('venmo-handle');
    if (venmoEl) venmoEl.textContent = '@' + c.venmoHandle;

    const cardFeePct = c.cardFeePct || 0;
    const cardPrice = c.priceCAD * (1 + cardFeePct);
    const cardBtn = document.getElementById('confirm-card');
    if (cardBtn) cardBtn.textContent = 'Checkout with card — $' + fmt(cardPrice) + ' CAD';

    const cardFeeNoteEl = document.getElementById('card-fee-note');
    if (cardFeeNoteEl && cardFeePct > 0) {
      cardFeeNoteEl.textContent = 'Includes a ' + Math.round(cardFeePct * 100) + '% card processing fee to cover taxes and payment fees.';
    }
  }

  function wireConfirmButtons() {
    const etransferBtn = document.getElementById('confirm-etransfer');
    if (etransferBtn) etransferBtn.addEventListener('click', function (e) {
      e.preventDefault();
      window.location.href = buildConfirmMailto('an Interac e-Transfer');
    });

    const paymentBtn = document.getElementById('confirm-payment');
    if (paymentBtn) paymentBtn.addEventListener('click', function (e) {
      e.preventDefault();
      window.location.href = buildConfirmMailto('a Zelle or Venmo payment');
    });
  }

  async function detectRegion() {
    const note = document.getElementById('region-detect-note');
    let region = 'CA';
    let label = null;
    try {
      const res = await fetch('https://ipapi.co/json/');
      if (!res.ok) throw new Error('geo lookup failed');
      const data = await res.json();
      if (data.country_code === 'US') region = 'US';
      else if (data.country_code === 'CA') region = 'CA';
      else region = 'INTL';
      label = data.country_name || data.country_code;
    } catch (e) {
      region = 'CA';
    }
    selectRegion(region);
    if (note) {
      note.textContent = label
        ? "Detected you're in " + label + " — not right? Pick a different tab above."
        : "Couldn't auto-detect your location — pick your region above.";
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    renderPricing();
    wireConfirmButtons();
    detectRegion();
  });
})();
