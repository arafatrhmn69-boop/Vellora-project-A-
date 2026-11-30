# Vellora

Vellora is a multi-page ecommerce demo with the original storefront and Admin Studio design. The frontend uses HTML, CSS, Bootstrap 5, and vanilla JavaScript. The backend uses object-oriented PHP and SQLite through PDO. No package manager, build step, or separate database server is needed.

## Run locally

Requirements: PHP 8.1+ with `pdo_sqlite` enabled. From the repository root:

```sh
cd 'Vellora A'
VELLORA_ADMIN_PASSWORD='replace-with-your-own-passcode' php -S 0.0.0.0:8000 -t public
```

Open `http://localhost:8000/`. For [Admin Studio](http://localhost:8000/admin.html), sign in with `admin@vellora.com` and the passcode you set. If no passcode is configured, admin sign-in is disabled. The site needs internet access for Bootstrap and the existing placeholder photos. Do not open the HTML files directly; they need the PHP server.

The first request creates `var/vellora.sqlite` and seeds the original 11 categories, 135 products, and demo admin records. Set `VELLORA_DB_PATH` to use a different SQLite file. Keep the database and `app/` outside the web document root; serve only `public/`. The web server user needs write access to the database directory. Browser-only records from the old demo are not migrated automatically; existing Admin Studio JSON backups can be restored from Settings.

## How it works

- `public/`: storefront, Admin Studio, original styles and assets, and the PHP API entry point. JavaScript handles rendering, filters, charts, and interactive controls.
- `app/Http.php`: same-origin API requests and server-side admin authentication.
- `app/Store.php`: SQLite access, server-owned demo initialization, and transactional admin saves with revision checks. Admin records are stored as JSON collections inside SQLite, matching the existing backup format.
- `app/Cart.php` and `app/Commerce.php`: cart persistence, newsletter sign-ups, and checkout. The server checks stock and promotions and calculates the total. Order creation, stock updates, promo redemption, and cart clearing commit together.

Admin Studio retains catalog and inventory controls, orders, customer records, promo codes, subscribers, analytics, and backups. Reload an open admin page to see activity from other sessions. Checkout does not collect or verify real payments and does not arrange shipments. Use the PHP development server only for local development or a demo; use HTTPS and a production web server for deployment.

## Run backend tests

```sh
php tests/smoke.php
```
