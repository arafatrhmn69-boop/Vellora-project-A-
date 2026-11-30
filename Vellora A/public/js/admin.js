/* ============================================================
   admin.js
   ------------------------------------------------------------
   Complete UI controller for Vellora Admin Studio.
   Powers all 11 views, interactive SVG charts, CRUD modals,
   order inspection drawer, printable invoices, global Ctrl+K
   search, bulk operations, theme toggle and data backup.
   ============================================================ */
(function () {
  "use strict";

  const DB = window.VelloraAdminData;
  const FALLBACK_IMG = "https://placehold.co/600x750/111111/c9a24b?text=Vellora";
  const DONUT_COLORS = ["#c9a24b", "#1f7a53", "#2563a6", "#8c5a2b", "#6b46c1", "#b44237", "#6f6c65"];

  const state = {
    view: "dashboard",
    chartRange: 14,
    // Orders filters
    orderStatus: "all",
    orderSearch: "",
    orderPayment: "all",
    // Products filters
    prodSearch: "",
    prodCategory: "all",
    prodStock: "all",
    prodSort: "newest",
    prodViewMode: "table",
    prodPage: 1,
    prodPageSize: 15,
    selectedProducts: {},
    // Inventory filter
    invTab: "alerts",
    invSearch: "",
    // Customers filter
    custSearch: "",
    custTier: "all",
    // Activity filter
    actFilter: "all",
    // Manual order builder lines
    manualItems: []
  };

  // Bootstrap instances cache
  const ui = {};

  // ---------- Utilities ----------
  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function money(n) {
    return "৳" + Math.round(Number(n) || 0).toLocaleString("en-BD");
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }

  function fmtDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) + ", " +
      d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }

  function statusClass(status) {
    return "status-" + String(status || "pending").toLowerCase();
  }

  function stockBadge(qty, threshold) {
    const t = threshold || DB.getSettings().lowStockThreshold || 10;
    if (qty <= 0) return '<span class="stock-pill stock-out">Out of stock</span>';
    if (qty <= t) return '<span class="stock-pill stock-low">Low · ' + qty + " left</span>";
    return '<span class="stock-pill stock-healthy">' + qty + " in stock</span>";
  }

  function tierBadge(tier) {
    return '<span class="tier-pill tier-' + String(tier || "silver").toLowerCase() + '">' + esc(tier) + "</span>";
  }

  function toast(message, title, variant) {
    const stack = document.getElementById("adminToastStack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = "admin-toast" + (variant ? " toast-" + variant : "");
    el.innerHTML = "<strong>" + esc(title || "Vellora Studio") + "</strong>" + esc(message);
    stack.appendChild(el);
    window.setTimeout(function () {
      el.style.transition = "opacity 0.22s ease";
      el.style.opacity = "0";
      window.setTimeout(function () { el.remove(); }, 250);
    }, 3000);
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---------- Shell & Badges ----------
  function syncChrome() {
    const analytics = DB.getAnalytics(state.chartRange);
    const settings = DB.getSettings();

    const setEl = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setEl("badgePendingOrders", analytics.pendingCount);
    setEl("badgeTotalProducts", analytics.productCount);
    setEl("badgeLowStock", analytics.lowStockCount + analytics.outOfStockCount);
    setEl("sidebarStoreName", settings.storeName || "VELLORA");
    setEl("topbarAdminName", settings.adminName || "Arafat Rahman");
    setEl("dropdownAdminName", settings.adminName || "Arafat Rahman");
    setEl("dropdownAdminRole", settings.adminRole || "Store Director");

    const initials = String(settings.adminName || "AR").split(/\s+/).map(function (w) { return w[0] || ""; }).join("").slice(0, 2).toUpperCase();
    setEl("topbarAvatar", initials || "AR");

    // Notifications dropdown
    const alerts = [];
    if (analytics.pendingCount > 0) {
      alerts.push({
        label: analytics.pendingCount + " active order(s) awaiting fulfillment",
        sub: "Review pending & processing orders",
        view: "orders",
        tone: "warning"
      });
    }
    if (analytics.outOfStockCount > 0) {
      alerts.push({
        label: analytics.outOfStockCount + " product(s) out of stock",
        sub: "Restock items to keep storefront active",
        view: "inventory",
        tone: "danger"
      });
    }
    if (analytics.lowStockCount > 0) {
      alerts.push({
        label: analytics.lowStockCount + " product(s) running low",
        sub: "Below " + settings.lowStockThreshold + " units threshold",
        view: "inventory",
        tone: "gold"
      });
    }

    setEl("notifCount", alerts.length);
    const dot = document.getElementById("notifDot");
    if (dot) dot.classList.toggle("d-none", alerts.length === 0);

    const notifList = document.getElementById("notifList");
    if (notifList) {
      notifList.innerHTML = alerts.length
        ? alerts.map(function (a) {
            return '<button type="button" class="search-result-item w-100 mb-1" data-nav-jump="' + a.view + '">' +
              '<div class="flex-grow-1"><div class="fw-bold small">' + esc(a.label) + '</div>' +
              '<div class="text-muted" style="font-size:.74rem;">' + esc(a.sub) + "</div></div></button>";
          }).join("")
        : '<div class="text-muted py-2 text-center">All operations healthy.</div>';
    }

    // Highlight active sidebar link
    document.querySelectorAll("#sidebarNav .sidebar-link").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-view") === state.view);
    });
  }

  function navigate(view) {
    const valid = ["dashboard", "analytics", "orders", "products", "inventory", "categories", "customers", "coupons", "subscribers", "activity", "settings"];
    state.view = valid.indexOf(view) !== -1 ? view : "dashboard";
    if (window.location.hash !== "#" + state.view) {
      history.replaceState(null, "", "#" + state.view);
    }
    document.body.classList.remove("sidebar-mobile-open");
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderCurrentView() {
    syncChrome();
    const root = document.getElementById("adminViewRoot");
    if (!root) return;

    const renderers = {
      dashboard: renderDashboard,
      analytics: renderAnalytics,
      orders: renderOrders,
      products: renderProducts,
      inventory: renderInventory,
      categories: renderCategories,
      customers: renderCustomers,
      coupons: renderCoupons,
      subscribers: renderSubscribers,
      activity: renderActivity,
      settings: renderSettings
    };

    (renderers[state.view] || renderDashboard)(root);
  }

  // ---------- Interactive SVG Charts ----------
  function renderRevenueChart(container, series) {
    if (!container) return;
    const width = 680;
    const height = 240;
    const pad = { top: 20, right: 16, bottom: 32, left: 58 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxRev = Math.max(10000, Math.max.apply(null, series.map(function (d) { return d.revenue; })) * 1.15);
    const stepX = series.length > 1 ? plotW / (series.length - 1) : plotW;
    const barW = Math.max(8, Math.min(24, (plotW / Math.max(1, series.length)) * 0.48));

    const pts = series.map(function (d, i) {
      const x = pad.left + (series.length > 1 ? i * stepX : plotW / 2);
      const y = pad.top + plotH - (d.revenue / maxRev) * plotH;
      return { x: x, y: y, d: d };
    });

    const linePath = pts.map(function (p, i) {
      return (i === 0 ? "M" : "L") + p.x.toFixed(1) + "," + p.y.toFixed(1);
    }).join(" ");

    const areaPath = linePath +
      " L" + pts[pts.length - 1].x.toFixed(1) + "," + (pad.top + plotH) +
      " L" + pts[0].x.toFixed(1) + "," + (pad.top + plotH) + " Z";

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map(function (frac) {
      const y = pad.top + plotH - frac * plotH;
      const val = Math.round((maxRev * frac) / 1000);
      return '<line x1="' + pad.left + '" y1="' + y.toFixed(1) + '" x2="' + (width - pad.right) + '" y2="' + y.toFixed(1) + '" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 3"/>' +
        '<text x="' + (pad.left - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="10" fill="currentColor" opacity="0.55">৳' + val + "k</text>";
    }).join("");

    const labelEvery = series.length > 16 ? 4 : (series.length > 9 ? 2 : 1);
    const xLabels = pts.map(function (p, i) {
      if (i % labelEvery !== 0 && i !== pts.length - 1) return "";
      return '<text x="' + p.x.toFixed(1) + '" y="' + (height - 8) + '" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.58">' + esc(p.d.label) + "</text>";
    }).join("");

    const bars = pts.map(function (p) {
      const h = Math.max(2, (pad.top + plotH) - p.y);
      return '<rect x="' + (p.x - barW / 2).toFixed(1) + '" y="' + p.y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" fill="#c9a24b" opacity="0.18"/>';
    }).join("");

    const dots = pts.map(function (p, i) {
      return '<g class="chart-hit" data-idx="' + i + '" style="cursor:pointer;">' +
        '<rect x="' + (p.x - Math.max(12, stepX / 2)).toFixed(1) + '" y="' + pad.top + '" width="' + Math.max(24, stepX).toFixed(1) + '" height="' + plotH + '" fill="transparent"/>' +
        '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (p.d.revenue > 0 ? 4.2 : 2.5) + '" fill="#c9a24b" stroke="#101010" stroke-width="1.6"/>' +
        "</g>";
    }).join("");

    container.innerHTML =
      '<div class="chart-tooltip" id="revChartTooltip"></div>' +
      '<svg viewBox="0 0 ' + width + " " + height + '" role="img" aria-label="Revenue trend chart">' +
      '<defs><linearGradient id="goldAreaGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#c9a24b" stop-opacity="0.34"/>' +
      '<stop offset="100%" stop-color="#c9a24b" stop-opacity="0.01"/>' +
      "</linearGradient></defs>" +
      gridLines + bars +
      '<path d="' + areaPath + '" fill="url(#goldAreaGrad)"/>' +
      '<path d="' + linePath + '" fill="none" stroke="#c9a24b" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>' +
      dots + xLabels +
      "</svg>";

    const tooltip = container.querySelector("#revChartTooltip");
    container.querySelectorAll(".chart-hit").forEach(function (g) {
      g.addEventListener("mouseenter", function () {
        const idx = parseInt(g.getAttribute("data-idx"), 10);
        const pt = pts[idx];
        if (!pt || !tooltip) return;
        tooltip.innerHTML = "<strong>" + money(pt.d.revenue) + "</strong>" +
          esc(pt.d.label) + " · " + pt.d.orders + " order" + (pt.d.orders === 1 ? "" : "s");
        tooltip.style.left = ((pt.x / width) * 100) + "%";
        tooltip.style.top = ((pt.y / height) * 100) + "%";
        tooltip.classList.add("visible");
      });
      g.addEventListener("mouseleave", function () {
        if (tooltip) tooltip.classList.remove("visible");
      });
    });
  }

  function renderCategoryDonut(container, catSales) {
    if (!container) return;
    const top = catSales.slice(0, 5);
    const otherRev = catSales.slice(5).reduce(function (s, c) { return s + c.revenue; }, 0);
    if (otherRev > 0) top.push({ name: "Other Categories", revenue: otherRev, units: 0 });
    const total = top.reduce(function (s, c) { return s + c.revenue; }, 0) || 1;

    const r = 68;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const slices = top.map(function (c, idx) {
      const frac = c.revenue / total;
      const dash = frac * circ;
      const color = DONUT_COLORS[idx % DONUT_COLORS.length];
      const seg = '<circle cx="90" cy="90" r="' + r + '" fill="none" stroke="' + color +
        '" stroke-width="22" stroke-dasharray="' + dash.toFixed(2) + " " + circ.toFixed(2) +
        '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 90 90)"/>';
      offset += dash;
      return seg;
    }).join("");

    const legend = top.map(function (c, idx) {
      const pct = Math.round((c.revenue / total) * 100);
      const color = DONUT_COLORS[idx % DONUT_COLORS.length];
      return '<div class="donut-legend-row">' +
        '<div class="d-flex align-items-center gap-2"><span class="legend-dot" style="background:' + color + '"></span><span>' + esc(c.name) + "</span></div>" +
        '<div class="text-end"><strong>' + money(c.revenue) + '</strong> <span class="text-muted small">(' + pct + "%)</span></div>" +
        "</div>";
    }).join("");

    container.innerHTML =
      '<div class="d-flex justify-content-center my-2">' +
      '<svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="Category sales donut">' +
      '<circle cx="90" cy="90" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity="0.08" stroke-width="22"/>' +
      slices +
      '<text x="90" y="85" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.6">TOTAL SALES</text>' +
      '<text x="90" y="106" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="15" fill="currentColor">' + money(total) + "</text>" +
      "</svg></div>" +
      '<div class="donut-legend">' + (legend || '<div class="text-muted text-center small">No sales yet.</div>') + "</div>";
  }

  // ==================== VIEW 1: DASHBOARD ====================
  function renderDashboard(root) {
    const a = DB.getAnalytics(state.chartRange);
    const recentOrders = DB.getOrders().slice(0, 6);
    const totalPipeline = Math.max(1, a.totalOrders);
    const pipelineItems = [
      { key: "Pending", color: "#d99224" },
      { key: "Confirmed", color: "#2563a6" },
      { key: "Processing", color: "#6b46c1" },
      { key: "Shipped", color: "#c9a24b" },
      { key: "Delivered", color: "#1f7a53" },
      { key: "Cancelled", color: "#b44237" }
    ];

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Executive Overview</span>
          <h1 class="view-title">Welcome back, ${esc(DB.getSettings().adminName || "Director")}</h1>
          <p class="view-subtitle">Real-time pulse of Vellora's revenue, fulfillment pipeline, and catalogue health.</p>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <button class="btn-v-soft" type="button" data-export="orders-csv">Export Orders CSV</button>
          <button class="btn-v-gold" type="button" data-quick-action="new-product">+ Add Product</button>
        </div>
      </div>

      <!-- KPI Cards -->
      <div class="row g-3 mb-4">
        <div class="col-sm-6 col-xl-3">
          <div class="kpi-card kpi-featured">
            <div class="kpi-top">
              <span class="kpi-label">Gross Revenue</span>
              <span class="kpi-icon">৳</span>
            </div>
            <div class="kpi-value">${money(a.totalRevenue)}</div>
            <div class="kpi-meta">
              <span class="trend-pill up">↑ 14.8%</span>
              <span>${a.validOrdersCount} active orders</span>
            </div>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Order Pipeline</span>
              <span class="kpi-icon">◇</span>
            </div>
            <div class="kpi-value">${a.totalOrders}</div>
            <div class="kpi-meta">
              <span class="trend-pill warn">${a.pendingCount} pending</span>
              <span>${a.fulfillmentRate}% delivered</span>
            </div>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Avg. Order Value</span>
              <span class="kpi-icon">★</span>
            </div>
            <div class="kpi-value">${money(a.aov)}</div>
            <div class="kpi-meta">
              <span class="trend-pill gold">${a.customerCount} customers</span>
              <span>${a.repeatCustomerRate}% repeat</span>
            </div>
          </div>
        </div>
        <div class="col-sm-6 col-xl-3">
          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Catalogue &amp; Stock</span>
              <span class="kpi-icon">▤</span>
            </div>
            <div class="kpi-value">${a.productCount} <span class="fs-6 fw-normal text-muted">SKUs</span></div>
            <div class="kpi-meta">
              <span class="trend-pill ${a.outOfStockCount + a.lowStockCount > 0 ? "down" : "up"}">${a.outOfStockCount} out · ${a.lowStockCount} low</span>
              <span>${money(a.inventoryValue)} value</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Charts Row -->
      <div class="row g-3 mb-4">
        <div class="col-lg-8">
          <div class="a-card h-100">
            <div class="a-card-header">
              <div>
                <h3 class="a-card-title">Revenue &amp; Order Momentum</h3>
                <p class="a-card-sub">Hover any day to inspect daily gross sales and order count.</p>
              </div>
              <div class="pill-tabs" id="chartRangeTabs">
                ${[7, 14, 30].map(function (d) {
                  return '<button type="button" class="pill-tab' + (state.chartRange === d ? " active" : "") + '" data-range="' + d + '">' + d + "D</button>";
                }).join("")}
              </div>
            </div>
            <div class="chart-stage" id="dashboardRevChart"></div>
          </div>
        </div>

        <div class="col-lg-4">
          <div class="a-card h-100">
            <div class="a-card-header mb-1">
              <div>
                <h3 class="a-card-title">Sales by Category</h3>
                <p class="a-card-sub">Top revenue departments</p>
              </div>
            </div>
            <div id="dashboardCatDonut"></div>
          </div>
        </div>
      </div>

      <!-- Fulfillment Pipeline Bar -->
      <div class="a-card mb-4">
        <div class="a-card-header mb-2">
          <div>
            <h3 class="a-card-title">Fulfillment Pipeline Health</h3>
            <p class="a-card-sub">Live distribution across all ${a.totalOrders} store orders</p>
          </div>
          <button class="btn-v-soft btn-sm" type="button" data-nav-jump="orders">Manage all orders →</button>
        </div>
        <div class="pipeline-bar mb-3">
          ${pipelineItems.map(function (it) {
            const pct = ((a.statusCounts[it.key] || 0) / totalPipeline) * 100;
            return pct > 0 ? '<div class="pipeline-seg" style="width:' + pct.toFixed(2) + "%;background:" + it.color + ';" title="' + it.key + ": " + (a.statusCounts[it.key] || 0) + '"></div>' : "";
          }).join("")}
        </div>
        <div class="d-flex flex-wrap gap-3">
          ${pipelineItems.map(function (it) {
            return '<div class="d-flex align-items-center gap-2 small"><span class="legend-dot" style="background:' + it.color + '"></span><span class="text-muted">' + it.key + ':</span><strong>' + (a.statusCounts[it.key] || 0) + "</strong></div>";
          }).join("")}
        </div>
      </div>

      <!-- Recent Orders & Top Products -->
      <div class="row g-3">
        <div class="col-xl-7">
          <div class="a-card h-100">
            <div class="a-card-header">
              <div>
                <h3 class="a-card-title">Recent Orders</h3>
                <p class="a-card-sub">Click any order to inspect or update fulfillment status</p>
              </div>
              <button class="btn-v-soft btn-sm" type="button" data-nav-jump="orders">View all</button>
            </div>
            <div class="a-table-wrap">
              <table class="a-table">
                <thead>
                  <tr><th>Order</th><th>Customer</th><th>Payment</th><th>Status</th><th class="text-end">Total</th></tr>
                </thead>
                <tbody>
                  ${recentOrders.map(function (o) {
                    return '<tr style="cursor:pointer;" data-open-order="' + esc(o.id) + '">' +
                      '<td><strong class="serif">' + esc(o.id) + '</strong><div class="prod-meta">' + fmtDate(o.date) + "</div></td>" +
                      '<td><div class="fw-semibold">' + esc(o.customerName) + '</div><div class="prod-meta">' + esc(o.city) + "</div></td>" +
                      '<td><span class="small">' + esc(o.payment) + "</span></td>" +
                      '<td><span class="status-pill ' + statusClass(o.status) + '">' + esc(o.status) + "</span></td>" +
                      '<td class="text-end fw-bold serif">' + money(o.total) + "</td>" +
                      "</tr>";
                  }).join("")}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="col-xl-5">
          <div class="a-card h-100">
            <div class="a-card-header">
              <div>
                <h3 class="a-card-title">Top Selling Pieces</h3>
                <p class="a-card-sub">Highest revenue contributors</p>
              </div>
              <button class="btn-v-soft btn-sm" type="button" data-nav-jump="products">Catalogue</button>
            </div>
            <div class="d-grid gap-3">
              ${a.topProducts.map(function (p, i) {
                return '<div class="d-flex align-items-center gap-3">' +
                  '<span class="serif fw-bold text-muted" style="width:20px;">0' + (i + 1) + "</span>" +
                  '<img class="prod-thumb" src="' + esc(p.image || FALLBACK_IMG) + '" alt="' + esc(p.name) + '" onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\';">' +
                  '<div class="flex-grow-1 min-w-0">' +
                    '<div class="prod-name text-truncate">' + esc(p.name) + "</div>" +
                    '<div class="prod-meta">' + esc(p.categoryName) + " · " + p.units + " sold</div>" +
                  "</div>" +
                  '<div class="text-end">' +
                    '<div class="fw-bold serif">' + money(p.revenue) + "</div>" +
                    stockBadge(p.stock) +
                  "</div>" +
                "</div>";
              }).join("")}
            </div>
          </div>
        </div>
      </div>
    `;

    renderRevenueChart(document.getElementById("dashboardRevChart"), a.dailySeries);
    renderCategoryDonut(document.getElementById("dashboardCatDonut"), a.categorySales);

    document.querySelectorAll("#chartRangeTabs [data-range]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.chartRange = parseInt(btn.getAttribute("data-range"), 10) || 14;
        renderCurrentView();
      });
    });
  }

  // ==================== VIEW 2: ANALYTICS ====================
  function renderAnalytics(root) {
    const a = DB.getAnalytics(30);
    const maxPay = Math.max(1, a.paymentBreakdown[0] ? a.paymentBreakdown[0].revenue : 1);
    const maxCity = Math.max(1, a.cityBreakdown[0] ? a.cityBreakdown[0].revenue : 1);

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Commerce Intelligence</span>
          <h1 class="view-title">Performance Analytics</h1>
          <p class="view-subtitle">30-day revenue trajectory, payment preferences, regional demand, and department yield.</p>
        </div>
        <div class="d-flex gap-2">
          <button class="btn-v-soft" type="button" data-export="orders-csv">Download Orders CSV</button>
          <button class="btn-v-soft" type="button" data-export="products-csv">Download Products CSV</button>
        </div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-md-3"><div class="kpi-card"><div class="kpi-label">30-Day Revenue</div><div class="kpi-value">${money(a.totalRevenue)}</div><div class="kpi-meta">${a.validOrdersCount} net orders</div></div></div>
        <div class="col-md-3"><div class="kpi-card"><div class="kpi-label">Fulfillment Rate</div><div class="kpi-value">${a.fulfillmentRate}%</div><div class="kpi-meta">${a.deliveredCount} delivered orders</div></div></div>
        <div class="col-md-3"><div class="kpi-card"><div class="kpi-label">Repeat Buyers</div><div class="kpi-value">${a.repeatCustomerRate}%</div><div class="kpi-meta">${a.customerCount} unique customers</div></div></div>
        <div class="col-md-3"><div class="kpi-card"><div class="kpi-label">Retail Inventory Value</div><div class="kpi-value">${money(a.inventoryValue)}</div><div class="kpi-meta">Across ${a.categoryCount} departments</div></div></div>
      </div>

      <div class="a-card mb-4">
        <div class="a-card-header">
          <div>
            <h3 class="a-card-title">30-Day Revenue Curve</h3>
            <p class="a-card-sub">Daily gross volume across all channels</p>
          </div>
        </div>
        <div class="chart-stage" id="analyticsRevChart"></div>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-lg-6">
          <div class="a-card h-100">
            <div class="a-card-header"><h3 class="a-card-title">Payment Method Split</h3></div>
            <div class="d-grid gap-3">
              ${a.paymentBreakdown.map(function (pm) {
                const pct = Math.round((pm.revenue / maxPay) * 100);
                return '<div>' +
                  '<div class="d-flex justify-content-between small mb-1"><strong>' + esc(pm.name) + '</strong><span>' + money(pm.revenue) + ' <span class="text-muted">(' + pm.count + " orders)</span></span></div>" +
                  '<div class="progress-thin"><div class="progress-thin-fill" style="width:' + pct + '%"></div></div>' +
                "</div>";
              }).join("")}
            </div>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="a-card h-100">
            <div class="a-card-header"><h3 class="a-card-title">Regional Demand (Bangladesh)</h3></div>
            <div class="d-grid gap-3">
              ${a.cityBreakdown.map(function (c) {
                const pct = Math.round((c.revenue / maxCity) * 100);
                return '<div>' +
                  '<div class="d-flex justify-content-between small mb-1"><strong>' + esc(c.city) + '</strong><span>' + money(c.revenue) + ' <span class="text-muted">(' + c.count + " orders)</span></span></div>" +
                  '<div class="progress-thin"><div class="progress-thin-fill" style="width:' + pct + '%"></div></div>' +
                "</div>";
              }).join("")}
            </div>
          </div>
        </div>
      </div>

      <div class="a-card">
        <div class="a-card-header"><h3 class="a-card-title">Department Performance Table</h3></div>
        <div class="a-table-wrap">
          <table class="a-table">
            <thead><tr><th>Department</th><th>Units Sold</th><th class="text-end">Revenue</th><th class="text-end">Share</th></tr></thead>
            <tbody>
              ${a.categorySales.map(function (c) {
                const share = a.totalRevenue ? ((c.revenue / a.totalRevenue) * 100).toFixed(1) : "0.0";
                return '<tr><td class="fw-bold">' + esc(c.name) + "</td><td>" + c.units + '</td><td class="text-end serif fw-bold">' + money(c.revenue) + '</td><td class="text-end">' + share + "%</td></tr>";
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    renderRevenueChart(document.getElementById("analyticsRevChart"), a.dailySeries);
  }

  // ==================== VIEW 3: ORDERS ====================
  function renderOrders(root) {
    const allOrders = DB.getOrders();
    const q = state.orderSearch.trim().toLowerCase();
    const filtered = allOrders.filter(function (o) {
      if (state.orderStatus !== "all" && o.status !== state.orderStatus) return false;
      if (state.orderPayment !== "all" && o.payment !== state.orderPayment) return false;
      if (q) {
        const blob = [o.id, o.customerName, o.phone, o.city, o.payment, o.status, o.couponCode].join(" ").toLowerCase();
        if (blob.indexOf(q) === -1) return false;
      }
      return true;
    });

    const counts = { all: allOrders.length };
    DB.ORDER_STATUSES.forEach(function (st) {
      counts[st] = allOrders.filter(function (o) { return o.status === st; }).length;
    });

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Fulfillment Desk</span>
          <h1 class="view-title">Orders (${allOrders.length})</h1>
          <p class="view-subtitle">Includes live orders placed on checkout.html and manual showroom/WhatsApp orders.</p>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <button class="btn-v-soft" type="button" data-export="orders-csv">Export CSV</button>
          <button class="btn-v-gold" type="button" data-quick-action="new-order">+ Manual Order</button>
        </div>
      </div>

      <div class="a-card mb-3">
        <div class="pill-tabs mb-3" id="orderStatusTabs">
          <button type="button" class="pill-tab${state.orderStatus === "all" ? " active" : ""}" data-ostatus="all">All (${counts.all})</button>
          ${DB.ORDER_STATUSES.map(function (st) {
            return '<button type="button" class="pill-tab' + (state.orderStatus === st ? " active" : "") + '" data-ostatus="' + st + '">' + st + " (" + (counts[st] || 0) + ")</button>";
          }).join("")}
        </div>
        <div class="row g-2">
          <div class="col-md-7">
            <input id="orderSearchInput" class="form-control" type="search" placeholder="Search order ID, customer, phone, city..." value="${esc(state.orderSearch)}">
          </div>
          <div class="col-md-5">
            <select id="orderPaymentFilter" class="form-select">
              <option value="all"${state.orderPayment === "all" ? " selected" : ""}>All payment methods</option>
              ${["Cash on Delivery", "bKash", "Nagad", "Card on Delivery"].map(function (pm) {
                return '<option value="' + pm + '"' + (state.orderPayment === pm ? " selected" : "") + ">" + pm + "</option>";
              }).join("")}
            </select>
          </div>
        </div>
      </div>

      <div class="a-card">
        <div class="a-table-wrap">
          <table class="a-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Payment</th>
                <th>Status</th>
                <th class="text-end">Total</th>
                <th class="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map(function (o) {
                const qty = (o.items || []).reduce(function (s, i) { return s + (Number(i.qty) || 1); }, 0);
                return `
                  <tr>
                    <td><button type="button" class="btn btn-link p-0 fw-bold serif text-decoration-none" style="color:var(--a-text);" data-open-order="${esc(o.id)}">${esc(o.id)}</button></td>
                    <td class="small text-muted">${fmtDateTime(o.date)}</td>
                    <td>
                      <div class="fw-semibold">${esc(o.customerName)}</div>
                      <div class="prod-meta">${esc(o.phone)} · ${esc(o.city)}</div>
                    </td>
                    <td>${qty} item${qty === 1 ? "" : "s"}</td>
                    <td>
                      <div class="small fw-semibold">${esc(o.payment)}</div>
                      <div class="prod-meta">${esc(o.paymentStatus || "Unpaid")}</div>
                    </td>
                    <td>
                      <select class="form-select form-select-sm" style="width:132px;" data-inline-order-status="${esc(o.id)}">
                        ${DB.ORDER_STATUSES.map(function (st) {
                          return '<option value="' + st + '"' + (o.status === st ? " selected" : "") + ">" + st + "</option>";
                        }).join("")}
                      </select>
                    </td>
                    <td class="text-end fw-bold serif">${money(o.total)}</td>
                    <td class="text-end text-nowrap">
                      <button type="button" class="btn btn-sm btn-v-soft py-1 px-2" data-open-order="${esc(o.id)}">Inspect</button>
                      <button type="button" class="btn btn-sm btn-v-soft py-1 px-2" data-print-invoice="${esc(o.id)}">Invoice</button>
                    </td>
                  </tr>`;
              }).join("") : '<tr><td colspan="8" class="text-center text-muted py-5">No orders match these filters.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.querySelectorAll("#orderStatusTabs [data-ostatus]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.orderStatus = btn.getAttribute("data-ostatus");
        renderCurrentView();
      });
    });

    const searchEl = document.getElementById("orderSearchInput");
    if (searchEl) {
      searchEl.addEventListener("input", function () {
        state.orderSearch = searchEl.value;
        renderCurrentView();
      });
    }

    const payEl = document.getElementById("orderPaymentFilter");
    if (payEl) {
      payEl.addEventListener("change", function () {
        state.orderPayment = payEl.value;
        renderCurrentView();
      });
    }

    document.querySelectorAll("[data-inline-order-status]").forEach(function (sel) {
      sel.addEventListener("change", function () {
        const oid = sel.getAttribute("data-inline-order-status");
        DB.updateOrder(oid, { status: sel.value });
        toast("Order " + oid + " moved to " + sel.value + ".", "Order updated", "success");
        syncChrome();
      });
    });
  }

  // ==================== VIEW 4: PRODUCTS ====================
  function renderProducts(root) {
    const allProducts = DB.getProducts();
    const cats = DB.getCategories();
    const threshold = DB.getSettings().lowStockThreshold || 10;
    const q = state.prodSearch.trim().toLowerCase();

    let list = allProducts.filter(function (p) {
      if (state.prodCategory !== "all" && p.category !== state.prodCategory) return false;
      if (state.prodStock === "out" && (p.stock || 0) > 0) return false;
      if (state.prodStock === "low" && ((p.stock || 0) <= 0 || (p.stock || 0) > threshold)) return false;
      if (state.prodStock === "featured" && !p.featured) return false;
      if (q) {
        const hay = [p.name, p.id, p.sku, p.categoryName, p.badge, p.description].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    list = list.slice();
    if (state.prodSort === "price-asc") list.sort(function (a, b) { return a.price - b.price; });
    else if (state.prodSort === "price-desc") list.sort(function (a, b) { return b.price - a.price; });
    else if (state.prodSort === "stock-asc") list.sort(function (a, b) { return (a.stock || 0) - (b.stock || 0); });
    else if (state.prodSort === "name-asc") list.sort(function (a, b) { return a.name.localeCompare(b.name); });

    const totalPages = Math.max(1, Math.ceil(list.length / state.prodPageSize));
    if (state.prodPage > totalPages) state.prodPage = totalPages;
    const start = (state.prodPage - 1) * state.prodPageSize;
    const pageItems = list.slice(start, start + state.prodPageSize);

    const selectedIds = Object.keys(state.selectedProducts).filter(function (id) { return state.selectedProducts[id]; });

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Catalogue Manager</span>
          <h1 class="view-title">Products (${allProducts.length})</h1>
          <p class="view-subtitle">Add, edit, duplicate, bulk-price, or feature any product. Syncs directly with the live storefront.</p>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <button class="btn-v-soft" type="button" data-export="products-csv">Export CSV</button>
          <button class="btn-v-gold" type="button" data-quick-action="new-product">+ Add Product</button>
        </div>
      </div>

      ${selectedIds.length ? `
        <div class="bulk-bar">
          <div><strong>${selectedIds.length}</strong> product(s) selected</div>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-sm btn-v-gold py-1" data-bulk-action="feature">Mark Featured</button>
            <button type="button" class="btn btn-sm btn-light rounded-pill py-1 px-3 fw-semibold" data-bulk-action="discount10">−10% Sale</button>
            <button type="button" class="btn btn-sm btn-light rounded-pill py-1 px-3 fw-semibold" data-bulk-action="restock15">+15 Stock</button>
            <button type="button" class="btn btn-sm btn-danger rounded-pill py-1 px-3 fw-semibold" data-bulk-action="delete">Delete</button>
            <button type="button" class="btn btn-sm btn-outline-light rounded-pill py-1 px-3" data-bulk-action="clear">Clear</button>
          </div>
        </div>
      ` : ""}

      <div class="a-card mb-3">
        <div class="row g-2 align-items-center">
          <div class="col-md-4">
            <input id="prodSearchInput" class="form-control" type="search" placeholder="Search name, SKU, badge..." value="${esc(state.prodSearch)}">
          </div>
          <div class="col-md-3">
            <select id="prodCategoryFilter" class="form-select">
              <option value="all">All categories (${cats.length})</option>
              ${cats.map(function (c) {
                return '<option value="' + esc(c.slug) + '"' + (state.prodCategory === c.slug ? " selected" : "") + ">" + esc(c.name) + "</option>";
              }).join("")}
            </select>
          </div>
          <div class="col-md-2">
            <select id="prodStockFilter" class="form-select">
              <option value="all"${state.prodStock === "all" ? " selected" : ""}>All items</option>
              <option value="featured"${state.prodStock === "featured" ? " selected" : ""}>Featured only</option>
              <option value="low"${state.prodStock === "low" ? " selected" : ""}>Low stock</option>
              <option value="out"${state.prodStock === "out" ? " selected" : ""}>Out of stock</option>
            </select>
          </div>
          <div class="col-md-2">
            <select id="prodSortSelect" class="form-select">
              <option value="newest"${state.prodSort === "newest" ? " selected" : ""}>Default order</option>
              <option value="price-asc"${state.prodSort === "price-asc" ? " selected" : ""}>Price: Low–High</option>
              <option value="price-desc"${state.prodSort === "price-desc" ? " selected" : ""}>Price: High–Low</option>
              <option value="stock-asc"${state.prodSort === "stock-asc" ? " selected" : ""}>Lowest stock</option>
              <option value="name-asc"${state.prodSort === "name-asc" ? " selected" : ""}>Name A–Z</option>
            </select>
          </div>
          <div class="col-md-1 d-flex justify-content-end gap-1">
            <button type="button" class="topbar-icon-btn${state.prodViewMode === "table" ? " border-warning" : ""}" data-prod-view="table" title="Table view">☰</button>
            <button type="button" class="topbar-icon-btn${state.prodViewMode === "grid" ? " border-warning" : ""}" data-prod-view="grid" title="Grid view">⊞</button>
          </div>
        </div>
      </div>

      ${state.prodViewMode === "grid" ? `
        <div class="row g-3 mb-3">
          ${pageItems.map(function (p) {
            const img = (p.images && p.images[0]) || FALLBACK_IMG;
            return `
              <div class="col-sm-6 col-lg-4 col-xl-3">
                <div class="admin-prod-grid-card">
                  <div class="admin-prod-grid-img">
                    <img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMG}';">
                  </div>
                  <div class="p-3 d-flex flex-column flex-grow-1">
                    <div class="prod-meta text-uppercase">${esc(p.categoryName)}</div>
                    <div class="fw-bold serif mt-1 mb-2">${esc(p.name)}</div>
                    <div class="d-flex justify-content-between align-items-center mb-3">
                      <strong class="serif fs-5">${money(p.price)}</strong>
                      ${stockBadge(p.stock)}
                    </div>
                    <div class="mt-auto d-flex gap-2">
                      <button type="button" class="btn-v-soft btn-sm flex-grow-1 justify-content-center" data-edit-product="${esc(p.id)}">Edit</button>
                      <a class="btn-v-soft btn-sm" href="product.html?id=${encodeURIComponent(p.id)}" target="_blank" title="Preview on storefront">↗</a>
                    </div>
                  </div>
                </div>
              </div>`;
          }).join("")}
        </div>
      ` : `
        <div class="a-card mb-3">
          <div class="a-table-wrap">
            <table class="a-table">
              <thead>
                <tr>
                  <th style="width:36px;"><input type="checkbox" class="form-check-input" id="selectAllPageProds"></th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Featured</th>
                  <th class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${pageItems.length ? pageItems.map(function (p) {
                  const img = (p.images && p.images[0]) || FALLBACK_IMG;
                  return `
                    <tr>
                      <td><input type="checkbox" class="form-check-input" data-select-prod="${esc(p.id)}"${state.selectedProducts[p.id] ? " checked" : ""}></td>
                      <td>
                        <div class="prod-cell">
                          <img class="prod-thumb" src="${esc(img)}" alt="${esc(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMG}';">
                          <div>
                            <div class="prod-name">${esc(p.name)} ${p.badge ? '<span class="badge rounded-pill text-bg-dark ms-1" style="font-size:.66rem;">' + esc(p.badge) + "</span>" : ""}</div>
                            <div class="prod-meta">${esc(p.sku || p.id)} · ★ ${esc(p.rating)}</div>
                          </div>
                        </div>
                      </td>
                      <td><span class="small fw-semibold">${esc(p.categoryName)}</span></td>
                      <td>
                        <div class="fw-bold serif">${money(p.price)}</div>
                        ${p.oldPrice ? '<div class="prod-meta text-decoration-line-through">' + money(p.oldPrice) + "</div>" : ""}
                      </td>
                      <td>${stockBadge(p.stock)}</td>
                      <td>
                        <div class="form-check form-switch mb-0">
                          <input class="form-check-input" type="checkbox" data-toggle-featured="${esc(p.id)}"${p.featured ? " checked" : ""} aria-label="Featured">
                        </div>
                      </td>
                      <td class="text-end text-nowrap">
                        <a class="btn btn-sm btn-v-soft py-1 px-2" href="product.html?id=${encodeURIComponent(p.id)}" target="_blank" title="View on storefront">↗</a>
                        <button type="button" class="btn btn-sm btn-v-soft py-1 px-2" data-edit-product="${esc(p.id)}">Edit</button>
                        <button type="button" class="btn btn-sm btn-v-soft py-1 px-2" data-dup-product="${esc(p.id)}" title="Duplicate">⧉</button>
                        <button type="button" class="btn btn-sm btn-v-danger py-1 px-2" data-del-product="${esc(p.id)}" title="Delete">✕</button>
                      </td>
                    </tr>`;
                }).join("") : '<tr><td colspan="7" class="text-center text-muted py-5">No products match your filter.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      `}

      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div class="small text-muted">Showing ${list.length ? start + 1 : 0}–${Math.min(start + state.prodPageSize, list.length)} of ${list.length} products</div>
        <div class="d-flex gap-2">
          <button type="button" class="btn-v-soft btn-sm" id="prodPrevPage"${state.prodPage <= 1 ? " disabled" : ""}>← Prev</button>
          <span class="small align-self-center px-2 fw-bold">Page ${state.prodPage} / ${totalPages}</span>
          <button type="button" class="btn-v-soft btn-sm" id="prodNextPage"${state.prodPage >= totalPages ? " disabled" : ""}>Next →</button>
        </div>
      </div>
    `;

    const bind = function (id, evt, fn) {
      const el = document.getElementById(id);
      if (el) el.addEventListener(evt, fn);
    };

    bind("prodSearchInput", "input", function (e) { state.prodSearch = e.target.value; state.prodPage = 1; renderCurrentView(); });
    bind("prodCategoryFilter", "change", function (e) { state.prodCategory = e.target.value; state.prodPage = 1; renderCurrentView(); });
    bind("prodStockFilter", "change", function (e) { state.prodStock = e.target.value; state.prodPage = 1; renderCurrentView(); });
    bind("prodSortSelect", "change", function (e) { state.prodSort = e.target.value; renderCurrentView(); });
    bind("prodPrevPage", "click", function () { if (state.prodPage > 1) { state.prodPage--; renderCurrentView(); } });
    bind("prodNextPage", "click", function () { if (state.prodPage < totalPages) { state.prodPage++; renderCurrentView(); } });

    document.querySelectorAll("[data-prod-view]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.prodViewMode = btn.getAttribute("data-prod-view");
        renderCurrentView();
      });
    });

    const selectAll = document.getElementById("selectAllPageProds");
    if (selectAll) {
      selectAll.checked = pageItems.length > 0 && pageItems.every(function (p) { return !!state.selectedProducts[p.id]; });
      selectAll.addEventListener("change", function () {
        pageItems.forEach(function (p) { state.selectedProducts[p.id] = selectAll.checked; });
        renderCurrentView();
      });
    }

    document.querySelectorAll("[data-select-prod]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        state.selectedProducts[cb.getAttribute("data-select-prod")] = cb.checked;
        renderCurrentView();
      });
    });

    document.querySelectorAll("[data-toggle-featured]").forEach(function (sw) {
      sw.addEventListener("change", function () {
        const pid = sw.getAttribute("data-toggle-featured");
        DB.bulkUpdateProducts([pid], "feature", sw.checked);
        toast(sw.checked ? "Added to Home Featured section." : "Removed from Featured.", "Catalogue synced", "success");
      });
    });

    document.querySelectorAll("[data-bulk-action]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const act = btn.getAttribute("data-bulk-action");
        if (act === "clear") { state.selectedProducts = {}; renderCurrentView(); return; }
        if (act === "feature") {
          DB.bulkUpdateProducts(selectedIds, "feature", true);
          toast(selectedIds.length + " products marked as Featured.", "Bulk update", "success");
        } else if (act === "discount10") {
          DB.bulkUpdateProducts(selectedIds, "price-percent", -10);
          toast("Applied 10% markdown to " + selectedIds.length + " products.", "Sale applied", "success");
        } else if (act === "restock15") {
          DB.bulkUpdateProducts(selectedIds, "restock", 15);
          toast("Added +15 stock to " + selectedIds.length + " products.", "Inventory restocked", "success");
        } else if (act === "delete") {
          if (!window.confirm("Delete " + selectedIds.length + " selected product(s)?")) return;
          DB.deleteProducts(selectedIds);
          toast("Deleted " + selectedIds.length + " products.", "Removed", "danger");
        }
        state.selectedProducts = {};
        renderCurrentView();
      });
    });
  }

  // ==================== VIEW 5: INVENTORY ====================
  function renderInventory(root) {
    const prods = DB.getProducts();
    const threshold = DB.getSettings().lowStockThreshold || 10;
    const outList = prods.filter(function (p) { return (p.stock || 0) <= 0; });
    const lowList = prods.filter(function (p) { return (p.stock || 0) > 0 && (p.stock || 0) <= threshold; });
    const healthyList = prods.filter(function (p) { return (p.stock || 0) > threshold; });
    const totalUnits = prods.reduce(function (s, p) { return s + (Number(p.stock) || 0); }, 0);
    const totalValue = prods.reduce(function (s, p) { return s + (Number(p.stock) || 0) * (Number(p.price) || 0); }, 0);

    const q = state.invSearch.trim().toLowerCase();
    let list = state.invTab === "out" ? outList
      : (state.invTab === "low" ? lowList
        : (state.invTab === "alerts" ? outList.concat(lowList) : prods));
    if (q) {
      list = list.filter(function (p) {
        return (p.name + " " + p.sku + " " + p.categoryName).toLowerCase().indexOf(q) !== -1;
      });
    }
    list = list.slice().sort(function (a, b) { return (a.stock || 0) - (b.stock || 0); });

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Stock Control</span>
          <h1 class="view-title">Inventory Health</h1>
          <p class="view-subtitle">Fast inline stock adjustments, restock alerts, and warehouse valuation.</p>
        </div>
        <button type="button" class="btn-v-gold" id="restockAllAlertsBtn">Restock all alerts (+20)</button>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-md-3"><div class="kpi-card"><div class="kpi-label">Total Stock Units</div><div class="kpi-value">${totalUnits.toLocaleString("en-BD")}</div><div class="kpi-meta">Across ${prods.length} SKUs</div></div></div>
        <div class="col-md-3"><div class="kpi-card"><div class="kpi-label">Retail Stock Value</div><div class="kpi-value">${money(totalValue)}</div><div class="kpi-meta">At current selling price</div></div></div>
        <div class="col-md-3"><div class="kpi-card"><div class="kpi-label">Low Stock Alerts</div><div class="kpi-value text-warning">${lowList.length}</div><div class="kpi-meta">≤ ${threshold} units remaining</div></div></div>
        <div class="col-md-3"><div class="kpi-card"><div class="kpi-label">Out of Stock</div><div class="kpi-value text-danger">${outList.length}</div><div class="kpi-meta">Requires immediate restock</div></div></div>
      </div>

      <div class="a-card mb-3">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div class="pill-tabs" id="invTabs">
            <button type="button" class="pill-tab${state.invTab === "alerts" ? " active" : ""}" data-inv-tab="alerts">Needs Attention (${outList.length + lowList.length})</button>
            <button type="button" class="pill-tab${state.invTab === "out" ? " active" : ""}" data-inv-tab="out">Out of Stock (${outList.length})</button>
            <button type="button" class="pill-tab${state.invTab === "low" ? " active" : ""}" data-inv-tab="low">Low Stock (${lowList.length})</button>
            <button type="button" class="pill-tab${state.invTab === "all" ? " active" : ""}" data-inv-tab="all">All SKUs (${prods.length})</button>
          </div>
          <input id="invSearchInput" class="form-control" style="max-width:280px;" type="search" placeholder="Filter SKU or product..." value="${esc(state.invSearch)}">
        </div>
      </div>

      <div class="a-card">
        <div class="a-table-wrap">
          <table class="a-table">
            <thead>
              <tr><th>Product</th><th>SKU</th><th>Unit Price</th><th>Status</th><th>Stock Value</th><th class="text-end">Quick Adjust</th></tr>
            </thead>
            <tbody>
              ${list.slice(0, 50).map(function (p) {
                const img = (p.images && p.images[0]) || FALLBACK_IMG;
                return `
                  <tr>
                    <td>
                      <div class="prod-cell">
                        <img class="prod-thumb" src="${esc(img)}" alt="${esc(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMG}';">
                        <div>
                          <div class="prod-name">${esc(p.name)}</div>
                          <div class="prod-meta">${esc(p.categoryName)}</div>
                        </div>
                      </div>
                    </td>
                    <td class="small text-muted">${esc(p.sku || p.id)}</td>
                    <td class="serif fw-semibold">${money(p.price)}</td>
                    <td>${stockBadge(p.stock, threshold)}</td>
                    <td class="serif fw-bold">${money((p.stock || 0) * p.price)}</td>
                    <td class="text-end text-nowrap">
                      <button type="button" class="btn btn-sm btn-v-soft py-1 px-2" data-stock-delta="-1" data-id="${esc(p.id)}">−</button>
                      <input type="number" min="0" class="form-control form-control-sm d-inline-block text-center mx-1" style="width:68px;" value="${p.stock || 0}" data-stock-input="${esc(p.id)}">
                      <button type="button" class="btn btn-sm btn-v-soft py-1 px-2" data-stock-delta="1" data-id="${esc(p.id)}">+</button>
                      <button type="button" class="btn btn-sm btn-v-gold py-1 px-2 ms-1" data-stock-delta="20" data-id="${esc(p.id)}">+20</button>
                    </td>
                  </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.querySelectorAll("#invTabs [data-inv-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.invTab = btn.getAttribute("data-inv-tab");
        renderCurrentView();
      });
    });

    const invSearch = document.getElementById("invSearchInput");
    if (invSearch) {
      invSearch.addEventListener("input", function () {
        state.invSearch = invSearch.value;
        renderCurrentView();
      });
    }

    document.querySelectorAll("[data-stock-delta]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-id");
        const delta = parseInt(btn.getAttribute("data-stock-delta"), 10);
        const prod = DB.getProducts().find(function (x) { return x.id === id; });
        if (!prod) return;
        DB.updateStock(id, Math.max(0, (prod.stock || 0) + delta));
        toast("Stock updated for " + prod.name + ".", "Inventory updated", "success");
        renderCurrentView();
      });
    });

    document.querySelectorAll("[data-stock-input]").forEach(function (inp) {
      inp.addEventListener("change", function () {
        const id = inp.getAttribute("data-stock-input");
        DB.updateStock(id, inp.value);
        toast("Stock level saved.", "Inventory updated", "success");
        renderCurrentView();
      });
    });

    const restockAll = document.getElementById("restockAllAlertsBtn");
    if (restockAll) {
      restockAll.addEventListener("click", function () {
        const alertIds = outList.concat(lowList).map(function (p) { return p.id; });
        if (!alertIds.length) { toast("No low-stock items to restock.", "Inventory healthy"); return; }
        DB.bulkUpdateProducts(alertIds, "restock", 20);
        toast("Added +20 units to " + alertIds.length + " alerted SKU(s).", "Bulk restock complete", "success");
        renderCurrentView();
      });
    }
  }

  // ==================== VIEW 6: CATEGORIES ====================
  function renderCategories(root) {
    const cats = DB.getCategories();
    const prods = DB.getProducts();
    const a = DB.getAnalytics(30);
    const revByName = {};
    a.categorySales.forEach(function (cs) { revByName[cs.name] = cs.revenue; });

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Store Architecture</span>
          <h1 class="view-title">Categories (${cats.length})</h1>
          <p class="view-subtitle">Organize collections, covers and metadata across the Vellora storefront.</p>
        </div>
        <button class="btn-v-gold" type="button" data-quick-action="new-category">+ Add Category</button>
      </div>

      <div class="row g-3">
        ${cats.map(function (cat) {
          const count = prods.filter(function (p) { return p.category === cat.slug; }).length;
          const rev = revByName[cat.name] || 0;
          return `
            <div class="col-md-6 col-xl-4">
              <div class="admin-prod-grid-card">
                <div class="admin-prod-grid-img" style="aspect-ratio: 16/9;">
                  <img src="${esc(cat.image || FALLBACK_IMG)}" alt="${esc(cat.name)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_IMG}';">
                </div>
                <div class="p-3 d-flex flex-column flex-grow-1">
                  <div class="d-flex justify-content-between align-items-center mb-1">
                    <span class="view-eyebrow mb-0">${esc(cat.number || "")} · ${esc(cat.slug)}</span>
                    <span class="badge rounded-pill text-bg-dark">${count} items</span>
                  </div>
                  <h4 class="serif h5 mb-1">${esc(cat.name)}</h4>
                  <p class="small text-muted mb-3">${esc(cat.blurb)}</p>
                  <div class="d-flex justify-content-between small border-top pt-2 mb-3">
                    <span class="text-muted">30d Revenue</span>
                    <strong class="serif">${money(rev)}</strong>
                  </div>
                  <div class="mt-auto d-flex gap-2">
                    <button type="button" class="btn-v-soft btn-sm flex-grow-1 justify-content-center" data-edit-category="${esc(cat.slug)}">Edit</button>
                    <a class="btn-v-soft btn-sm" href="products.html?category=${encodeURIComponent(cat.slug)}" target="_blank">Preview ↗</a>
                    <button type="button" class="btn-v-danger btn-sm py-1 px-2" data-del-category="${esc(cat.slug)}" title="Delete">✕</button>
                  </div>
                </div>
              </div>
            </div>`;
        }).join("")}
      </div>
    `;
  }

  // ==================== VIEW 7: CUSTOMERS ====================
  function renderCustomers(root) {
    const all = DB.getCustomers();
    const q = state.custSearch.trim().toLowerCase();
    const list = all.filter(function (c) {
      if (state.custTier !== "all" && c.tier !== state.custTier) return false;
      if (q && [c.name, c.phone, c.email, c.city].join(" ").toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    const platCount = all.filter(function (c) { return c.tier === "Platinum"; }).length;
    const repeatCount = all.filter(function (c) { return c.orderCount > 1; }).length;

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Clientele &amp; VIP CRM</span>
          <h1 class="view-title">Customers (${all.length})</h1>
          <p class="view-subtitle">Automatically unified from storefront and manual orders, segmented by lifetime spend.</p>
        </div>
        <button type="button" class="btn-v-gold" id="openAddCustomerBtn">+ Add VIP Customer</button>
      </div>

      <div class="row g-3 mb-4">
        <div class="col-md-4"><div class="kpi-card"><div class="kpi-label">Total Customers</div><div class="kpi-value">${all.length}</div><div class="kpi-meta">Unique verified buyers</div></div></div>
        <div class="col-md-4"><div class="kpi-card"><div class="kpi-label">Platinum VIPs</div><div class="kpi-value">${platCount}</div><div class="kpi-meta">Lifetime spend ≥ ৳20,000</div></div></div>
        <div class="col-md-4"><div class="kpi-card"><div class="kpi-label">Repeat Customers</div><div class="kpi-value">${repeatCount}</div><div class="kpi-meta">${all.length ? Math.round((repeatCount / all.length) * 100) : 0}% retention</div></div></div>
      </div>

      <div class="a-card mb-3">
        <div class="row g-2">
          <div class="col-md-8"><input id="custSearchInput" class="form-control" type="search" placeholder="Search name, phone, email, city..." value="${esc(state.custSearch)}"></div>
          <div class="col-md-4">
            <select id="custTierFilter" class="form-select">
              <option value="all"${state.custTier === "all" ? " selected" : ""}>All VIP tiers</option>
              <option value="Platinum"${state.custTier === "Platinum" ? " selected" : ""}>Platinum</option>
              <option value="Gold"${state.custTier === "Gold" ? " selected" : ""}>Gold</option>
              <option value="Silver"${state.custTier === "Silver" ? " selected" : ""}>Silver</option>
            </select>
          </div>
        </div>
      </div>

      <div class="a-card">
        <div class="a-table-wrap">
          <table class="a-table">
            <thead><tr><th>Customer</th><th>City</th><th>VIP Tier</th><th>Orders</th><th>Last Order</th><th class="text-end">Lifetime Spend</th></tr></thead>
            <tbody>
              ${list.map(function (c) {
                return '<tr style="cursor:pointer;" data-open-customer="' + esc(c.key) + '">' +
                  '<td><div class="fw-bold">' + esc(c.name) + '</div><div class="prod-meta">' + esc(c.phone) + " · " + esc(c.email) + "</div></td>" +
                  "<td>" + esc(c.city) + "</td>" +
                  "<td>" + tierBadge(c.tier) + "</td>" +
                  "<td>" + c.orderCount + "</td>" +
                  '<td class="small text-muted">' + fmtDate(c.lastOrderDate) + "</td>" +
                  '<td class="text-end fw-bold serif">' + money(c.totalSpent) + "</td>" +
                "</tr>";
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const sEl = document.getElementById("custSearchInput");
    if (sEl) sEl.addEventListener("input", function () { state.custSearch = sEl.value; renderCurrentView(); });
    const tEl = document.getElementById("custTierFilter");
    if (tEl) tEl.addEventListener("change", function () { state.custTier = tEl.value; renderCurrentView(); });
    const addBtn = document.getElementById("openAddCustomerBtn");
    if (addBtn) addBtn.addEventListener("click", function () { ui.customerModal.show(); });
  }

  // ==================== VIEW 8: COUPONS ====================
  function renderCoupons(root) {
    const coupons = DB.getCoupons();

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Promotions Engine</span>
          <h1 class="view-title">Coupons &amp; Promo Codes</h1>
          <p class="view-subtitle">Active promo codes work directly in the live storefront cart (cart.html).</p>
        </div>
        <button class="btn-v-gold" type="button" data-quick-action="new-coupon">+ New Promo Code</button>
      </div>

      <div class="row g-3">
        ${coupons.map(function (c) {
          const pct = c.maxUses ? Math.min(100, Math.round(((c.used || 0) / c.maxUses) * 100)) : 0;
          const label = c.type === "percent" ? (c.value + "% OFF")
            : (c.type === "fixed" ? (money(c.value) + " OFF") : "FREE DELIVERY");
          return `
            <div class="col-md-6 col-xl-4">
              <div class="a-card h-100 d-flex flex-column">
                <div class="d-flex justify-content-between align-items-start mb-2">
                  <div>
                    <span class="view-eyebrow mb-0">${label}</span>
                    <h3 class="serif h4 mb-0" style="letter-spacing:.08em;">${esc(c.code)}</h3>
                  </div>
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" data-toggle-coupon="${esc(c.id)}"${c.active ? " checked" : ""} aria-label="Active">
                  </div>
                </div>
                <p class="small text-muted mb-3">${esc(c.description || "Storewide promotional offer")}</p>
                <div class="small mb-2 d-flex justify-content-between">
                  <span class="text-muted">Min order: <strong>${money(c.minOrder)}</strong></span>
                  <span class="text-muted">Expires: <strong>${esc(c.expires || "No limit")}</strong></span>
                </div>
                <div class="small d-flex justify-content-between mb-1">
                  <span class="text-muted">Redemptions</span>
                  <strong>${c.used || 0} / ${c.maxUses || "∞"}</strong>
                </div>
                <div class="progress-thin mb-3"><div class="progress-thin-fill" style="width:${pct}%"></div></div>
                <div class="mt-auto d-flex gap-2">
                  <button type="button" class="btn-v-soft btn-sm flex-grow-1 justify-content-center" data-edit-coupon="${esc(c.id)}">Edit</button>
                  <button type="button" class="btn-v-danger btn-sm py-1 px-3" data-del-coupon="${esc(c.id)}">Delete</button>
                </div>
              </div>
            </div>`;
        }).join("")}
      </div>
    `;

    document.querySelectorAll("[data-toggle-coupon]").forEach(function (sw) {
      sw.addEventListener("change", function () {
        const item = DB.toggleCoupon(sw.getAttribute("data-toggle-coupon"));
        if (item) toast(item.code + " is now " + (item.active ? "active" : "paused") + ".", "Promo updated", "success");
      });
    });
  }

  // ==================== VIEW 9: SUBSCRIBERS ====================
  function renderSubscribers(root) {
    const subs = DB.getSubscribers();

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Vellora Notes Audience</span>
          <h1 class="view-title">Newsletter Subscribers (${subs.length})</h1>
          <p class="view-subtitle">Automatically captures emails submitted from the storefront footer form.</p>
        </div>
        <button class="btn-v-soft" type="button" data-export="subs-csv">Export CSV</button>
      </div>

      <div class="a-card mb-3">
        <form id="addSubForm" class="row g-2 align-items-center">
          <div class="col-md-8"><input id="newSubEmail" class="form-control" type="email" required placeholder="Add subscriber email manually..."></div>
          <div class="col-md-4"><button class="btn-v-gold w-100 justify-content-center" type="submit">+ Add Subscriber</button></div>
        </form>
      </div>

      <div class="a-card">
        <div class="a-table-wrap">
          <table class="a-table">
            <thead><tr><th>Email Address</th><th>Source</th><th>Joined</th><th>Status</th><th class="text-end">Action</th></tr></thead>
            <tbody>
              ${subs.map(function (s) {
                return '<tr><td class="fw-semibold">' + esc(s.email) + "</td><td>" + esc(s.source) + '</td><td class="small text-muted">' + esc(s.date) +
                  '</td><td><span class="status-pill ' + (s.status === "Subscribed" ? "status-delivered" : "status-cancelled") + '">' + esc(s.status) +
                  '</span></td><td class="text-end"><button type="button" class="btn btn-sm btn-v-danger py-1 px-2" data-del-sub="' + esc(s.id) + '">Remove</button></td></tr>';
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const form = document.getElementById("addSubForm");
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        const inp = document.getElementById("newSubEmail");
        const added = DB.addSubscriber(inp.value, "Admin Studio");
        if (added) {
          toast("Added " + added.email + " to Vellora Notes.", "Subscriber added", "success");
          renderCurrentView();
        } else {
          toast("Email already exists in subscriber list.", "Duplicate", "danger");
        }
      });
    }
  }

  // ==================== VIEW 10: ACTIVITY LOG ====================
  function renderActivity(root) {
    const logs = DB.getActivity();
    const filtered = state.actFilter === "all"
      ? logs
      : logs.filter(function (l) { return l.type === state.actFilter; });

    const badgeStyle = {
      order: "background:var(--a-gold-soft);color:var(--a-gold-dark);",
      product: "background:var(--a-info-bg);color:var(--a-info);",
      inventory: "background:var(--a-warning-bg);color:var(--a-warning);",
      coupon: "background:var(--a-purple-bg);color:var(--a-purple);",
      category: "background:var(--a-success-bg);color:var(--a-success);",
      settings: "background:var(--a-surface-2);color:var(--a-text);"
    };

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Audit Trail</span>
          <h1 class="view-title">Activity Log</h1>
          <p class="view-subtitle">Chronological record of storefront orders and admin operations.</p>
        </div>
        <button class="btn-v-soft" type="button" id="clearActivityBtn">Clear Log</button>
      </div>

      <div class="a-card mb-3">
        <div class="pill-tabs" id="actFilterTabs">
          ${["all", "order", "product", "inventory", "coupon", "category", "settings"].map(function (t) {
            return '<button type="button" class="pill-tab' + (state.actFilter === t ? " active" : "") + '" data-act-type="' + t + '">' +
              (t === "all" ? "All Events" : t.charAt(0).toUpperCase() + t.slice(1)) + "</button>";
          }).join("")}
        </div>
      </div>

      <div class="a-card">
        ${filtered.length ? filtered.map(function (l) {
          return '<div class="activity-item">' +
            '<div class="activity-icon" style="' + (badgeStyle[l.type] || badgeStyle.settings) + '">' + esc((l.type || "S")[0].toUpperCase()) + "</div>" +
            '<div class="flex-grow-1">' +
              '<div class="fw-bold">' + esc(l.title) + "</div>" +
              (l.detail ? '<div class="small text-muted">' + esc(l.detail) + "</div>" : "") +
              '<div class="prod-meta mt-1">' + esc(l.actor || "Admin") + " · " + fmtDateTime(l.time) + "</div>" +
            "</div>" +
          "</div>";
        }).join("") : '<div class="text-center text-muted py-5">No activity recorded for this filter.</div>'}
      </div>
    `;

    document.querySelectorAll("#actFilterTabs [data-act-type]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.actFilter = btn.getAttribute("data-act-type");
        renderCurrentView();
      });
    });

    const clearBtn = document.getElementById("clearActivityBtn");
    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        if (!window.confirm("Clear the activity audit log?")) return;
        DB.clearActivity();
        toast("Audit log cleared.", "System");
        renderCurrentView();
      });
    }
  }

  // ==================== VIEW 11: SETTINGS & DATA ====================
  function renderSettings(root) {
    const s = DB.getSettings();

    root.innerHTML = `
      <div class="view-header">
        <div>
          <span class="view-eyebrow">Storefront Configuration</span>
          <h1 class="view-title">Settings &amp; Data Backup</h1>
          <p class="view-subtitle">Configure live shipping thresholds, announcement bar, store identity, and JSON/CSV backups.</p>
        </div>
      </div>

      <div class="row g-4">
        <div class="col-lg-7">
          <form class="a-card" id="settingsForm">
            <h3 class="a-card-title mb-3">Storefront &amp; Delivery Rules</h3>
            <div class="row g-3">
              <div class="col-md-6">
                <label class="form-label" for="setStoreName">Brand Name</label>
                <input id="setStoreName" class="form-control" type="text" value="${esc(s.storeName)}">
              </div>
              <div class="col-md-6">
                <label class="form-label" for="setAdminName">Director / Admin Name</label>
                <input id="setAdminName" class="form-control" type="text" value="${esc(s.adminName)}">
              </div>
              <div class="col-md-6">
                <label class="form-label" for="setEmail">Concierge Email</label>
                <input id="setEmail" class="form-control" type="email" value="${esc(s.supportEmail)}">
              </div>
              <div class="col-md-6">
                <label class="form-label" for="setPhone">Support Phone</label>
                <input id="setPhone" class="form-control" type="text" value="${esc(s.supportPhone)}">
              </div>
              <div class="col-12">
                <label class="form-label" for="setAddress">Showroom / Dispatch Address</label>
                <input id="setAddress" class="form-control" type="text" value="${esc(s.address)}">
              </div>
              <div class="col-md-4">
                <label class="form-label" for="setFreeShip">Free Delivery Over (৳)</label>
                <input id="setFreeShip" class="form-control" type="number" min="0" value="${s.freeShippingFrom}">
              </div>
              <div class="col-md-4">
                <label class="form-label" for="setShipFee">Standard Delivery Fee (৳)</label>
                <input id="setShipFee" class="form-control" type="number" min="0" value="${s.shippingFee}">
              </div>
              <div class="col-md-4">
                <label class="form-label" for="setLowStock">Low Stock Alert At</label>
                <input id="setLowStock" class="form-control" type="number" min="1" value="${s.lowStockThreshold}">
              </div>

              <div class="col-12 pt-2 border-top">
                <div class="form-check form-switch mb-2">
                  <input class="form-check-input" type="checkbox" id="setAnnEnabled"${s.announcementEnabled ? " checked" : ""}>
                  <label class="form-check-label fw-bold" for="setAnnEnabled">Show top announcement bar on live storefront</label>
                </div>
                <input id="setAnnText" class="form-control" type="text" value="${esc(s.announcementText)}" placeholder="Announcement message...">
              </div>
            </div>
            <div class="mt-4 d-flex justify-content-end">
              <button type="submit" class="btn-v-gold">Save Store Settings</button>
            </div>
          </form>
        </div>

        <div class="col-lg-5">
          <div class="a-card mb-3">
            <h3 class="a-card-title mb-2">Export &amp; Portability</h3>
            <p class="small text-muted mb-3">Download full store snapshots or spreadsheet-ready CSV exports anytime.</p>
            <div class="d-grid gap-2">
              <button type="button" class="btn-v-ink justify-content-center" data-export="backup-json">Download Full JSON Backup</button>
              <button type="button" class="btn-v-soft justify-content-center" data-export="products-csv">Export Products CSV</button>
              <button type="button" class="btn-v-soft justify-content-center" data-export="orders-csv">Export Orders CSV</button>
              <button type="button" class="btn-v-soft justify-content-center" data-export="subs-csv">Export Subscribers CSV</button>
            </div>
          </div>

          <div class="a-card mb-3">
            <h3 class="a-card-title mb-2">Restore from Backup</h3>
            <p class="small text-muted mb-3">Import a previously downloaded Vellora JSON snapshot.</p>
            <input type="file" id="importJsonInput" accept="application/json" class="form-control mb-2">
          </div>

          <div class="a-card border-danger border-opacity-25">
            <h3 class="a-card-title text-danger mb-2">Danger Zone</h3>
            <p class="small text-muted mb-3">Reset all products, categories, orders, coupons and settings back to factory demo data.</p>
            <button type="button" class="btn-v-danger" id="factoryResetBtn">Factory Reset Store Data</button>
          </div>
        </div>
      </div>
    `;

    const form = document.getElementById("settingsForm");
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        DB.saveSettings({
          storeName: document.getElementById("setStoreName").value.trim() || "VELLORA",
          adminName: document.getElementById("setAdminName").value.trim() || "Arafat Rahman",
          supportEmail: document.getElementById("setEmail").value.trim(),
          supportPhone: document.getElementById("setPhone").value.trim(),
          address: document.getElementById("setAddress").value.trim(),
          freeShippingFrom: Math.max(0, Number(document.getElementById("setFreeShip").value) || 0),
          shippingFee: Math.max(0, Number(document.getElementById("setShipFee").value) || 0),
          lowStockThreshold: Math.max(1, parseInt(document.getElementById("setLowStock").value, 10) || 10),
          announcementEnabled: document.getElementById("setAnnEnabled").checked,
          announcementText: document.getElementById("setAnnText").value.trim()
        });
        toast("Storefront settings saved and synced live.", "Settings updated", "success");
        syncChrome();
      });
    }

    const imp = document.getElementById("importJsonInput");
    if (imp) {
      imp.addEventListener("change", function () {
        const file = imp.files && imp.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            DB.importBackupJSON(String(reader.result || ""));
            toast("Backup restored successfully.", "Import complete", "success");
            renderCurrentView();
          } catch (err) {
            toast("Could not parse JSON backup file.", "Import failed", "danger");
          }
        };
        reader.readAsText(file);
      });
    }

    const resetBtn = document.getElementById("factoryResetBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        if (!window.confirm("Reset all Vellora Admin & Storefront overrides to factory defaults?")) return;
        DB.resetAllData();
        toast("Factory defaults restored.", "Reset complete");
        renderCurrentView();
      });
    }
  }

  // ==================== MODALS & DRAWERS LOGIC ====================

  // 1. Product Modal
  function openProductModal(productId) {
    const cats = DB.getCategories();
    const catSelect = document.getElementById("prodCategory");
    catSelect.innerHTML = cats.map(function (c) {
      return '<option value="' + esc(c.slug) + '">' + esc(c.name) + "</option>";
    }).join("");

    const prod = productId ? DB.getProducts().find(function (p) { return p.id === productId; }) : null;
    document.getElementById("productModalTitle").textContent = prod ? "Edit Product" : "Add New Product";
    document.getElementById("prodId").value = prod ? prod.id : "";
    document.getElementById("prodName").value = prod ? prod.name : "";
    document.getElementById("prodCategory").value = prod ? prod.category : (cats[0] ? cats[0].slug : "");
    document.getElementById("prodPrice").value = prod ? prod.price : "";
    document.getElementById("prodOldPrice").value = prod && prod.oldPrice ? prod.oldPrice : "";
    document.getElementById("prodStock").value = prod ? (prod.stock || 0) : 25;
    document.getElementById("prodSku").value = prod ? (prod.sku || "") : "";
    document.getElementById("prodBadge").value = prod ? (prod.badge || "") : "";
    document.getElementById("prodRating").value = prod ? (prod.rating || "4.8") : "4.8";
    document.getElementById("prodFeatured").checked = prod ? !!prod.featured : false;
    document.getElementById("prodGymGroup").value = prod ? (prod.gymGroup || "") : "";
    document.getElementById("prodDescription").value = prod ? (prod.description || "") : "";

    toggleGymGroupField();

    const imgs = (prod && prod.images && prod.images.length)
      ? prod.images.slice(0, 5)
      : [0, 1, 2, 3, 4].map(function (i) { return "https://picsum.photos/seed/vellora-new-" + (i + 1) + "/900/1100"; });
    while (imgs.length < 5) imgs.push(imgs[0] || FALLBACK_IMG);
    renderModalImages(imgs);

    const specs = (prod && prod.specs) ? prod.specs : {
      "Material": "Premium full-grain finish",
      "Colour": "Onyx Black",
      "Warranty": "12 months"
    };
    const specsWrap = document.getElementById("prodSpecsRows");
    specsWrap.innerHTML = "";
    Object.keys(specs).forEach(function (k) { addSpecRow(k, specs[k]); });

    ui.productModal.show();
  }

  function toggleGymGroupField() {
    const cat = document.getElementById("prodCategory").value;
    document.getElementById("prodGymGroupWrap").classList.toggle("d-none", cat !== "gym-accessories");
  }

  function renderModalImages(urls) {
    const previews = document.getElementById("prodImagePreviews");
    const inputs = document.getElementById("prodImageInputs");
    previews.innerHTML = urls.map(function (u, i) {
      return '<div class="modal-img-thumb"><img id="prodImgPrev' + i + '" src="' + esc(u) + '" alt="Photo ' + (i + 1) + '" onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\';"></div>';
    }).join("");

    inputs.innerHTML = urls.map(function (u, i) {
      return '<div class="col-12 col-md-6"><input class="form-control form-control-sm prod-img-url" data-img-idx="' + i + '" type="url" placeholder="Photo ' + (i + 1) + ' URL" value="' + esc(u) + '"></div>';
    }).join("");

    inputs.querySelectorAll(".prod-img-url").forEach(function (inp) {
      inp.addEventListener("input", function () {
        const idx = inp.getAttribute("data-img-idx");
        const img = document.getElementById("prodImgPrev" + idx);
        if (img && inp.value.trim()) img.src = inp.value.trim();
      });
    });
  }

  function addSpecRow(key, val) {
    const row = document.createElement("div");
    row.className = "d-flex gap-2 spec-row";
    row.innerHTML =
      '<input class="form-control form-control-sm spec-key" type="text" placeholder="Spec label (e.g. Material)" value="' + esc(key || "") + '">' +
      '<input class="form-control form-control-sm spec-val" type="text" placeholder="Value" value="' + esc(val || "") + '">' +
      '<button type="button" class="btn btn-sm btn-v-danger py-0 px-2 remove-spec">✕</button>';
    row.querySelector(".remove-spec").addEventListener("click", function () { row.remove(); });
    document.getElementById("prodSpecsRows").appendChild(row);
  }

  // 2. Category Modal
  function openCategoryModal(slug) {
    const cat = slug ? DB.getCategories().find(function (c) { return c.slug === slug; }) : null;
    document.getElementById("categoryModalTitle").textContent = cat ? "Edit Category" : "Add Category";
    document.getElementById("catOriginalSlug").value = cat ? cat.slug : "";
    document.getElementById("catName").value = cat ? cat.name : "";
    document.getElementById("catSlug").value = cat ? cat.slug : "";
    document.getElementById("catSlug").disabled = !!cat;
    document.getElementById("catBlurb").value = cat ? (cat.blurb || "") : "";
    document.getElementById("catImage").value = cat ? (cat.image || "") : "";
    document.getElementById("catMaterial").value = cat ? (cat.material || "") : "";
    document.getElementById("catAudience").value = cat ? (cat.audience || "Men & Women") : "Men & Women";
    ui.categoryModal.show();
  }

  // 3. Coupon Modal
  function openCouponModal(id) {
    const c = id ? DB.getCoupons().find(function (x) { return x.id === id; }) : null;
    document.getElementById("couponModalTitle").textContent = c ? "Edit Promo Code" : "New Promo Code";
    document.getElementById("cpnId").value = c ? c.id : "";
    document.getElementById("cpnCode").value = c ? c.code : "";
    document.getElementById("cpnType").value = c ? c.type : "percent";
    document.getElementById("cpnValue").value = c ? c.value : 10;
    document.getElementById("cpnMinOrder").value = c ? c.minOrder : 2000;
    document.getElementById("cpnMaxUses").value = c ? c.maxUses : 100;
    document.getElementById("cpnExpires").value = c ? c.expires : "2026-12-31";
    document.getElementById("cpnDesc").value = c ? (c.description || "") : "";
    document.getElementById("cpnActive").checked = c ? !!c.active : true;
    ui.couponModal.show();
  }

  // 4. Manual Order Modal
  function openCreateOrderModal() {
    const prods = DB.getProducts();
    const picker = document.getElementById("moProductPicker");
    picker.innerHTML = prods.map(function (p) {
      return '<option value="' + esc(p.id) + '">' + esc(p.name) + " — " + money(p.price) + "</option>";
    }).join("");
    document.getElementById("createOrderForm").reset();
    document.getElementById("moCity").value = "Dhaka";
    state.manualItems = prods[0] ? [{ id: prods[0].id, name: prods[0].name, category: prods[0].category, categoryName: prods[0].categoryName, price: prods[0].price, qty: 1, image: (prods[0].images && prods[0].images[0]) || FALLBACK_IMG }] : [];
    renderManualOrderItems();
    ui.createOrderModal.show();
  }

  function renderManualOrderItems() {
    const wrap = document.getElementById("moItemsList");
    const settings = DB.getSettings();
    const discount = Math.max(0, Number(document.getElementById("moDiscount").value) || 0);
    const subtotal = state.manualItems.reduce(function (s, i) { return s + i.price * i.qty; }, 0);
    const shipping = subtotal === 0 || subtotal >= settings.freeShippingFrom ? 0 : settings.shippingFee;
    const total = Math.max(0, subtotal - discount) + shipping;

    wrap.innerHTML = state.manualItems.length
      ? state.manualItems.map(function (item, idx) {
          return '<div class="d-flex align-items-center justify-content-between gap-2 py-2 border-bottom">' +
            '<div class="small"><strong>' + esc(item.name) + '</strong><div class="text-muted">' + money(item.price) + " each</div></div>" +
            '<div class="d-flex align-items-center gap-2">' +
              '<input type="number" min="1" max="50" value="' + item.qty + '" class="form-control form-control-sm text-center" style="width:64px;" data-mo-qty="' + idx + '">' +
              '<strong class="serif" style="min-width:76px;text-align:right;">' + money(item.price * item.qty) + "</strong>" +
              '<button type="button" class="btn btn-sm btn-v-danger py-0 px-2" data-mo-del="' + idx + '">✕</button>' +
            "</div></div>";
        }).join("")
      : '<div class="text-muted small py-2">Add at least one product to create an order.</div>';

    document.getElementById("moGrandTotal").textContent = money(total) + (shipping === 0 ? " (Free delivery)" : " (incl. " + money(shipping) + " delivery)");

    wrap.querySelectorAll("[data-mo-qty]").forEach(function (inp) {
      inp.addEventListener("change", function () {
        const idx = parseInt(inp.getAttribute("data-mo-qty"), 10);
        if (state.manualItems[idx]) state.manualItems[idx].qty = Math.max(1, parseInt(inp.value, 10) || 1);
        renderManualOrderItems();
      });
    });
    wrap.querySelectorAll("[data-mo-del]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.manualItems.splice(parseInt(btn.getAttribute("data-mo-del"), 10), 1);
        renderManualOrderItems();
      });
    });
  }

  // 5. Order Detail Drawer
  function openOrderDrawer(orderId) {
    const order = DB.getOrders().find(function (o) { return o.id === orderId; });
    if (!order) return;

    const steps = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered"];
    const stepIdx = steps.indexOf(order.status);

    document.getElementById("orderDrawerTitle").textContent = "Order " + order.id;
    document.getElementById("orderDrawerBody").innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <span class="status-pill ${statusClass(order.status)}">${esc(order.status)}</span>
        <span class="small text-muted">${fmtDateTime(order.date)}</span>
      </div>

      ${order.status !== "Cancelled" ? `
        <div class="order-timeline">
          ${steps.map(function (st, i) {
            const done = stepIdx >= i;
            return '<div class="timeline-step' + (done ? " done" : "") + '"><div class="timeline-dot">' + (done ? "✓" : (i + 1)) + "</div><small>" + st + "</small></div>";
          }).join("")}
        </div>
      ` : '<div class="alert alert-danger py-2 small rounded-3">This order was cancelled.</div>'}

      <div class="a-card p-3 mb-3">
        <div class="row g-2">
          <div class="col-6">
            <label class="form-label mb-1">Fulfillment Status</label>
            <select id="drawerOrderStatus" class="form-select form-select-sm">
              ${DB.ORDER_STATUSES.map(function (st) {
                return '<option value="' + st + '"' + (order.status === st ? " selected" : "") + ">" + st + "</option>";
              }).join("")}
            </select>
          </div>
          <div class="col-6">
            <label class="form-label mb-1">Payment Status</label>
            <select id="drawerPayStatus" class="form-select form-select-sm">
              <option value="Paid"${order.paymentStatus === "Paid" ? " selected" : ""}>Paid</option>
              <option value="Unpaid"${order.paymentStatus !== "Paid" ? " selected" : ""}>Unpaid</option>
              <option value="Refunded"${order.paymentStatus === "Refunded" ? " selected" : ""}>Refunded</option>
            </select>
          </div>
        </div>
      </div>

      <div class="a-card p-3 mb-3">
        <div class="view-eyebrow">Customer &amp; Delivery</div>
        <div class="fw-bold">${esc(order.customerName)}</div>
        <div class="small text-muted">${esc(order.phone)}${order.email ? " · " + esc(order.email) : ""}</div>
        <div class="small mt-2">${esc(order.address)}, ${esc(order.city)} ${esc(order.postal || "")}</div>
        <div class="small text-muted mt-2">Payment: <strong>${esc(order.payment)}</strong>${order.transactionNote ? " · Ref: <code>" + esc(order.transactionNote) + "</code>" : ""}</div>
      </div>

      <div class="a-card p-3 mb-3">
        <div class="view-eyebrow mb-2">Order Items</div>
        ${(order.items || []).map(function (it) {
          return '<div class="d-flex align-items-center gap-2 py-2 border-bottom">' +
            '<img class="prod-thumb" style="width:40px;height:46px;" src="' + esc(it.image || FALLBACK_IMG) + '" alt="" onerror="this.onerror=null;this.src=\'' + FALLBACK_IMG + '\';">' +
            '<div class="flex-grow-1 small"><div class="fw-bold">' + esc(it.name) + '</div><div class="text-muted">Qty ' + it.qty + " × " + money(it.price) + "</div></div>" +
            '<strong class="serif">' + money(it.price * it.qty) + "</strong>" +
          "</div>";
        }).join("")}
        <div class="pt-2 small">
          <div class="d-flex justify-content-between py-1"><span class="text-muted">Subtotal</span><span>${money(order.subtotal)}</span></div>
          ${order.discount > 0 ? '<div class="d-flex justify-content-between py-1 text-success"><span>Discount ' + (order.couponCode ? "(" + esc(order.couponCode) + ")" : "") + "</span><span>−" + money(order.discount) + "</span></div>" : ""}
          <div class="d-flex justify-content-between py-1"><span class="text-muted">Delivery</span><span>${order.shipping === 0 ? "Free" : money(order.shipping)}</span></div>
          <div class="d-flex justify-content-between pt-2 mt-1 border-top fw-bold fs-6"><span>Total</span><span class="serif">${money(order.total)}</span></div>
        </div>
      </div>

      <div class="mb-3">
        <label class="form-label" for="drawerAdminNote">Internal Operations Note</label>
        <textarea id="drawerAdminNote" class="form-control" rows="2" placeholder="Courier tracking #, gift instructions...">${esc(order.adminNote || "")}</textarea>
      </div>

      <div class="d-flex flex-wrap gap-2">
        <button type="button" class="btn-v-gold flex-grow-1 justify-content-center" id="saveDrawerOrderBtn">Save Changes</button>
        <button type="button" class="btn-v-soft" id="drawerPrintInvoiceBtn">Print Invoice</button>
        <button type="button" class="btn-v-danger" id="drawerDeleteOrderBtn">Delete</button>
      </div>
    `;

    document.getElementById("saveDrawerOrderBtn").addEventListener("click", function () {
      DB.updateOrder(order.id, {
        status: document.getElementById("drawerOrderStatus").value,
        paymentStatus: document.getElementById("drawerPayStatus").value,
        adminNote: document.getElementById("drawerAdminNote").value.trim()
      });
      toast("Order " + order.id + " updated.", "Saved", "success");
      openOrderDrawer(order.id);
      renderCurrentView();
    });

    document.getElementById("drawerPrintInvoiceBtn").addEventListener("click", function () {
      openInvoiceModal(order.id);
    });

    document.getElementById("drawerDeleteOrderBtn").addEventListener("click", function () {
      if (!window.confirm("Delete order " + order.id + " permanently?")) return;
      DB.deleteOrder(order.id);
      ui.orderDrawer.hide();
      toast("Order " + order.id + " deleted.", "Deleted", "danger");
      renderCurrentView();
    });

    ui.orderDrawer.show();
  }

  // 6. Printable Invoice Modal
  function openInvoiceModal(orderId) {
    const order = DB.getOrders().find(function (o) { return o.id === orderId; });
    if (!order) return;
    const s = DB.getSettings();

    document.getElementById("invoicePrintable").innerHTML = `
      <div class="d-flex justify-content-between align-items-start pb-3 mb-3 border-bottom">
        <div>
          <div class="serif fw-bold fs-3" style="letter-spacing:.18em;">${esc(s.storeName || "VELLORA")}</div>
          <div class="small text-muted">${esc(s.address)}</div>
          <div class="small text-muted">${esc(s.supportEmail)} · ${esc(s.supportPhone)}</div>
        </div>
        <div class="text-end">
          <div class="text-uppercase small fw-bold" style="color:#9c792f;letter-spacing:.14em;">Luxury Sales Invoice</div>
          <div class="serif fw-bold fs-5">${esc(order.id)}</div>
          <div class="small text-muted">Date: ${fmtDate(order.date)}</div>
        </div>
      </div>

      <div class="row g-3 mb-4 small">
        <div class="col-6">
          <div class="text-uppercase fw-bold text-muted" style="font-size:.7rem;letter-spacing:.1em;">Billed &amp; Shipped To</div>
          <div class="fw-bold mt-1">${esc(order.customerName)}</div>
          <div>${esc(order.phone)}</div>
          <div>${esc(order.address)}, ${esc(order.city)}</div>
        </div>
        <div class="col-6 text-end">
          <div class="text-uppercase fw-bold text-muted" style="font-size:.7rem;letter-spacing:.1em;">Payment Details</div>
          <div class="fw-bold mt-1">${esc(order.payment)}</div>
          <div>Status: ${esc(order.paymentStatus || "Unpaid")}</div>
          ${order.transactionNote ? "<div>Ref: " + esc(order.transactionNote) + "</div>" : ""}
        </div>
      </div>

      <table class="table table-sm mb-3">
        <thead>
          <tr><th>Item</th><th class="text-center">Qty</th><th class="text-end">Unit Price</th><th class="text-end">Amount</th></tr>
        </thead>
        <tbody>
          ${(order.items || []).map(function (it) {
            return "<tr><td><strong>" + esc(it.name) + '</strong><div class="small text-muted">' + esc(it.categoryName || "") + "</div></td>" +
              '<td class="text-center">' + it.qty + '</td><td class="text-end">' + money(it.price) + '</td><td class="text-end fw-bold">' + money(it.price * it.qty) + "</td></tr>";
          }).join("")}
        </tbody>
      </table>

      <div class="row justify-content-end">
        <div class="col-sm-6 small">
          <div class="d-flex justify-content-between py-1"><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
          ${order.discount > 0 ? '<div class="d-flex justify-content-between py-1 text-success"><span>Discount</span><span>−' + money(order.discount) + "</span></div>" : ""}
          <div class="d-flex justify-content-between py-1"><span>Delivery</span><span>${order.shipping === 0 ? "Free" : money(order.shipping)}</span></div>
          <div class="d-flex justify-content-between pt-2 mt-1 border-top fw-bold fs-5"><span>Grand Total</span><span class="serif">${money(order.total)}</span></div>
        </div>
      </div>
      <div class="mt-4 pt-3 border-top text-center small text-muted">
        Thank you for shopping with ${esc(s.storeName || "Vellora")}. Quiet luxury, worn every day.
      </div>
    `;
    ui.invoiceModal.show();
  }

  // 7. Customer Profile Drawer
  function openCustomerDrawer(key) {
    const customer = DB.getCustomers().find(function (c) { return c.key === key; });
    if (!customer) return;

    document.getElementById("customerDrawerTitle").textContent = customer.name;
    document.getElementById("customerDrawerBody").innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        ${tierBadge(customer.tier)}
        <span class="small text-muted">${customer.orderCount} total order(s)</span>
      </div>
      <div class="a-card p-3 mb-3">
        <div class="row g-2 text-center">
          <div class="col-6 border-end"><div class="prod-meta">Lifetime Spend</div><div class="serif fw-bold fs-5">${money(customer.totalSpent)}</div></div>
          <div class="col-6"><div class="prod-meta">Avg. Order</div><div class="serif fw-bold fs-5">${money(customer.orderCount ? Math.round(customer.totalSpent / customer.orderCount) : 0)}</div></div>
        </div>
      </div>
      <div class="a-card p-3 mb-3 small">
        <div class="view-eyebrow">Contact Details</div>
        <div><strong>Phone:</strong> ${esc(customer.phone)}</div>
        <div><strong>Email:</strong> ${esc(customer.email)}</div>
        <div><strong>Location:</strong> ${esc(customer.address ? customer.address + ", " : "")}${esc(customer.city)}</div>
        ${customer.note ? '<div class="mt-2 text-muted">Note: ' + esc(customer.note) + "</div>" : ""}
      </div>
      <h6 class="serif mb-2">Order History</h6>
      <div class="d-grid gap-2">
        ${customer.orders.length ? customer.orders.map(function (o) {
          return '<button type="button" class="a-card p-3 text-start w-100 border" data-open-order="' + esc(o.id) + '">' +
            '<div class="d-flex justify-content-between align-items-center"><strong>' + esc(o.id) + '</strong><span class="status-pill ' + statusClass(o.status) + '">' + esc(o.status) + "</span></div>" +
            '<div class="d-flex justify-content-between small text-muted mt-1"><span>' + fmtDate(o.date) + " · " + esc(o.payment) + '</span><strong class="serif text-body">' + money(o.total) + "</strong></div>" +
          "</button>";
        }).join("") : '<div class="text-muted small">No orders placed yet.</div>'}
      </div>
    `;
    ui.customerDrawer.show();
  }

  // ==================== GLOBAL SEARCH (Ctrl+K) ====================
  function bindGlobalSearch() {
    const input = document.getElementById("globalSearchInput");
    const box = document.getElementById("globalSearchResults");
    if (!input || !box) return;

    function run() {
      const q = input.value.trim().toLowerCase();
      if (!q) { box.classList.add("d-none"); box.innerHTML = ""; return; }

      const prods = DB.getProducts().filter(function (p) {
        return (p.name + " " + p.sku + " " + p.categoryName).toLowerCase().indexOf(q) !== -1;
      }).slice(0, 4);

      const orders = DB.getOrders().filter(function (o) {
        return (o.id + " " + o.customerName + " " + o.phone + " " + o.city).toLowerCase().indexOf(q) !== -1;
      }).slice(0, 4);

      const custs = DB.getCustomers().filter(function (c) {
        return (c.name + " " + c.phone + " " + c.email).toLowerCase().indexOf(q) !== -1;
      }).slice(0, 3);

      let html = "";
      if (orders.length) {
        html += '<div class="search-result-group">Orders</div>' + orders.map(function (o) {
          return '<button type="button" class="search-result-item" data-gs-order="' + esc(o.id) + '">' +
            '<div class="flex-grow-1"><div class="fw-bold small">' + esc(o.id) + " · " + esc(o.customerName) + '</div><div class="prod-meta">' + esc(o.status) + " · " + money(o.total) + "</div></div></button>";
        }).join("");
      }
      if (prods.length) {
        html += '<div class="search-result-group">Products</div>' + prods.map(function (p) {
          return '<button type="button" class="search-result-item" data-gs-prod="' + esc(p.id) + '">' +
            '<img class="search-result-thumb" src="' + esc((p.images && p.images[0]) || FALLBACK_IMG) + '" alt="">' +
            '<div class="flex-grow-1"><div class="fw-bold small">' + esc(p.name) + '</div><div class="prod-meta">' + esc(p.categoryName) + " · " + money(p.price) + "</div></div></button>";
        }).join("");
      }
      if (custs.length) {
        html += '<div class="search-result-group">Customers</div>' + custs.map(function (c) {
          return '<button type="button" class="search-result-item" data-gs-cust="' + esc(c.key) + '">' +
            '<div class="flex-grow-1"><div class="fw-bold small">' + esc(c.name) + '</div><div class="prod-meta">' + esc(c.city) + " · " + money(c.totalSpent) + "</div></div></button>";
        }).join("");
      }

      box.innerHTML = html || '<div class="p-3 text-center text-muted small">No matches for "' + esc(q) + '".</div>';
      box.classList.remove("d-none");
    }

    input.addEventListener("input", run);
    input.addEventListener("focus", run);

    box.addEventListener("click", function (e) {
      const btn = e.target.closest("button");
      if (!btn) return;
      box.classList.add("d-none");
      input.value = "";
      if (btn.hasAttribute("data-gs-order")) openOrderDrawer(btn.getAttribute("data-gs-order"));
      if (btn.hasAttribute("data-gs-prod")) openProductModal(btn.getAttribute("data-gs-prod"));
      if (btn.hasAttribute("data-gs-cust")) openCustomerDrawer(btn.getAttribute("data-gs-cust"));
    });

    document.addEventListener("click", function (e) {
      if (!e.target.closest(".topbar-search-wrap")) box.classList.add("d-none");
    });

    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.focus();
      }
    });
  }

  // ==================== THEME & LOCK SCREEN ====================
  function initTheme() {
    const saved = localStorage.getItem("vellora_admin_theme") || "light";
    applyTheme(saved);
    document.getElementById("themeToggleBtn").addEventListener("click", function () {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      localStorage.setItem("vellora_admin_theme", next);
    });
  }

  function applyTheme(mode) {
    document.documentElement.setAttribute("data-theme", mode);
    document.getElementById("themeIconSun").classList.toggle("d-none", mode === "dark");
    document.getElementById("themeIconMoon").classList.toggle("d-none", mode !== "dark");
  }

  function initLockScreen() {
    const overlay = document.getElementById("lockOverlay");
    const lockBtn = document.getElementById("lockSessionBtn");
    const form = document.getElementById("unlockForm");
    const err = document.getElementById("unlockError");

    overlay.classList.toggle("d-none", !!(window.VelloraState || {}).authenticated);

    lockBtn.addEventListener("click", async function () {
      try {
        if (DB.hasPendingChanges()) throw new Error("Wait for your changes to finish saving before locking.");
        await VelloraAPI.post("logout");
        window.location.reload();
      } catch (error) {
        toast(error.message, "Could not lock session", "danger");
      }
    });

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      err.classList.add("d-none");
      try {
        await VelloraAPI.post("login", {
          email: document.getElementById("unlockEmail").value,
          password: document.getElementById("unlockPass").value
        });
        window.location.reload();
      } catch (error) {
        err.textContent = error.message;
        err.classList.remove("d-none");
      }
    });
  }

  // ==================== GLOBAL EVENTS & FORM SUBMISSIONS ====================
  function bindEvents() {
    // Sidebar nav
    document.getElementById("sidebarNav").addEventListener("click", function (e) {
      const btn = e.target.closest("[data-view]");
      if (btn) navigate(btn.getAttribute("data-view"));
    });

    // Sidebar toggle (mobile drawer vs desktop collapse)
    document.getElementById("sidebarToggleBtn").addEventListener("click", function () {
      if (window.innerWidth < 992) {
        document.body.classList.toggle("sidebar-mobile-open");
      } else {
        document.body.classList.toggle("sidebar-collapsed");
      }
    });
    document.getElementById("sidebarBackdrop").addEventListener("click", function () {
      document.body.classList.remove("sidebar-mobile-open");
    });

    // Delegated document click handlers
    document.addEventListener("click", function (e) {
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;

      const navJump = target.closest("[data-nav-jump]");
      if (navJump) { navigate(navJump.getAttribute("data-nav-jump")); return; }

      const quick = target.closest("[data-quick-action]");
      if (quick) {
        const act = quick.getAttribute("data-quick-action");
        if (act === "new-product") openProductModal(null);
        if (act === "new-category") openCategoryModal(null);
        if (act === "new-coupon") openCouponModal(null);
        if (act === "new-order") openCreateOrderModal();
        return;
      }

      const exp = target.closest("[data-export]");
      if (exp) {
        const type = exp.getAttribute("data-export");
        const stamp = new Date().toISOString().slice(0, 10);
        if (type === "backup-json") downloadFile("vellora-backup-" + stamp + ".json", DB.exportBackupJSON(), "application/json");
        if (type === "products-csv") downloadFile("vellora-products-" + stamp + ".csv", DB.exportProductsCSV(), "text/csv");
        if (type === "orders-csv") downloadFile("vellora-orders-" + stamp + ".csv", DB.exportOrdersCSV(), "text/csv");
        if (type === "subs-csv") downloadFile("vellora-subscribers-" + stamp + ".csv", DB.exportSubscribersCSV(), "text/csv");
        toast("Export file downloaded.", "Export ready", "success");
        return;
      }

      const openOrd = target.closest("[data-open-order]");
      if (openOrd && !target.closest("select")) {
        openOrderDrawer(openOrd.getAttribute("data-open-order"));
        return;
      }

      const printInv = target.closest("[data-print-invoice]");
      if (printInv) { openInvoiceModal(printInv.getAttribute("data-print-invoice")); return; }

      const openCust = target.closest("[data-open-customer]");
      if (openCust) { openCustomerDrawer(openCust.getAttribute("data-open-customer")); return; }

      const editProd = target.closest("[data-edit-product]");
      if (editProd) { openProductModal(editProd.getAttribute("data-edit-product")); return; }

      const dupProd = target.closest("[data-dup-product]");
      if (dupProd) {
        const copy = DB.duplicateProduct(dupProd.getAttribute("data-dup-product"));
        if (copy) { toast("Created copy: " + copy.name, "Duplicated", "success"); renderCurrentView(); }
        return;
      }

      const delProd = target.closest("[data-del-product]");
      if (delProd) {
        if (!window.confirm("Delete this product from the live catalogue?")) return;
        DB.deleteProducts([delProd.getAttribute("data-del-product")]);
        toast("Product removed.", "Deleted", "danger");
        renderCurrentView();
        return;
      }

      const editCat = target.closest("[data-edit-category]");
      if (editCat) { openCategoryModal(editCat.getAttribute("data-edit-category")); return; }

      const delCat = target.closest("[data-del-category]");
      if (delCat) {
        if (!window.confirm("Remove this category from storefront navigation?")) return;
        DB.deleteCategory(delCat.getAttribute("data-del-category"));
        toast("Category deleted.", "Deleted", "danger");
        renderCurrentView();
        return;
      }

      const editCpn = target.closest("[data-edit-coupon]");
      if (editCpn) { openCouponModal(editCpn.getAttribute("data-edit-coupon")); return; }

      const delCpn = target.closest("[data-del-coupon]");
      if (delCpn) {
        if (!window.confirm("Delete this promo code?")) return;
        DB.deleteCoupon(delCpn.getAttribute("data-del-coupon"));
        toast("Promo code deleted.", "Deleted", "danger");
        renderCurrentView();
        return;
      }

      const delSub = target.closest("[data-del-sub]");
      if (delSub) {
        DB.deleteSubscriber(delSub.getAttribute("data-del-sub"));
        toast("Subscriber removed.", "Updated");
        renderCurrentView();
      }
    });

    // Product Form Submit
    document.getElementById("prodCategory").addEventListener("change", toggleGymGroupField);
    document.getElementById("addSpecRowBtn").addEventListener("click", function () { addSpecRow("", ""); });
    document.getElementById("autoFillImagesBtn").addEventListener("click", function () {
      const seed = (document.getElementById("prodName").value || "vellora-piece").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const urls = [1, 2, 3, 4, 5].map(function (n) {
        return "https://picsum.photos/seed/" + encodeURIComponent(seed + "-" + Date.now().toString().slice(-3) + "-" + n) + "/900/1100";
      });
      renderModalImages(urls);
    });

    document.getElementById("productForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const images = [];
      document.querySelectorAll(".prod-img-url").forEach(function (inp) {
        if (inp.value.trim()) images.push(inp.value.trim());
      });
      const specs = {};
      document.querySelectorAll("#prodSpecsRows .spec-row").forEach(function (row) {
        const k = row.querySelector(".spec-key").value.trim();
        const v = row.querySelector(".spec-val").value.trim();
        if (k && v) specs[k] = v;
      });

      const res = DB.upsertProduct({
        id: document.getElementById("prodId").value,
        name: document.getElementById("prodName").value,
        category: document.getElementById("prodCategory").value,
        price: document.getElementById("prodPrice").value,
        oldPrice: document.getElementById("prodOldPrice").value,
        stock: document.getElementById("prodStock").value,
        sku: document.getElementById("prodSku").value,
        badge: document.getElementById("prodBadge").value,
        rating: document.getElementById("prodRating").value,
        featured: document.getElementById("prodFeatured").checked,
        gymGroup: document.getElementById("prodGymGroup").value,
        description: document.getElementById("prodDescription").value,
        images: images,
        specs: specs
      });

      ui.productModal.hide();
      toast((res.isEdit ? "Updated " : "Added ") + res.product.name + " on the live store.", "Catalogue synced", "success");
      renderCurrentView();
    });

    // Category Form Submit
    document.getElementById("categoryForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const rec = DB.upsertCategory({
        originalSlug: document.getElementById("catOriginalSlug").value,
        name: document.getElementById("catName").value,
        slug: document.getElementById("catSlug").value,
        blurb: document.getElementById("catBlurb").value,
        image: document.getElementById("catImage").value,
        material: document.getElementById("catMaterial").value,
        audience: document.getElementById("catAudience").value
      });
      ui.categoryModal.hide();
      toast("Category \"" + rec.name + "\" saved.", "Categories updated", "success");
      renderCurrentView();
    });

    // Coupon Form Submit
    document.getElementById("couponForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const rec = DB.upsertCoupon({
        id: document.getElementById("cpnId").value,
        code: document.getElementById("cpnCode").value,
        type: document.getElementById("cpnType").value,
        value: document.getElementById("cpnValue").value,
        minOrder: document.getElementById("cpnMinOrder").value,
        maxUses: document.getElementById("cpnMaxUses").value,
        expires: document.getElementById("cpnExpires").value,
        description: document.getElementById("cpnDesc").value,
        active: document.getElementById("cpnActive").checked
      });
      ui.couponModal.hide();
      toast("Promo code " + rec.code + " is ready.", "Coupons updated", "success");
      renderCurrentView();
    });

    // Customer Form Submit
    document.getElementById("customerForm").addEventListener("submit", function (e) {
      e.preventDefault();
      const rec = DB.addCustomer({
        name: document.getElementById("custName").value,
        phone: document.getElementById("custPhone").value,
        city: document.getElementById("custCity").value,
        email: document.getElementById("custEmail").value,
        address: document.getElementById("custAddress").value,
        note: document.getElementById("custNote").value
      });
      document.getElementById("customerForm").reset();
      ui.customerModal.hide();
      toast("Customer " + rec.name + " added to CRM.", "Customer saved", "success");
      renderCurrentView();
    });

    // Manual Order Form
    document.getElementById("moAddItemBtn").addEventListener("click", function () {
      const pid = document.getElementById("moProductPicker").value;
      const prod = DB.getProducts().find(function (p) { return p.id === pid; });
      if (!prod) return;
      const existing = state.manualItems.find(function (i) { return i.id === prod.id; });
      if (existing) existing.qty += 1;
      else state.manualItems.push({ id: prod.id, name: prod.name, category: prod.category, categoryName: prod.categoryName, price: prod.price, qty: 1, image: (prod.images && prod.images[0]) || FALLBACK_IMG });
      renderManualOrderItems();
    });
    document.getElementById("moDiscount").addEventListener("input", renderManualOrderItems);

    document.getElementById("createOrderForm").addEventListener("submit", function (e) {
      e.preventDefault();
      if (!state.manualItems.length) {
        toast("Please add at least one product.", "Missing items", "danger");
        return;
      }
      const order = DB.createOrder({
        customerName: document.getElementById("moName").value,
        phone: document.getElementById("moPhone").value,
        city: document.getElementById("moCity").value,
        address: document.getElementById("moAddress").value,
        payment: document.getElementById("moPayment").value,
        status: document.getElementById("moStatus").value,
        discount: document.getElementById("moDiscount").value,
        items: state.manualItems.slice()
      });
      ui.createOrderModal.hide();
      toast("Order " + order.id + " created (" + money(order.total) + ").", "Order recorded", "success");
      navigate("orders");
    });

    // Print Invoice
    document.getElementById("printInvoiceBtn").addEventListener("click", function () {
      window.print();
    });

    window.addEventListener("vellora:admin-save-error", function (e) {
      const banner = document.createElement("div");
      banner.className = "alert alert-danger position-fixed bottom-0 start-50 translate-middle-x shadow";
      banner.style.zIndex = "2000";
      banner.setAttribute("role", "alert");
      banner.textContent = e.detail + " Changes were not saved. Reload this page before editing again.";
      document.body.appendChild(banner);
    });
    window.addEventListener("beforeunload", function (e) {
      if (DB.hasPendingChanges()) { e.preventDefault(); e.returnValue = ""; }
    });
  }

  // ==================== BOOTSTRAP ====================
  document.addEventListener("DOMContentLoaded", function () {
    initLockScreen();
    if (!(window.VelloraState || {}).authenticated) return;
    ui.productModal = new bootstrap.Modal(document.getElementById("productModal"));
    ui.categoryModal = new bootstrap.Modal(document.getElementById("categoryModal"));
    ui.couponModal = new bootstrap.Modal(document.getElementById("couponModal"));
    ui.customerModal = new bootstrap.Modal(document.getElementById("customerModal"));
    ui.createOrderModal = new bootstrap.Modal(document.getElementById("createOrderModal"));
    ui.invoiceModal = new bootstrap.Modal(document.getElementById("invoiceModal"));
    ui.orderDrawer = new bootstrap.Offcanvas(document.getElementById("orderDrawer"));
    ui.customerDrawer = new bootstrap.Offcanvas(document.getElementById("customerDrawer"));

    initTheme();
    bindGlobalSearch();
    bindEvents();

    const hashView = window.location.hash.replace("#", "").trim().toLowerCase();
    navigate(hashView || "dashboard");
  });
})();
