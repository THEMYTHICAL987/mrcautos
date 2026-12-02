# Tu Avec Marketplace

A lean, deploy-ready single-site storefront with:
- an MRC Auto multi-brand vehicle storefront with direct WhatsApp enquiries
- existing beauty-product, order, vendor, and marketplace APIs kept separate
- an operations dashboard for the existing beauty catalog at `/admin.html`

The storefront homepage now presents MRC Auto, a separate multi-brand vehicle
catalog. Beauty products continue to use the existing `Product` model;
automobiles use the dedicated `Vehicle` model and `/api/vehicles` read-only
catalog API. Only published listings with a confirmed fixed total and written
price scope appear publicly.
No vehicle inventory is seeded or implied. Vehicle listings are managed in the
admin dashboard and must be explicitly published with a confirmed fixed total
and written inclusion/exclusion scope; the storefront may show an empty catalog
until confirmed inventory is added. Public discovery includes EV/hybrid fuel
types, body style, battery range, motor output, RHD/LHD steering, and factory,
export, or local sourcing. Vehicle enquiries are
submitted to the backend for manual follow-up in the admin dashboard; they are
not sent to customers automatically by email, SMS, or WhatsApp.
The public click-to-chat WhatsApp number is configured in
`frontend/mrc-automobile.js`; verify it belongs to MRC Auto before deployment.
Admin email alerts use SMTP and are managed in **Admin → Alerts**. They cover
new legacy shop orders, vehicle enquiries, and manually recorded vehicle order
progress changes. Failed attempts are stored and can be retried in the
dashboard. They do not automatically notify customers.

The current Express deployment still serves both the MRC Auto and legacy
marketplace APIs. Before accepting vehicle deposits or treating this as a
vehicle-sales transaction system, deploy a dedicated MRC Auto API service with
its own MongoDB database/user, credentials, backups, and access controls.
Vehicle enquiries and manually created tracking records are not online vehicle
orders or payment records.

## Deploy now
1. Install dependencies in the backend folder.
2. Start the server.
3. Open the frontend page or visit the backend URL.

### Local run
```bash
cd backend
npm install
npm run seed:products -- --dry-run
npm run seed:products -- --skip-images
npm start
```

The app will be available at http://localhost:5000.

For a live vehicle catalog and enquiry inbox, deploy the Express backend and frontend together so the storefront and `/api/vehicles` and `/api/vehicle-enquiries` share an origin. The current Netlify and Vercel configurations publish only the static frontend; deploying with those configs alone will leave the vehicle API and enquiry submission unavailable unless you also configure a proxy to the deployed backend. Enquiries require a connected MongoDB database and are delivered to the admin inbox for manual follow-up; no customer notifications are sent automatically.

The product seeder imports `beautyandskincareproducts.txt` from the repository root and upserts products by SKU. By default it looks up images with Google Custom Search, then deletes only the known legacy demo product records. Configure `MONGO_URI` (or `MONGODB_URI`), `GOOGLE_CSE_API_KEY`, and `GOOGLE_CSE_ID` in `backend/.env` for image lookups. Use `--skip-images` to import without image URLs when image search is not configured. Imported products have stock 0 because the source has no verified inventory counts. Re-imports update catalog details without overwriting managed stock or publication settings. The storefront also serves `frontend/catalog-preview.json` as a display-only fallback.

## Store operations dashboard

Open `/admin.html` on the deployed storefront. Configure a strong `ADMIN_TOKEN` in the backend host environment (Render) before using the dashboard; the backend intentionally refuses admin access if no token is configured. The token is entered for the current browser tab and is not saved to local storage. Add the storefront origin to `FRONTEND_URL` if it is not already included in the backend's allowed CORS origins.

