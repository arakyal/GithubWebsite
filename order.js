// Arakyal — order by Instagram DM or email, for product pages.
// The page sets window.ORDER_ITEM (e.g. 'Vine Hoodie') before this loads.
// A size can be pre-selected from the URL, e.g. product-vine-hoodie.html?size=M
(function () {
  var INSTAGRAM = 'arakyalclothing';
  var EMAIL = 'arakyalclothing@gmail.com';

  var picked = document.getElementById('size-picked');
  var hint = document.getElementById('order-hint');
  var status = document.getElementById('order-status');
  var dmBtn = document.getElementById('order-dm');
  var emailBtn = document.getElementById('order-email');

  function currentSize() {
    var active = document.querySelector('.size-btn.active');
    return active ? active.dataset.size : '';
  }

  function orderLine() {
    var size = currentSize();
    var item = window.ORDER_ITEM || 'item';
    return size === 'One size' ? 'the ' + item : 'the ' + item + ' in size ' + size;
  }

  function refresh() {
    var size = currentSize();
    if (picked) picked.textContent = size || 'Select a size';
    if (!size) return;
    hint.textContent = 'Ordering ' + orderLine() + '. Message us and we\'ll confirm your order and how to pay.';
    hint.classList.remove('warn');
    emailBtn.href = 'mailto:' + EMAIL +
      '?subject=' + encodeURIComponent('Order: ' + window.ORDER_ITEM + (size === 'One size' ? '' : ' (' + size + ')')) +
      '&body=' + encodeURIComponent(
        'Hi! I\'d like to order ' + orderLine() + '.\n\n' +
        'Name: \n' +
        'Pickup (Toronto or Detroit) or shipping? \n' +
        'If shipping, my address: \n');
  }

  window.selectSize = function (btn) {
    document.querySelectorAll('.size-btn').forEach(function (b) { b.classList.remove('active'); });
    btn.classList.add('active');
    refresh();
  };

  function needSize(e) {
    if (currentSize()) return false;
    e.preventDefault();
    hint.textContent = 'Pick a size first.';
    hint.classList.add('warn');
    return true;
  }

  // Instagram can't pre-fill a DM, so copy the message for the customer to paste
  dmBtn.addEventListener('click', function (e) {
    if (needSize(e)) return;
    var msg = 'Hi! I\'d like to order ' + orderLine() + '.';
    if (navigator.clipboard) {
      navigator.clipboard.writeText(msg).then(function () {
        status.textContent = 'Message copied. Paste it into the DM: "' + msg + '"';
      }, function () {
        status.textContent = 'Send us: "' + msg + '"';
      });
    } else {
      status.textContent = 'Send us: "' + msg + '"';
    }
  });
  dmBtn.href = 'https://ig.me/m/' + INSTAGRAM;

  emailBtn.addEventListener('click', needSize);

  var fromUrl = new URLSearchParams(location.search).get('size');
  var match = fromUrl && document.querySelector('.size-btn[data-size="' + fromUrl.replace(/"/g, '') + '"]');
  if (match) match.classList.add('active');
  refresh();
})();
