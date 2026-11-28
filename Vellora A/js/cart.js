/* ============================================================
   cart.js
   ------------------------------------------------------------
   The cart is a small array saved in localStorage.
   Example saved value: [{"id":"wallets-01","qty":2}]
   No server or database is used.
   ============================================================ */
(function () {
  "use strict";

  const STORAGE_KEY = "vellora_cart_v1";
  const FREE_SHIPPING_FROM = 5000;
  const SHIPPING_FEE = 120;

  // Read and clean the saved cart. try/catch protects private browsing modes.
  function readCart() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(function (item) { return item && item.id; })
        .map(function (item) {
          return {
            id: String(item.id),
            qty: Math.max(1, Math.min(99, parseInt(item.qty, 10) || 1))
          };
        });
    } catch (error) {
      return [];
    }
  }

  function allProducts() {
    return window.VELLORA_PRODUCTS || [];
  }

  function findProduct(id) {
    return allProducts().find(function (product) { return product.id === String(id); });
  }

  // Save the cart, then tell the page that something changed.
  function writeCart(items) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (error) {
      // The site still works for this visit even if storage is blocked.
    }
    try {
      window.dispatchEvent(new CustomEvent("vellora:cart-updated"));
    } catch (error) {
      // CustomEvent is supported by modern browsers.
    }
    updateBadges();
    return items;
  }

  function getCart() {
    // Remove old/broken product IDs from this page view.
    return readCart().filter(function (item) { return !!findProduct(item.id); });
  }

  function addItem(id, qty) {
    const amount = Math.max(1, Math.min(99, parseInt(qty, 10) || 1));
    if (!findProduct(id)) return null;
    const items = readCart();
    const existing = items.find(function (item) { return item.id === String(id); });
    if (existing) {
      existing.qty = Math.max(1, Math.min(99, existing.qty + amount));
    } else {
      items.push({ id: String(id), qty: amount });
    }
    writeCart(items);
    return findProduct(id);
  }

  function setQty(id, qty) {
    const amount = parseInt(qty, 10);
    const items = readCart();
    const existing = items.find(function (item) { return item.id === String(id); });
    if (!existing) return getCart();
    if (!amount || amount <= 0) {
      return removeItem(id);
    }
    existing.qty = Math.max(1, Math.min(99, amount));
    return writeCart(items);
  }

  function removeItem(id) {
    const items = readCart().filter(function (item) { return item.id !== String(id); });
    return writeCart(items);
  }

  function clearCart() {
    return writeCart([]);
  }

  function getCount() {
    return getCart().reduce(function (sum, item) { return sum + item.qty; }, 0);
  }

  // Join cart items with full product information for cart.html / checkout.html.
  function getDetailedItems() {
    return getCart().map(function (item) {
      const product = findProduct(item.id);
      return {
        id: item.id,
        qty: item.qty,
        product: product,
        subtotal: product.price * item.qty
      };
    }).filter(function (line) { return !!line.product; });
  }

  function getTotals() {
    const lines = getDetailedItems();
    const subtotal = lines.reduce(function (sum, line) { return sum + line.subtotal; }, 0);
    const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE;
    return {
      lines: lines,
      count: lines.reduce(function (sum, line) { return sum + line.qty; }, 0),
      subtotal: subtotal,
      shipping: shipping,
      total: subtotal + shipping,
      freeShippingFrom: FREE_SHIPPING_FROM,
      freeShippingRemaining: Math.max(0, FREE_SHIPPING_FROM - subtotal)
    };
  }

  function formatPrice(amount) {
    return "৳" + Number(amount || 0).toLocaleString("en-BD");
  }

  // Every navbar badge has the data-cart-count attribute.
  function updateBadges() {
    const count = getCount();
    document.querySelectorAll("[data-cart-count]").forEach(function (badge) {
      badge.textContent = count;
      badge.classList.toggle("is-zero", count === 0);
      badge.setAttribute("aria-label", count + " items in cart");
    });
  }

  // Public functions other scripts are allowed to call.
  window.VelloraCart = {
    addItem: addItem,
    setQty: setQty,
    removeItem: removeItem,
    clearCart: clearCart,
    getCart: getCart,
    getCount: getCount,
    getDetailedItems: getDetailedItems,
    getTotals: getTotals,
    formatPrice: formatPrice,
    updateBadges: updateBadges,
    storageKey: STORAGE_KEY
  };

  document.addEventListener("DOMContentLoaded", updateBadges);
  document.addEventListener("vellora:cart-updated", updateBadges);
})();