The dashboard provides:
- Vehicle listing creation and editing, including up to 12 HTTPS vehicle photos, a hosted HTTPS video, fixed total price and scope, EV specifications, RHD/LHD steering, source type, availability, featured placement, and publication status. New listings default to Draft; the public catalog only includes published listings with a confirmed fixed total and non-empty price scope.
- Customer-facing multi-brand vehicle search with photos, optional video, specifications, price, availability, and direct MRC WhatsApp enquiries. The WhatsApp action opens a chat for the supplied vehicle; it does not create an order or process payment.
- After-sales guidance that directs buyers to confirm vehicle-specific warranty, service, handover, and supplier terms with MRC before purchase.
- Admin email alerts for new shop orders and vehicle enquiries, and for manually recorded vehicle-order progress. Configure SMTP and test delivery in **Admin → Alerts**. Failed alerts are retained for retry. These are internal alerts; customers do not receive automatic notifications.
- Manual vehicle-order tracking records with private supplier/factory assignment, customer requirements and requested modifications, customer-visible progress, and estimated delivery. Customers see three primary milestones: order received / processed, delivered to port, and on the way to you; the final milestone changes to Delivered when complete. Older detailed statuses are mapped to these milestones. Each record gets an order reference and a one-time private access code; share both with the customer yourself. The code cannot be recovered later, customer notifications are not sent, and private supplier notes are never shown to customers.
- A vehicle-enquiry inbox with search, status, customer-requested customizations, and private follow-up notes. Customer name and contact details are available to admins for manual follow-up. Enquiries require explicit customer consent and are stored in MongoDB; the admin alert contains a reference but omits customer contact details.
- Product search and editing for stock, base retail price, featured placement, and percentage discounts (1–80%). Discounted prices are used at checkout; campaigns can be removed to restore the base price.
- CSV stock updates using `sku,stock` columns. Unknown SKUs are reported and not inserted. Stock changes update purchase availability.
- Order review and the allowed pending → confirmed → shipped → delivered workflow. Pending orders can be cancelled through the existing inventory-restoring cancellation handler; completion uses the existing commission/rewards handler.
- Published physical products with zero or insufficient stock can receive unconfirmed COD availability requests. Backordered lines are not reserved until an admin records enough verified stock and confirms the order; confirm availability with the customer before dispatch.
- Product image suggestions from Google Custom Search. Configure `GOOGLE_CSE_API_KEY` and `GOOGLE_CSE_ID` on the backend host. Search results are suggestions and must be reviewed before saving. A verified HTTPS image URL can also be entered manually.

Do not set stock above verified, physically available quantities. Image search requires Google Custom Search API access and quota; without it, use a verified image URL from a source you are permitted to use. Availability requests are not confirmed sales and do not promise a delivery date.

Customers can track a manually created vehicle order from the storefront’s “Track order” section using the reference and private access code. This is a progress page only; it does not create an order, process payment, or contact the supplier.

## Credentials and integrations

Configure the existing `backend/.env` with local credentials. Never commit `.env` files or share their values.

- `MONGODB_URI`: MongoDB Atlas connection string. Create the database user and allow the backend host in Atlas Network Access.
- `JWT_SECRET`: long random string used to sign customer login tokens.
- `ADMIN_TOKEN`: separate long random token for admin-only API requests.
- `FRONTEND_URL`: exact browser origin allowed by CORS, such as `http://localhost:5000`.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`: credentials from your transactional email provider. Use the provider's recommended TLS settings; keep the password only in the backend host's secret environment.
- `ADMIN_ALERT_EMAIL_FROM`: sender address verified with your email provider.
- `ADMIN_ALERT_EMAIL_TO`: private mailbox that should receive operations alerts.
- `SMTP_SECURE`: optional `true` for implicit TLS (normally port 465); port 587 uses STARTTLS by default.
- WhatsApp: create a Meta WhatsApp Cloud API app, then place the phone number ID and access token in `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_ACCESS_TOKEN`. Keep the token server-side.
- SSLCommerz: obtain Store ID and Store Password from the SSLCommerz merchant panel. Use sandbox credentials while `SSLCOMMERZ_IS_LIVE=false`; switch to live credentials and HTTPS callback URLs for production.
- bKash Merchant: obtain Tokenized Checkout app key, app secret, username, and password from the bKash merchant portal. Use sandbox base URL and callback URL for local testing.

The MRC vehicle storefront does not process vehicle purchases or payments; purchase discussions begin through WhatsApp or the enquiry form and terms must be confirmed with the supplier. The separate legacy product checkout currently accepts Cash on Delivery only. bKash, Nagad, Rocket, and SSLCommerz require payment integrations and must not be used as live payment methods until their server-side flows and callbacks are implemented and tested. Never expose payment secrets in `frontend/index.html`.

The backend requires `JWT_SECRET` to be at least 32 characters; there is no fallback signing secret. Set this in the Render environment before enabling customer sign-in.

See [OPERATIONS-GUIDE.md](./OPERATIONS-GUIDE.md) for stock updates, backorder confirmation, safe catalog imports, and deployment checks.

Before using any credentials, rotate the MongoDB password and JWT secret that may have been shared in older environment templates.
