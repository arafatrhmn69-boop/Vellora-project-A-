# Vellora — Static Ecommerce Demo

Vellora is a complete multi-page ecommerce front end built **only** with HTML, CSS, Bootstrap 5 (CDN), and vanilla JavaScript. There is no React, jQuery, backend, database, build tool, or npm step.

## Open it

Double-click `index.html`. It works directly from the file system in a browser. An internet connection is needed for the Bootstrap CDN and the Picsum/Placehold placeholder photos.

The project root below is the `vellora/` folder from the request:

```text
vellora/
  index.html
  categories.html
  products.html
  gym.html
  product.html
  cart.html
  checkout.html
  admin.html
  css/style.css
  css/admin.css
  js/products.js
  js/main.js
  js/cart.js
  js/admin-data.js
  js/admin.js
  images/logo-mark.svg
  images/README.txt
  README.md
```

## What each JavaScript file does

- `js/products.js` — builds the 11 categories and 135 products (5 photos each) and automatically applies live Admin Studio overrides from `localStorage`.
- `js/cart.js` — saves cart lines in `localStorage`, changes quantities, removes items, applies promo codes, and calculates live totals & delivery rules.
- `js/main.js` — shared navbar/footer, optional announcement bar, cart badges, cards, search/filter/sort helpers, newsletter sync, and Add to Cart clicks.
- `js/admin-data.js` — Admin Studio data, analytics, seeding, CSV/JSON export & import, and live `localStorage` bridge.
- `js/admin.js` — interactive UI controller for all 11 Admin Studio modules, SVG charts, drawers, modals, printable invoices, and dark/light theme.

## Pages

- `index.html` — hero, category cards, featured products, footer.
- `categories.html` — searchable/filterable category browsing.
- `products.html` — all products with category, price, search, sort, and Load More.
- `gym.html` — dedicated Gym Accessories page with gym-specific filters.
- `product.html?id=wallets-01` — one dynamic detail page; change the `id` in the URL.
- `cart.html` — quantity changes, remove, promo codes, totals.
- `checkout.html` — order form with front-end validation; saves placed orders directly into Admin Studio.
- `admin.html` — **Vellora Admin Studio**: Dashboard, Analytics, Orders (with printable invoices & manual order creation), Products CRUD + bulk actions, Inventory control, Categories CRUD, Customers VIP CRM, Coupons & Promos, Subscribers, Activity Log, and Settings & JSON/CSV Backups.

## Good first edits for a beginner

1. Change brand colours in the `:root` section of `css/style.css`.
2. Edit a product name or price in `js/products.js`.
3. Replace Picsum links with real files inside `images/` (see `images/README.txt`).
4. Add another category object and name list in `js/products.js`.
5. Change the free-delivery amount or fee at the top of `js/cart.js`.

## Notes

- Checkout does not send data anywhere. It is a front-end demo success state.
- To reset the demo cart, open your browser console and run `VelloraCart.clearCart()`.
- All scripts are classic `<script src="...">` files, not modules, so `file://` pages can load them without a server.
