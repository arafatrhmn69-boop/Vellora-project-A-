/* ============================================================
   admin-data.js
   ------------------------------------------------------------
   Admin Studio view data, analytics and backups.
   Changes are saved transactionally through the PHP API.
   ============================================================ */
(function () {
  "use strict";

  const KEYS = Object.fromEntries(["products", "categories", "orders", "coupons", "subscribers", "settings", "activity", "customersExtra"].map(key => [key, key]));
  const initial = window.VelloraState || {};
  let data = initial.data || {};
  let versions = initial.versions || {};
  let dirty = {};
  let saving = false;
  let blocked = false;

  async function flush() {
    if (saving || blocked || !Object.keys(dirty).length) return;
    saving = true;
    const changes = dirty;
    dirty = {};
    try {
      const snapshot = await VelloraAPI.post("admin-save", { changes, versions });
      data = { ...snapshot.data, ...dirty };
      versions = snapshot.versions;
      syncWindowGlobals();
      window.dispatchEvent(new Event("vellora:admin-synced"));
    } catch (error) {
      blocked = true;
      window.dispatchEvent(new CustomEvent("vellora:admin-save-error", { detail: error.message }));
    } finally {
      saving = false;
      if (!blocked) flush();
    }
  }

  const DEFAULT_SETTINGS = {
    storeName: "VELLORA",
    tagline: "Quiet luxury, worn every day.",
    supportEmail: "concierge@vellora.com.bd",
    supportPhone: "+880 1711-009842",
    address: "House 24, Road 11, Banani, Dhaka 1213",
    freeShippingFrom: 5000,
    shippingFee: 120,
    lowStockThreshold: 10,
    announcementEnabled: true,
    announcementText: "Complimentary gift packaging on every order · Free delivery over ৳5,000 · Use code VELLORA10 for 10% off",
    payments: {
      cod: true,
      bkash: true,
      nagad: true,
      cardOnDelivery: true
    },
    adminName: "Arafat Rahman",
    adminRole: "Store Director",
    adminEmail: "admin@vellora.com"
  };

  const ORDER_STATUSES = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"];

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function readJSON(key, fallback) {
    return clone(data[key] ?? fallback);
  }

  function writeJSON(key, value) {
    data[key] = clone(value);
    dirty[key] = data[key];
    queueMicrotask(flush);
  }

  function syncWindowGlobals() {
    const cats = getCategories();
    const prods = getProducts();
    window.VELLORA_CATEGORIES = cats;
    window.VELLORA_PRODUCTS = prods;
    window.products = prods;
  }

  // ---------- Getters ----------
  function getProducts() {
    const list = readJSON(KEYS.products, []);
    return Array.isArray(list) ? list : [];
  }

  function getCategories() {
    const list = readJSON(KEYS.categories, []);
    return Array.isArray(list) ? list : [];
  }

  function getOrders() {
    const list = readJSON(KEYS.orders, []);
    return Array.isArray(list) ? list : [];
  }

  function getCoupons() {
    const list = readJSON(KEYS.coupons, []);
    return Array.isArray(list) ? list : [];
  }

  function getSubscribers() {
    const list = readJSON(KEYS.subscribers, []);
    return Array.isArray(list) ? list : [];
  }

  function getSettings() {
    const saved = readJSON(KEYS.settings, {});
    return Object.assign({}, clone(DEFAULT_SETTINGS), saved, {
      payments: Object.assign({}, DEFAULT_SETTINGS.payments, saved.payments || {})
    });
  }

  function getActivity() {
    const list = readJSON(KEYS.activity, []);
    return Array.isArray(list) ? list : [];
  }

  function getExtraCustomers() {
    const list = readJSON(KEYS.customersExtra, []);
    return Array.isArray(list) ? list : [];
  }

  // ---------- Activity Logging ----------
  function logActivity(type, title, detail) {
    const settings = getSettings();
    const logs = getActivity();
    logs.unshift({
      id: "act-" + Date.now() + "-" + Math.floor(Math.random() * 999),
      type: type || "system",
      title: title,
      detail: detail || "",
      actor: settings.adminName || "Admin",
      time: new Date().toISOString()
    });
    writeJSON(KEYS.activity, logs.slice(0, 150));
  }

  function clearActivity() {
    writeJSON(KEYS.activity, []);
  }

  // ---------- Products CRUD ----------
  function saveProducts(list) {
    writeJSON(KEYS.products, list);
    syncWindowGlobals();
  }

  function upsertProduct(productData) {
    const list = getProducts();
    const cats = getCategories();
    const cat = cats.find(function (c) { return c.slug === productData.category; });
    const stock = Math.max(0, parseInt(productData.stock, 10) || 0);
    const id = productData.id && productData.id.trim()
      ? productData.id.trim()
      : (productData.category || "item") + "-" + Date.now().toString().slice(-4);

    const record = {
      id: id,
      sku: productData.sku || ("VL-" + (productData.category || "ITM").slice(0, 3).toUpperCase() + "-" + id.slice(-3).toUpperCase()),
      name: String(productData.name || "Untitled Product").trim(),
      category: productData.category || (cats[0] ? cats[0].slug : "wallets"),
      categoryName: cat ? cat.name : (productData.categoryName || "General"),
      price: Math.max(0, Number(productData.price) || 0),
      oldPrice: Number(productData.oldPrice) > 0 ? Number(productData.oldPrice) : 0,
      stock: stock,
      status: stock === 0 ? "out-of-stock" : (productData.status || "active"),
      description: String(productData.description || "").trim(),
      specs: productData.specs || {},
      images: Array.isArray(productData.images) && productData.images.length
        ? productData.images
        : [
            "https://picsum.photos/seed/" + encodeURIComponent(id + "-1") + "/900/1100",
            "https://picsum.photos/seed/" + encodeURIComponent(id + "-2") + "/900/1100",
            "https://picsum.photos/seed/" + encodeURIComponent(id + "-3") + "/900/1100",
            "https://picsum.photos/seed/" + encodeURIComponent(id + "-4") + "/900/1100",
            "https://picsum.photos/seed/" + encodeURIComponent(id + "-5") + "/900/1100"
          ],
      rating: String(productData.rating || "4.8"),
      reviews: Math.max(0, parseInt(productData.reviews, 10) || 0),
      badge: String(productData.badge || "").trim(),
      featured: !!productData.featured,
      gymGroup: productData.category === "gym-accessories" ? (productData.gymGroup || "Training") : ""
    };

    const idx = list.findIndex(function (p) { return p.id === id; });
    const isEdit = idx !== -1;
    if (isEdit) {
      list[idx] = record;
      logActivity("product", "Updated product " + record.name, "Price: ৳" + record.price.toLocaleString("en-BD") + " · Stock: " + record.stock);
    } else {
      list.unshift(record);
      logActivity("product", "Added new product " + record.name, "Category: " + record.categoryName + " · Price: ৳" + record.price.toLocaleString("en-BD"));
    }
    saveProducts(list);
    return { product: record, isEdit: isEdit };
  }

  function deleteProducts(ids) {
    const idSet = {};
    ids.forEach(function (id) { idSet[id] = true; });
    const before = getProducts();
    const after = before.filter(function (p) { return !idSet[p.id]; });
    saveProducts(after);
    const removed = before.length - after.length;
    if (removed > 0) {
      logActivity("product", "Deleted " + removed + " product(s)", "Removed IDs: " + ids.slice(0, 4).join(", ") + (ids.length > 4 ? "…" : ""));
    }
    return removed;
  }

  function duplicateProduct(id) {
    const list = getProducts();
    const orig = list.find(function (p) { return p.id === id; });
    if (!orig) return null;
    const copy = clone(orig);
    copy.id = orig.category + "-" + Date.now().toString().slice(-4);
    copy.sku = "VL-" + orig.category.slice(0, 3).toUpperCase() + "-" + copy.id.slice(-3);
    copy.name = orig.name + " (Copy)";
    copy.badge = "New Arrival";
    list.unshift(copy);
    saveProducts(list);
    logActivity("product", "Duplicated product " + orig.name, "Created " + copy.id);
    return copy;
  }

  function updateStock(id, newStock) {
    const list = getProducts();
    const p = list.find(function (item) { return item.id === id; });
    if (!p) return null;
    const qty = Math.max(0, Math.min(9999, parseInt(newStock, 10) || 0));
    const prev = p.stock || 0;
    p.stock = qty;
    p.status = qty === 0 ? "out-of-stock" : "active";
    saveProducts(list);
    if (prev !== qty) {
      logActivity("inventory", "Stock updated for " + p.name, prev + " → " + qty + " units");
    }
    return p;
  }

  function bulkUpdateProducts(ids, action, payload) {
    const idSet = {};
    ids.forEach(function (id) { idSet[id] = true; });
    const list = getProducts();
    let count = 0;

    list.forEach(function (p) {
      if (!idSet[p.id]) return;
      count++;
      if (action === "feature") p.featured = !!payload;
      if (action === "badge") p.badge = String(payload || "");
      if (action === "restock") {
        p.stock = (p.stock || 0) + (parseInt(payload, 10) || 15);
        p.status = "active";
      }
      if (action === "price-percent") {
        const pct = Number(payload) || 0;
        const nextPrice = Math.max(50, Math.round((p.price * (1 + pct / 100)) / 10) * 10);
        if (pct < 0 && (!p.oldPrice || p.oldPrice < p.price)) {
          p.oldPrice = p.price;
        }
        p.price = nextPrice;
      }
    });

    saveProducts(list);
    logActivity("product", "Bulk updated " + count + " product(s)", "Action: " + action + (payload !== undefined ? " (" + payload + ")" : ""));
    return count;
  }

  // ---------- Categories CRUD ----------
  function saveCategories(list) {
    list.forEach(function (cat, idx) {
      cat.number = String(idx + 1).padStart(2, "0");
    });
    writeJSON(KEYS.categories, list);
    syncWindowGlobals();
  }

  function upsertCategory(data) {
    const list = getCategories();
    const slug = (data.slug || data.name || "category")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || ("cat-" + Date.now().toString().slice(-4));

    const existingIdx = list.findIndex(function (c) { return c.slug === (data.originalSlug || slug); });
    const record = {
      slug: existingIdx !== -1 ? list[existingIdx].slug : slug,
      name: String(data.name || "New Category").trim(),
      blurb: String(data.blurb || "Curated luxury essentials by Vellora.").trim(),
      image: String(data.image || "").trim() || ("https://picsum.photos/seed/vellora-cover-" + encodeURIComponent(slug) + "/900/700"),
      material: String(data.material || "Premium curated materials").trim(),
      size: String(data.size || "Standard fit").trim(),
      care: String(data.care || "Wipe with a soft dry cloth.").trim(),
      warranty: String(data.warranty || "12 months").trim(),
      audience: String(data.audience || "Men & Women").trim(),
      basePrice: Number(data.basePrice) || 1990,
      step: Number(data.step) || 200
    };

    if (existingIdx !== -1) {
      list[existingIdx] = Object.assign({}, list[existingIdx], record);
      // Sync categoryName across products in this category
      const prods = getProducts();
      prods.forEach(function (p) {
        if (p.category === record.slug) p.categoryName = record.name;
      });
      saveProducts(prods);
      logActivity("category", "Updated category " + record.name, "Slug: " + record.slug);
    } else {
      list.push(record);
      logActivity("category", "Created category " + record.name, "Slug: " + record.slug);
    }

    saveCategories(list);
    return record;
  }

  function deleteCategory(slug) {
    const list = getCategories().filter(function (c) { return c.slug !== slug; });
    saveCategories(list);
    logActivity("category", "Deleted category " + slug, "Category removed from storefront navigation");
  }

  // ---------- Orders CRUD ----------
  function saveOrders(list) {
    writeJSON(KEYS.orders, list);
  }

  function createOrder(payload) {
    const orders = getOrders();
    const settings = getSettings();
    const items = payload.items || [];
    const subtotal = items.reduce(function (sum, item) { return sum + (Number(item.price) * Number(item.qty)); }, 0);
    const discount = Math.min(subtotal, Math.max(0, Number(payload.discount) || 0));
    const shipping = payload.shipping !== undefined
      ? Number(payload.shipping)
      : (subtotal >= settings.freeShippingFrom ? 0 : settings.shippingFee);
    const total = Math.max(0, subtotal - discount) + shipping;
    const orderId = "VL-" + Date.now().toString().slice(-6);

    const order = {
      id: orderId,
      date: new Date().toISOString(),
      customerName: String(payload.customerName || "Walk-in Customer").trim(),
      phone: String(payload.phone || "").trim(),
      email: String(payload.email || "").trim(),
      address: String(payload.address || "").trim(),
      city: String(payload.city || "Dhaka").trim(),
      postal: String(payload.postal || "").trim(),
      notes: String(payload.notes || "").trim(),
      payment: payload.payment || "Cash on Delivery",
      paymentStatus: payload.paymentStatus || "Unpaid",
      transactionNote: String(payload.transactionNote || "").trim(),
      status: payload.status || "Pending",
      couponCode: String(payload.couponCode || "").trim().toUpperCase(),
      subtotal: subtotal,
      discount: discount,
      shipping: shipping,
      total: total,
      items: items,
      adminNote: String(payload.adminNote || "Created manually in Admin Studio").trim()
    };

    orders.unshift(order);
    saveOrders(orders);

    // Decrement product stock
    const prods = getProducts();
    items.forEach(function (line) {
      const p = prods.find(function (item) { return item.id === line.id; });
      if (p) {
        p.stock = Math.max(0, (p.stock || 0) - (parseInt(line.qty, 10) || 1));
        if (p.stock === 0) p.status = "out-of-stock";
      }
    });
    saveProducts(prods);

    logActivity("order", "Created manual order " + orderId, order.customerName + " · ৳" + total.toLocaleString("en-BD"));
    return order;
  }

  function updateOrder(orderId, patch) {
    const orders = getOrders();
    const order = orders.find(function (o) { return o.id === orderId; });
    if (!order) return null;
    const prevStatus = order.status;
    Object.assign(order, patch);
    if (patch.status === "Delivered" && !patch.paymentStatus) {
      order.paymentStatus = "Paid";
    }
    saveOrders(orders);
    if (patch.status && patch.status !== prevStatus) {
      logActivity("order", "Order " + orderId + " → " + patch.status, "Customer: " + order.customerName + " (was " + prevStatus + ")");
    } else if (patch.adminNote !== undefined) {
      logActivity("order", "Updated note on " + orderId, patch.adminNote || "Cleared note");
    }
    return order;
  }

  function deleteOrder(orderId) {
    const orders = getOrders().filter(function (o) { return o.id !== orderId; });
    saveOrders(orders);
    logActivity("order", "Deleted order " + orderId, "Removed permanently from order log");
  }

  // ---------- Coupons CRUD ----------
  function upsertCoupon(data) {
    const list = getCoupons();
    const id = data.id || ("cpn-" + Date.now());
    const record = {
      id: id,
      code: String(data.code || "").trim().toUpperCase(),
      description: String(data.description || "").trim(),
      type: data.type || "percent",
      value: Number(data.value) || 0,
      minOrder: Math.max(0, Number(data.minOrder) || 0),
      maxUses: Math.max(0, parseInt(data.maxUses, 10) || 0),
      used: Math.max(0, parseInt(data.used, 10) || 0),
      expires: data.expires || "2026-12-31",
      active: data.active !== false
    };
    const idx = list.findIndex(function (c) { return c.id === id; });
    if (idx !== -1) {
      record.used = list[idx].used || 0;
      list[idx] = record;
      logActivity("coupon", "Updated coupon " + record.code, record.description);
    } else {
      list.unshift(record);
      logActivity("coupon", "Created coupon " + record.code, record.description);
    }
    writeJSON(KEYS.coupons, list);
    return record;
  }

  function toggleCoupon(id) {
    const list = getCoupons();
    const item = list.find(function (c) { return c.id === id; });
    if (!item) return null;
    item.active = !item.active;
    writeJSON(KEYS.coupons, list);
    logActivity("coupon", (item.active ? "Activated" : "Paused") + " coupon " + item.code, "");
    return item;
  }

  function deleteCoupon(id) {
    const list = getCoupons();
    const target = list.find(function (c) { return c.id === id; });
    writeJSON(KEYS.coupons, list.filter(function (c) { return c.id !== id; }));
    if (target) logActivity("coupon", "Deleted coupon " + target.code, "");
  }

  // ---------- Customers & Subscribers ----------
  function getCustomers() {
    const orders = getOrders();
    const extras = getExtraCustomers();
    const map = {};

    extras.forEach(function (c) {
      const key = (c.phone || c.email || c.name).toLowerCase();
      map[key] = {
        key: key,
        name: c.name,
        phone: c.phone || "—",
        email: c.email || "—",
        city: c.city || "Dhaka",
        address: c.address || "",
        note: c.note || "",
        orders: [],
        orderCount: 0,
        totalSpent: 0,
        lastOrderDate: c.createdAt || null
      };
    });

    orders.forEach(function (o) {
      const key = (o.phone || o.email || o.customerName).toLowerCase();
      if (!map[key]) {
        map[key] = {
          key: key,
          name: o.customerName,
          phone: o.phone || "—",
          email: o.email || "—",
          city: o.city || "Dhaka",
          address: o.address || "",
          note: "",
          orders: [],
          orderCount: 0,
          totalSpent: 0,
          lastOrderDate: o.date
        };
      }
      const c = map[key];
      c.orders.push(o);
      c.orderCount += 1;
      if (o.status !== "Cancelled") {
        c.totalSpent += Number(o.total) || 0;
      }
      if (!c.lastOrderDate || new Date(o.date) > new Date(c.lastOrderDate)) {
        c.lastOrderDate = o.date;
        c.city = o.city || c.city;
        c.address = o.address || c.address;
      }
      if (o.email && c.email === "—") c.email = o.email;
    });

    return Object.values(map).map(function (c) {
      c.tier = c.totalSpent >= 20000 ? "Platinum" : (c.totalSpent >= 10000 ? "Gold" : "Silver");
      return c;
    }).sort(function (a, b) { return b.totalSpent - a.totalSpent; });
  }

  function addCustomer(data) {
    const list = getExtraCustomers();
    const rec = {
      id: "cust-" + Date.now(),
      name: String(data.name || "").trim(),
      phone: String(data.phone || "").trim(),
      email: String(data.email || "").trim(),
      city: String(data.city || "Dhaka").trim(),
      address: String(data.address || "").trim(),
      note: String(data.note || "").trim(),
      createdAt: new Date().toISOString()
    };
    list.unshift(rec);
    writeJSON(KEYS.customersExtra, list);
    logActivity("customer", "Added customer " + rec.name, rec.city + " · " + rec.phone);
    return rec;
  }

  function addSubscriber(email, source) {
    const clean = String(email || "").trim().toLowerCase();
    if (!clean) return null;
    const list = getSubscribers();
    if (list.some(function (s) { return s.email === clean; })) return null;
    const rec = {
      id: "sub-" + Date.now(),
      email: clean,
      source: source || "Admin Manual",
      date: new Date().toISOString().slice(0, 10),
      status: "Subscribed"
    };
    list.unshift(rec);
    writeJSON(KEYS.subscribers, list);
    logActivity("subscriber", "Added subscriber " + clean, "Source: " + rec.source);
    return rec;
  }

  function deleteSubscriber(id) {
    const list = getSubscribers().filter(function (s) { return s.id !== id; });
    writeJSON(KEYS.subscribers, list);
  }

  // ---------- Settings ----------
  function saveSettings(patch) {
    const next = Object.assign({}, getSettings(), patch);
    writeJSON(KEYS.settings, next);
    logActivity("settings", "Updated store settings", "Free shipping ≥ ৳" + next.freeShippingFrom + " · Delivery ৳" + next.shippingFee);
    return next;
  }

  // ---------- Analytics Engine ----------
  function getAnalytics(rangeDays) {
    const days = rangeDays || 14;
    const products = getProducts();
    const categories = getCategories();
    const orders = getOrders();
    const customers = getCustomers();
    const settings = getSettings();
    const lowThreshold = Number(settings.lowStockThreshold || 10);

    const validOrders = orders.filter(function (o) { return o.status !== "Cancelled"; });
    const totalRevenue = validOrders.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0);
    const deliveredOrders = orders.filter(function (o) { return o.status === "Delivered"; });
    const pendingOrders = orders.filter(function (o) { return o.status === "Pending" || o.status === "Confirmed" || o.status === "Processing"; });
    const aov = validOrders.length ? Math.round(totalRevenue / validOrders.length) : 0;
    const fulfillmentRate = validOrders.length ? Math.round((deliveredOrders.length / validOrders.length) * 100) : 0;

    const outOfStock = products.filter(function (p) { return (p.stock || 0) <= 0; });
    const lowStock = products.filter(function (p) { return (p.stock || 0) > 0 && (p.stock || 0) <= lowThreshold; });
    const inventoryValue = products.reduce(function (s, p) { return s + (Number(p.price) || 0) * (Number(p.stock) || 0); }, 0);

    // Daily trend for last N days
    const dailyMap = {};
    const dailySeries = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      const entry = { date: key, label: label, revenue: 0, orders: 0 };
      dailyMap[key] = entry;
      dailySeries.push(entry);
    }

    validOrders.forEach(function (o) {
      const key = String(o.date || "").slice(0, 10);
      if (dailyMap[key]) {
        dailyMap[key].revenue += Number(o.total) || 0;
        dailyMap[key].orders += 1;
      }
    });

    // Category revenue & units
    const catRevMap = {};
    const prodSalesMap = {};
    validOrders.forEach(function (o) {
      (o.items || []).forEach(function (item) {
        const catKey = item.categoryName || item.category || "Other";
        if (!catRevMap[catKey]) catRevMap[catKey] = { name: catKey, revenue: 0, units: 0 };
        catRevMap[catKey].revenue += (Number(item.price) || 0) * (Number(item.qty) || 1);
        catRevMap[catKey].units += Number(item.qty) || 1;

        if (!prodSalesMap[item.id]) {
          prodSalesMap[item.id] = {
            id: item.id,
            name: item.name,
            categoryName: item.categoryName || item.category,
            image: item.image,
            units: 0,
            revenue: 0
          };
        }
        prodSalesMap[item.id].units += Number(item.qty) || 1;
        prodSalesMap[item.id].revenue += (Number(item.price) || 0) * (Number(item.qty) || 1);
      });
    });

    const categorySales = Object.values(catRevMap).sort(function (a, b) { return b.revenue - a.revenue; });
    const topProducts = Object.values(prodSalesMap)
      .map(function (entry) {
        const live = products.find(function (p) { return p.id === entry.id; });
        return Object.assign({}, entry, {
          stock: live ? live.stock : 0,
          price: live ? live.price : 0,
          image: (live && live.images && live.images[0]) || entry.image
        });
      })
      .sort(function (a, b) { return b.revenue - a.revenue; })
      .slice(0, 6);

    // Status counts
    const statusCounts = {};
    ORDER_STATUSES.forEach(function (st) { statusCounts[st] = 0; });
    orders.forEach(function (o) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
    });

    // Payment breakdown
    const paymentMap = {};
    validOrders.forEach(function (o) {
      const pm = o.payment || "Cash on Delivery";
      if (!paymentMap[pm]) paymentMap[pm] = { name: pm, count: 0, revenue: 0 };
      paymentMap[pm].count += 1;
      paymentMap[pm].revenue += Number(o.total) || 0;
    });
    const paymentBreakdown = Object.values(paymentMap).sort(function (a, b) { return b.revenue - a.revenue; });

    // City breakdown
    const cityMap = {};
    validOrders.forEach(function (o) {
      const city = o.city || "Dhaka";
      if (!cityMap[city]) cityMap[city] = { city: city, count: 0, revenue: 0 };
      cityMap[city].count += 1;
      cityMap[city].revenue += Number(o.total) || 0;
    });
    const cityBreakdown = Object.values(cityMap).sort(function (a, b) { return b.revenue - a.revenue; });

    const repeatCustomers = customers.filter(function (c) { return c.orderCount > 1; }).length;

    return {
      totalRevenue: totalRevenue,
      totalOrders: orders.length,
      validOrdersCount: validOrders.length,
      pendingCount: pendingOrders.length,
      deliveredCount: deliveredOrders.length,
      aov: aov,
      fulfillmentRate: fulfillmentRate,
      productCount: products.length,
      categoryCount: categories.length,
      outOfStockCount: outOfStock.length,
      lowStockCount: lowStock.length,
      inventoryValue: inventoryValue,
      customerCount: customers.length,
      repeatCustomerRate: customers.length ? Math.round((repeatCustomers / customers.length) * 100) : 0,
      dailySeries: dailySeries,
      categorySales: categorySales,
      topProducts: topProducts,
      statusCounts: statusCounts,
      paymentBreakdown: paymentBreakdown,
      cityBreakdown: cityBreakdown
    };
  }

  // ---------- Export / Import / Reset ----------
  function exportBackupJSON() {
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      version: 1,
      store: "Vellora",
      categories: getCategories(),
      products: getProducts(),
      orders: getOrders(),
      coupons: getCoupons(),
      subscribers: getSubscribers(),
      settings: getSettings(),
      activity: getActivity(),
      customersExtra: getExtraCustomers()
    }, null, 2);
  }

  function importBackupJSON(jsonString) {
    const data = JSON.parse(jsonString);
    if (!data || typeof data !== "object") throw new Error("Invalid backup file.");
    if (Array.isArray(data.categories)) writeJSON(KEYS.categories, data.categories);
    if (Array.isArray(data.products)) writeJSON(KEYS.products, data.products);
    if (Array.isArray(data.orders)) writeJSON(KEYS.orders, data.orders);
    if (Array.isArray(data.coupons)) writeJSON(KEYS.coupons, data.coupons);
    if (Array.isArray(data.subscribers)) writeJSON(KEYS.subscribers, data.subscribers);
    if (Array.isArray(data.activity)) writeJSON(KEYS.activity, data.activity);
    if (data.settings) writeJSON(KEYS.settings, data.settings);
    if (Array.isArray(data.customersExtra)) writeJSON(KEYS.customersExtra, data.customersExtra);
    syncWindowGlobals();
    logActivity("system", "Imported JSON store backup", "Restored snapshot from " + (data.exportedAt || "file"));
  }

  function toCSV(headers, rows) {
    function esc(v) {
      const str = String(v == null ? "" : v);
      return /[",\n]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
    }
    return [headers.map(esc).join(",")].concat(rows.map(function (r) {
      return r.map(esc).join(",");
    })).join("\n");
  }

  function exportProductsCSV() {
    const prods = getProducts();
    return toCSV(
      ["ID", "SKU", "Name", "Category", "Price (BDT)", "Old Price", "Stock", "Status", "Featured", "Badge", "Rating"],
      prods.map(function (p) {
        return [p.id, p.sku || "", p.name, p.categoryName, p.price, p.oldPrice || 0, p.stock || 0, p.status || "active", p.featured ? "Yes" : "No", p.badge || "", p.rating || ""];
      })
    );
  }

  function exportOrdersCSV() {
    const orders = getOrders();
    return toCSV(
      ["Order ID", "Date", "Customer", "Phone", "City", "Items", "Payment", "Payment Status", "Order Status", "Subtotal", "Discount", "Shipping", "Total (BDT)"],
      orders.map(function (o) {
        const qty = (o.items || []).reduce(function (s, i) { return s + (Number(i.qty) || 1); }, 0);
        return [o.id, String(o.date || "").slice(0, 10), o.customerName, o.phone, o.city, qty, o.payment, o.paymentStatus, o.status, o.subtotal, o.discount || 0, o.shipping, o.total];
      })
    );
  }

  function exportSubscribersCSV() {
    const subs = getSubscribers();
    return toCSV(
      ["Email", "Source", "Date", "Status"],
      subs.map(function (s) { return [s.email, s.source, s.date, s.status]; })
    );
  }

  function resetAllData() {
    Object.entries(initial.seed || {}).forEach(([key, value]) => writeJSON(key, value));
    syncWindowGlobals();
    logActivity("system", "Factory reset completed", "All catalogues, orders and settings restored to defaults");
  }

  syncWindowGlobals();

  window.VelloraAdminData = {
    hasPendingChanges: () => !blocked && (saving || Object.keys(dirty).length > 0),
    ORDER_STATUSES: ORDER_STATUSES,
    getProducts: getProducts,
    upsertProduct: upsertProduct,
    deleteProducts: deleteProducts,
    duplicateProduct: duplicateProduct,
    updateStock: updateStock,
    bulkUpdateProducts: bulkUpdateProducts,
    getCategories: getCategories,
    upsertCategory: upsertCategory,
    deleteCategory: deleteCategory,
    getOrders: getOrders,
    createOrder: createOrder,
    updateOrder: updateOrder,
    deleteOrder: deleteOrder,
    getCoupons: getCoupons,
    upsertCoupon: upsertCoupon,
    toggleCoupon: toggleCoupon,
    deleteCoupon: deleteCoupon,
    getCustomers: getCustomers,
    addCustomer: addCustomer,
    getSubscribers: getSubscribers,
    addSubscriber: addSubscriber,
    deleteSubscriber: deleteSubscriber,
    getSettings: getSettings,
    saveSettings: saveSettings,
    getActivity: getActivity,
    logActivity: logActivity,
    clearActivity: clearActivity,
    getAnalytics: getAnalytics,
    exportBackupJSON: exportBackupJSON,
    importBackupJSON: importBackupJSON,
    exportProductsCSV: exportProductsCSV,
    exportOrdersCSV: exportOrdersCSV,
    exportSubscribersCSV: exportSubscribersCSV,
    resetAllData: resetAllData
  };
})();
