/* ============================================================
   main.js
   ------------------------------------------------------------
   Shared helpers for every HTML page:
   1. navbar + footer HTML
   2. product / category card rendering
   3. search, filter and sort helpers
   4. Add to Cart button handling
   5. small toast messages
   Load products.js and cart.js BEFORE this file.
   ============================================================ */
(function () {
  "use strict";

  const state = { addBound: false, newsletterBound: false };

  function products() { return window.VELLORA_PRODUCTS || []; }
  function categories() { return window.VELLORA_CATEGORIES || []; }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function money(amount) {
    if (window.VelloraCart) return window.VelloraCart.formatPrice(amount);
    return "৳" + Number(amount || 0).toLocaleString("en-BD");
  }

  function currentPage() {
    const name = window.location.pathname.split("/").pop() || "index.html";
    return name.toLowerCase();
  }

  function navItem(file, label, page) {
    const active = page === file || (file === "cart.html" && page === "checkout.html");
    return '<li class="nav-item">' +
      '<a class="nav-link' + (active ? " active" : "") + '"' +
      (active ? ' aria-current="page"' : "") +
      ' href="' + file + '">' + label + "</a></li>";
  }

  function getStoreSettings() {
    try {
      const raw = localStorage.getItem("vellora_settings_v1");
      return raw ? JSON.parse(raw) : {};
    } catch (error) {
      return {};
    }
  }

  function headerHTML() {
    const page = currentPage();
    const settings = getStoreSettings();
    const announcement = settings.announcementEnabled && settings.announcementText
      ? '<div class="vellora-announcement"><div class="container d-flex justify-content-center align-items-center gap-2"><span>' +
        escapeHtml(settings.announcementText) + '</span></div></div>'
      : "";
    return `
      ${announcement}
      <nav class="navbar navbar-expand-lg navbar-dark vellora-nav sticky-top">
        <div class="container">
          <a class="navbar-brand" href="index.html">
            <img class="brand-mark" src="images/logo-mark.svg" alt="Vellora logo">
            <span class="brand-word">${escapeHtml(settings.storeName || "VELLORA")}</span>
          </a>

          <a class="mobile-cart-link d-lg-none ms-auto me-3" href="cart.html" aria-label="Cart">
            Cart <span class="cart-count" data-cart-count>0</span>
          </a>

          <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#velloraNav" aria-controls="velloraNav" aria-expanded="false" aria-label="Toggle navigation">
            <span class="navbar-toggler-icon"></span>
          </button>

          <div class="collapse navbar-collapse" id="velloraNav">
            <ul class="navbar-nav mx-auto mb-2 mb-lg-0">
              ${navItem("index.html", "Home", page)}
              ${navItem("categories.html", "Categories", page)}
              ${navItem("products.html", "All Products", page)}
              ${navItem("gym.html", "Gym Edit", page)}
              ${navItem("cart.html", "Cart", page)}
            </ul>

            <!-- Plain HTML GET form: goes to products.html?q=your+search -->
            <form class="navbar-search d-flex" action="products.html" method="get" role="search">
              <input class="form-control form-control-sm" type="search" name="q" placeholder="Search products..." aria-label="Search products">
              <button class="search-btn" type="submit" aria-label="Search">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path>
                </svg>
              </button>
            </form>

            <a class="nav-admin-link ms-lg-3 mt-2 mt-lg-0" href="admin.html" title="Open Vellora Admin Panel">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect>
                <rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect>
              </svg>
              <span>Admin</span>
            </a>

            <a class="nav-cart d-none d-lg-flex ms-3" href="cart.html" aria-label="Cart">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M5 8h14l-1 12H6L5 8z"></path><path d="M9 8V6a3 3 0 0 1 6 0v2"></path>
              </svg>
              <span class="cart-count" data-cart-count>0</span>
            </a>
          </div>
        </div>
      </nav>`;
  }

  function footerHTML() {
    const year = new Date().getFullYear();
    return `
      <footer class="site-footer pt-5">
        <div class="container">
          <div class="row g-4 pb-4">
            <div class="col-md-6 col-lg-4">
              <div class="footer-brand mb-3">VELLORA</div>
              <p>Premium accessories for men and women. Considered materials, quiet luxury and everyday pieces made to be noticed up close.</p>
              <div class="d-flex gap-3 small mt-3">
                <span>Instagram</span><span>Facebook</span><span>Pinterest</span>
              </div>
            </div>
            <div class="col-6 col-md-3 col-lg-2">
              <h5>Shop</h5>
              <ul class="footer-links">
                <li><a href="products.html">All Products</a></li>
                <li><a href="categories.html">Categories</a></li>
                <li><a href="gym.html">Gym Accessories</a></li>
                <li><a href="cart.html">Cart</a></li>
              </ul>
            </div>
            <div class="col-6 col-md-3 col-lg-2">
              <h5>Help &amp; Admin</h5>
              <ul class="footer-links">
                <li><a href="checkout.html">Checkout</a></li>
                <li><a href="product.html?id=wallets-01">Sample Product</a></li>
                <li><a href="index.html#values">Our Promise</a></li>
                <li><a href="admin.html" class="text-gold">Admin Studio →</a></li>
              </ul>
            </div>
            <div class="col-md-12 col-lg-4">
              <h5>Vellora Notes</h5>
              <p>Get styling notes and new-arrival updates. Subscriptions sync directly with the Vellora Admin Studio.</p>
              <form id="newsletterForm" class="newsletter-form">
                <input class="form-control form-control-sm" type="email" placeholder="Your email" aria-label="Your email" required>
                <button class="btn btn-gold btn-sm" type="submit">Join</button>
              </form>
            </div>
          </div>
          <div class="footer-bottom d-flex flex-wrap justify-content-between gap-2">
            <span>&copy; ${year} Vellora. Crafted for luxury commerce.</span>
            <span>HTML · CSS · Bootstrap 5 · Vanilla JavaScript</span>
          </div>
        </div>
      </footer>`;
  }

  function toast(message, title) {
    const box = document.createElement("div");
    box.className = "vellora-toast";
    box.setAttribute("role", "status");
    box.innerHTML = "<strong>" + escapeHtml(title || "Vellora") + "</strong>" + escapeHtml(message);
    document.body.appendChild(box);
    window.setTimeout(function () {
      box.style.transition = "opacity .2s ease";
      box.style.opacity = "0";
      window.setTimeout(function () { box.remove(); }, 250);
    }, 2700);
  }

  function saveSubscriber(email) {
    const clean = String(email || "").trim().toLowerCase();
    if (!clean) return;
    try {
      const key = "vellora_subscribers_v1";
      const raw = localStorage.getItem(key);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list) && !list.some(function (s) { return s.email === clean; })) {
        list.unshift({
          id: "sub-" + Date.now(),
          email: clean,
          source: "Storefront Footer",
          date: new Date().toISOString().slice(0, 10),
          status: "Subscribed"
        });
        localStorage.setItem(key, JSON.stringify(list));
      }
    } catch (error) {
      // ignore storage errors
    }
  }

  function bindNewsletter() {
    if (state.newsletterBound) return;
    document.addEventListener("submit", function (event) {
      if (!event.target || event.target.id !== "newsletterForm") return;
      event.preventDefault();
      const input = event.target.querySelector("input");
      if (input && input.value) {
        saveSubscriber(input.value);
        input.value = "";
      }
      toast("Thanks for joining Vellora Notes. Your subscription is now visible in Admin Studio.", "Vellora Notes");
    });
    state.newsletterBound = true;
  }

  function bindAddToCart() {
    if (state.addBound) return;
    document.addEventListener("click", function (event) {
      if (!event.target || typeof event.target.closest !== "function") return;
      const button = event.target.closest("[data-add-to-cart]");
      if (!button || !window.VelloraCart) return;

      const id = button.getAttribute("data-add-to-cart");
      let qty = parseInt(button.getAttribute("data-qty") || "1", 10) || 1;
      const sourceId = button.getAttribute("data-qty-source");
      const source = sourceId ? document.getElementById(sourceId) : null;
      if (source) qty = parseInt(source.value, 10) || 1;
      qty = Math.max(1, Math.min(99, qty));
      if (source) source.value = qty;

      const product = getProductById(id);
      if (!product) return;
      window.VelloraCart.addItem(id, qty);
      toast(qty + " × " + product.name + " added to your cart.", "Added to cart");

      // The product page's Order Now button uses this attribute.
      if (button.getAttribute("data-go-checkout") === "true") {
        window.setTimeout(function () { window.location.href = "checkout.html"; }, 450);
      }
    });
    state.addBound = true;
  }

  function mountLayout() {
    const header = document.getElementById("site-header");
    if (header && header.getAttribute("data-mounted") !== "true") {
      header.innerHTML = headerHTML();
      header.setAttribute("data-mounted", "true");
    }
    const footer = document.getElementById("site-footer");
    if (footer && footer.getAttribute("data-mounted") !== "true") {
      footer.innerHTML = footerHTML();
      footer.setAttribute("data-mounted", "true");
    }
    bindAddToCart();
    bindNewsletter();
    if (window.VelloraCart) window.VelloraCart.updateBadges();
  }

  function categoryStats(slug) {
    const list = products().filter(function (product) { return product.category === slug; });
    const prices = list.map(function (product) { return Number(product.price) || 0; });
    return {
      count: list.length,
      minPrice: prices.length ? Math.min.apply(null, prices) : 0,
      maxPrice: prices.length ? Math.max.apply(null, prices) : 0
    };
  }

  function decorateCategories() {
    return categories().map(function (category) {
      return Object.assign({}, category, categoryStats(category.slug));
    });
  }

  function categoryCard(category) {
    const stats = categoryStats(category.slug);
    const count = typeof category.count === "number" ? category.count : stats.count;
    const minPrice = typeof category.minPrice === "number" ? category.minPrice : stats.minPrice;
    const fallback = "https://placehold.co/900x700/111111/c8a45d?text=Vellora";
    const image = category.image || fallback;
    return `
      <div class="col-sm-6 col-lg-3">
        <a class="category-card" href="products.html?category=${encodeURIComponent(category.slug)}">
          <div class="category-card-image">
            <img src="${escapeHtml(image)}" alt="${escapeHtml(category.name)}" loading="lazy" onerror="this.onerror=null;this.src='${fallback}';">
            <span class="category-card-number">${escapeHtml(category.number || "")}</span>
          </div>
          <div class="category-card-body">
            <h3 class="category-card-title">${escapeHtml(category.name)}</h3>
            <p>${escapeHtml(category.blurb)}</p>
            <div class="category-card-meta">
              <span>${count} items · from ${money(minPrice)}</span>
              <span class="category-arrow">→</span>
            </div>
          </div>
        </a>
      </div>`;
  }

  function productCard(product) {
    const fallback = "https://placehold.co/900x1100/111111/c8a45d?text=Vellora";
    const image = product.images && product.images[0] ? product.images[0] : fallback;
    const badge = product.badge ? '<span class="product-badge">' + escapeHtml(product.badge) + "</span>" : "";
    const oldPrice = product.oldPrice ? '<span class="old-price">' + money(product.oldPrice) + "</span>" : "";
    const url = "product.html?id=" + encodeURIComponent(product.id);
    return `
      <div class="col-6 col-md-4 col-xl-3">
        <article class="product-card">
          <div class="product-card-image-wrap">
            <img src="${escapeHtml(image)}" alt="${escapeHtml(product.name)}" loading="lazy" onerror="this.onerror=null;this.src='${fallback}';">
            ${badge}
            <a class="product-quick" href="${url}">Quick view</a>
          </div>
          <div class="product-card-body">
            <div class="product-category">${escapeHtml(product.categoryName || product.category)}</div>
            <h3 class="product-title">${escapeHtml(product.name)}</h3>
            <div class="rating">★ ${escapeHtml(product.rating || "4.5")} <span>(${Number(product.reviews || 0)})</span></div>
            <div class="price-row"><span class="price">${money(product.price)}</span>${oldPrice}</div>
            <div class="product-actions">
              <a class="btn btn-ink btn-sm" href="${url}">View</a>
              <button type="button" class="btn btn-gold btn-sm" data-add-to-cart="${escapeHtml(product.id)}" aria-label="Add ${escapeHtml(product.name)} to cart">Add</button>
            </div>
          </div>
        </article>
      </div>`;
  }

  function emptyState(message) {
    return `
      <div class="col-12">
        <div class="empty-state">
          <div class="empty-icon">◇</div>
          <h3>Nothing found</h3>
          <p>${escapeHtml(message || "Try another search or reset your filters.")}</p>
          <a class="btn btn-ink" href="products.html">Browse all products</a>
        </div>
      </div>`;
  }

  function renderProductGrid(container, list, emptyMessage) {
    if (!container) return;
    container.innerHTML = list && list.length
      ? list.map(productCard).join("")
      : emptyState(emptyMessage);
  }

  function renderCategoryGrid(container, list, emptyMessage) {
    if (!container) return;
    container.innerHTML = list && list.length
      ? list.map(categoryCard).join("")
      : emptyState(emptyMessage);
  }

  function categoryOptions(select, allLabel) {
    if (!select) return;
    select.innerHTML = '<option value="all">' + escapeHtml(allLabel || "All categories") + "</option>" +
      categories().map(function (category) {
        return '<option value="' + escapeHtml(category.slug) + '">' + escapeHtml(category.name) + "</option>";
      }).join("");
  }

  function haystack(product) {
    const specText = Object.values(product.specs || {}).join(" ");
    return [product.name, product.category, product.categoryName, product.description, specText, product.gymGroup]
      .join(" ").toLowerCase();
  }

  function sortProducts(list, sortBy) {
    const result = list.slice();
    if (sortBy === "name-asc") {
      result.sort(function (a, b) { return a.name.localeCompare(b.name); });
    } else if (sortBy === "price-asc") {
      result.sort(function (a, b) { return a.price - b.price; });
    } else if (sortBy === "price-desc") {
      result.sort(function (a, b) { return b.price - a.price; });
    } else if (sortBy === "rating-desc") {
      result.sort(function (a, b) { return Number(b.rating) - Number(a.rating); });
    } else if (sortBy === "newest") {
      result.sort(function (a, b) { return b.id.localeCompare(a.id); });
    } else {
      result.sort(function (a, b) { return Number(!!b.featured) - Number(!!a.featured); });
    }
    return result;
  }

  function filterProducts(options) {
    const opts = options || {};
    let list = products().slice();

    if (opts.category && opts.category !== "all") {
      list = list.filter(function (product) { return product.category === opts.category; });
    }
    if (opts.gymGroup && opts.gymGroup !== "all") {
      list = list.filter(function (product) { return product.gymGroup === opts.gymGroup; });
    }

    const query = String(opts.query || "").trim().toLowerCase();
    if (query) {
      const words = query.split(/\s+/);
      list = list.filter(function (product) {
        const text = haystack(product);
        return words.every(function (word) { return text.indexOf(word) !== -1; });
      });
    }

    const range = opts.priceRange || "all";
    if (range === "under3000") {
      list = list.filter(function (product) { return product.price < 3000; });
    } else if (range === "3000to6000") {
      list = list.filter(function (product) { return product.price >= 3000 && product.price <= 6000; });
    } else if (range === "over6000") {
      list = list.filter(function (product) { return product.price > 6000; });
    }

    return sortProducts(list, opts.sort || "featured");
  }

  function getParam(name) {
    return new URLSearchParams(window.location.search).get(name) || "";
  }

  function getProductById(id) {
    return products().find(function (product) { return product.id === String(id); });
  }

  function getCategoryBySlug(slug) {
    return categories().find(function (category) { return category.slug === slug; });
  }

  // Public helper object used by each page's small inline script.
  window.VelloraUI = {
    mountLayout: mountLayout,
    toast: toast,
    escapeHtml: escapeHtml,
    money: money,
    products: products,
    categories: categories,
    categoryStats: categoryStats,
    decorateCategories: decorateCategories,
    categoryCard: categoryCard,
    productCard: productCard,
    renderProductGrid: renderProductGrid,
    renderCategoryGrid: renderCategoryGrid,
    categoryOptions: categoryOptions,
    filterProducts: filterProducts,
    sortProducts: sortProducts,
    getParam: getParam,
    getProductById: getProductById,
    getCategoryBySlug: getCategoryBySlug,
    currentPage: currentPage
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountLayout);
  } else {
    mountLayout();
  }

  document.addEventListener("vellora:cart-updated", function () {
    if (window.VelloraCart) window.VelloraCart.updateBadges();
  });
})();
