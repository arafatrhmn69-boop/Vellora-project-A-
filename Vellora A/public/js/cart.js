(function () {
  "use strict";

  const initial = window.VelloraState || {};
  let items = initial.cart?.items || [];
  let couponCode = initial.cart?.couponCode || "";
  let pending = Promise.resolve();
  let savedCart = { items, couponCode };
  let generation = 0;
  let isSaving = false;

  function persist() {
    const version = ++generation;
    isSaving = true;
    const cart = { items: items.map(line => ({ ...line })), couponCode };
    pending = pending.catch(() => {}).then(async () => {
      try {
        await VelloraAPI.post("cart", cart);
        savedCart = cart;
      } catch (error) {
        if (version === generation) {
          items = savedCart.items;
          couponCode = savedCart.couponCode;
          notify();
          window.dispatchEvent(new Event("vellora:cart-save-error"));
        }
        if (window.VelloraUI) VelloraUI.toast(error.message, "Cart could not be saved");
        throw error;
      } finally {
        if (version === generation) isSaving = false;
      }
    });
    pending.catch(() => {});
  }

  function notify() {
    document.dispatchEvent(new CustomEvent("vellora:cart-updated"));
  }

  function getStoreSettings() {
    return { freeShippingFrom: 5000, shippingFee: 120, ...initial.settings };
  }

  function getSavedCoupons() { return initial.coupons || []; }
  function getActiveCouponCode() { return couponCode; }

  function validateCoupon(code, subtotal) {
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return { valid: false, message: "Enter a promo code." };
    const coupon = getSavedCoupons().find(function (c) {
      return String(c.code || "").toUpperCase() === clean;
    });
    if (!coupon) return { valid: false, message: "Promo code not found." };
    if (!coupon.active) return { valid: false, message: "This promo code is currently inactive." };
    if (coupon.expires && new Date(coupon.expires + "T23:59:59") < new Date()) {
      return { valid: false, message: "This promo code has expired." };
    }
    if (coupon.maxUses && Number(coupon.used || 0) >= Number(coupon.maxUses)) {
      return { valid: false, message: "This promo code has reached its usage limit." };
    }
    if (subtotal < Number(coupon.minOrder || 0)) {
      return {
        valid: false,
        message: "Minimum order of " + formatPrice(coupon.minOrder) + " required for " + clean + "."
      };
    }
    return { valid: true, coupon: coupon };
  }

  function applyCoupon(code) {
    const lines = getDetailedItems();
    const subtotal = lines.reduce(function (sum, line) { return sum + line.subtotal; }, 0);
    const check = validateCoupon(code, subtotal);
    if (!check.valid) return check;
    couponCode = check.coupon.code.toUpperCase();
    persist();
    notify();
    return { valid: true, coupon: check.coupon, message: "Promo code " + check.coupon.code + " applied!" };
  }

  function removeCoupon() {
    couponCode = "";
    persist();
    notify();
  }

  function readCart() { return items.map(line => ({ ...line })); }

  function allProducts() {
    return window.VELLORA_PRODUCTS || [];
  }

  function findProduct(id) {
    return allProducts().find(function (product) { return product.id === String(id); });
  }

  // Save the cart, then tell the page that something changed.
  function writeCart(nextItems) {
    items = nextItems;
    persist();
    notify();
    return nextItems;
  }

  function getCart() {
    // Remove old/broken product IDs from this page view.
    return readCart().filter(function (item) { return !!findProduct(item.id); });
  }

  function addItem(id, qty) {
    const amount = Math.max(1, Math.min(99, parseInt(qty, 10) || 1));
    if (!findProduct(id)) return null;
    const items = getCart();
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
    const items = getCart().filter(function (item) { return item.id !== String(id); });
    return writeCart(items);
  }

  function clearCart() {
    couponCode = "";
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
    const settings = getStoreSettings();
    const lines = getDetailedItems();
    const subtotal = lines.reduce(function (sum, line) { return sum + line.subtotal; }, 0);
    let shipping = subtotal === 0 || subtotal >= settings.freeShippingFrom ? 0 : settings.shippingFee;
    let discount = 0;
    let appliedCoupon = null;

    const activeCode = getActiveCouponCode();
    if (activeCode && subtotal > 0) {
      const check = validateCoupon(activeCode, subtotal);
      if (check.valid && check.coupon) {
        appliedCoupon = check.coupon;
        if (appliedCoupon.type === "percent") {
          discount = Math.min(subtotal, Math.round((subtotal * Math.max(0, Number(appliedCoupon.value || 0))) / 100));
        } else if (appliedCoupon.type === "fixed") {
          discount = Math.min(subtotal, Math.max(0, Number(appliedCoupon.value || 0)));
        } else if (appliedCoupon.type === "shipping") {
          shipping = 0;
        }
      }
    }

    return {
      lines: lines,
      count: lines.reduce(function (sum, line) { return sum + line.qty; }, 0),
      subtotal: subtotal,
      discount: discount,
      coupon: appliedCoupon,
      shipping: shipping,
      total: Math.max(0, subtotal - discount) + shipping,
      freeShippingFrom: settings.freeShippingFrom,
      freeShippingRemaining: Math.max(0, settings.freeShippingFrom - subtotal)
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
    applyCoupon: applyCoupon,
    removeCoupon: removeCoupon,
    getActiveCouponCode: getActiveCouponCode,
    formatPrice: formatPrice,
    updateBadges: updateBadges,
    whenSaved: () => pending,
    checkoutComplete: () => {
      items = [];
      couponCode = "";
      savedCart = { items, couponCode };
      updateBadges();
    }
  };

  document.addEventListener("click", async function (event) {
    const link = event.target.closest?.("a[href]");
    if (!isSaving || !link || event.defaultPrevented || event.button !== 0 || event.metaKey
      || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute("download")
      || link.origin !== location.origin || link.href.split("#")[0] === location.href.split("#")[0]) return;
    event.preventDefault();
    try { await pending; location.href = link.href; } catch (error) { /* Already reported. */ }
  });
  document.addEventListener("DOMContentLoaded", updateBadges);
  document.addEventListener("vellora:cart-updated", updateBadges);
})();
