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
  const COUPON_STORAGE_KEY = "vellora_cart_coupon_v1";
  const DEFAULT_FREE_SHIPPING_FROM = 5000;
  const DEFAULT_SHIPPING_FEE = 120;

  function getStoreSettings() {
    try {
      const raw = localStorage.getItem("vellora_settings_v1");
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        freeShippingFrom: typeof parsed.freeShippingFrom === "number" && parsed.freeShippingFrom >= 0
          ? parsed.freeShippingFrom
          : DEFAULT_FREE_SHIPPING_FROM,
        shippingFee: typeof parsed.shippingFee === "number" && parsed.shippingFee >= 0
          ? parsed.shippingFee
          : DEFAULT_SHIPPING_FEE
      };
    } catch (error) {
      return {
        freeShippingFrom: DEFAULT_FREE_SHIPPING_FROM,
        shippingFee: DEFAULT_SHIPPING_FEE
      };
    }
  }

  function getSavedCoupons() {
    try {
      const raw = localStorage.getItem("vellora_coupons_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (error) {
      // Fallback to default demo coupons below
    }
    return [
      { id: "cpn-1", code: "VELLORA10", type: "percent", value: 10, minOrder: 2000, active: true, maxUses: 200, used: 42, expires: "2026-12-31" },
      { id: "cpn-2", code: "LUXE500", type: "fixed", value: 500, minOrder: 4000, active: true, maxUses: 100, used: 19, expires: "2026-12-31" },
      { id: "cpn-3", code: "FREESHIP", type: "shipping", value: 0, minOrder: 1000, active: true, maxUses: 300, used: 65, expires: "2026-12-31" }
    ];
  }

  function getActiveCouponCode() {
    try {
      return localStorage.getItem(COUPON_STORAGE_KEY) || "";
    } catch (error) {
      return "";
    }
  }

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
    try {
      localStorage.setItem(COUPON_STORAGE_KEY, check.coupon.code.toUpperCase());
    } catch (error) {
      // ignore
    }
    try {
      window.dispatchEvent(new CustomEvent("vellora:cart-updated"));
    } catch (error) {}
    return { valid: true, coupon: check.coupon, message: "Promo code " + check.coupon.code + " applied!" };
  }

  function removeCoupon() {
    try {
      localStorage.removeItem(COUPON_STORAGE_KEY);
    } catch (error) {}
    try {
      window.dispatchEvent(new CustomEvent("vellora:cart-updated"));
    } catch (error) {}
  }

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
    removeCoupon();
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
          discount = Math.round((subtotal * Number(appliedCoupon.value || 0)) / 100);
        } else if (appliedCoupon.type === "fixed") {
          discount = Math.min(subtotal, Number(appliedCoupon.value || 0));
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
    storageKey: STORAGE_KEY
  };

  document.addEventListener("DOMContentLoaded", updateBadges);
  document.addEventListener("vellora:cart-updated", updateBadges);
})();
