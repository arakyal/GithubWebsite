// Shop cards: cross out the sizes that are sold out in Shopify, the same way the
// product page does, so a card never offers a size that can't be bought.
//
// Mark a card's size list with the product's number in Shopify:
//   <div class="sizes caps" data-shop-product="15529135079598"> <a class="size">L</a> ... </div>
// The size links' text must match the variant names in Shopify (XS, S, M, L, XL).
//
// The storefront token is Shopify's public key for websites (read products, start a
// checkout), the same one shop-checkout.js uses, so it is safe to have in the page.
(function () {
  var SHOP = { domain: '5xxkz2-sw.myshopify.com', token: '28d0c97c7f3ac09fc713f102d8dec1b5', api: '2025-01' };
  var lists = document.querySelectorAll('.sizes[data-shop-product]');

  Array.prototype.forEach.call(lists, function (list) {
    fetch('https://' + SHOP.domain + '/api/' + SHOP.api + '/graphql.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Storefront-Access-Token': SHOP.token },
      body: JSON.stringify({
        query: 'query ($id: ID!) { product(id: $id) { variants(first: 50) { nodes { title availableForSale } } } }',
        variables: { id: 'gid://shopify/Product/' + list.dataset.shopProduct }
      })
    }).then(function (r) { return r.json(); }).then(function (res) {
      var product = res && res.data && res.data.product;
      if (!product) return; // can't tell: leave every size clickable
      var available = {};
      product.variants.nodes.forEach(function (v) { available[v.title] = v.availableForSale; });
      Array.prototype.forEach.call(list.querySelectorAll('.size'), function (a) {
        var size = a.textContent.trim();
        if (available[size]) return;
        a.classList.add('disabled');
        a.removeAttribute('href');
        a.setAttribute('aria-disabled', 'true');
        a.setAttribute('aria-label', size + ', sold out');
        a.title = 'Sold out';
      });
    }).catch(function () { /* offline or Shopify down: leave the sizes as they are */ });
  });
})();
