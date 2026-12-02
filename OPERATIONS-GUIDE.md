# Tu Avec Operations Guide

This guide covers the current storefront and operations dashboard. A zero-stock request is not a confirmed order, and must not be presented as a guaranteed supply or delivery date.

## Vehicle inventory and customer support

- Add vehicle listings in **Admin → Vehicle listings**. Use **Draft** until the details are ready. The public catalog only shows listings marked Published with a positive fixed total and written notes describing what that total includes or excludes; older listings need review before they reappear.
- Add up to 12 HTTPS photo URLs, one per line, and an HTTPS URL to a directly playable hosted video. The site does not upload or host media files; confirm the links remain publicly accessible and that you have permission to use the media.
- Before marking a price fixed, calculate the full intended total and write its inclusion/exclusion scope in the listing. The website does not infer import duty, freight, tax, registration or delivery costs. Do not mark the price fixed until the amount and scope have been verified. Updating availability records the confirmation date; only update that field after checking with the supplier.
- Complete fuel/body, range and motor specs where applicable, steering side (RHD is highlighted), and factory-order/export-stock/local-stock channel. The public filter controls use those admin-entered values.
- Published availability is not an automatic guarantee of stock. Confirm the vehicle, supplier, inspection details, documents, warranty and service terms with the customer before purchase.
- Vehicle enquiry and WhatsApp buttons open a conversation or create a contact request; they do not reserve a car or take payment. Follow up manually in the enquiry inbox.
- The public MRC WhatsApp number is configured in `frontend/mrc-automobile.js`. Confirm it is the correct business account before deployment. This click-to-chat link does not require the separate WhatsApp Cloud API credentials and does not send automated notifications.
- Explain vehicle-specific handover, warranty and service information without implying universal coverage. Terms depend on the listing and supplier.

## Vehicle order operations

Vehicle enquiries collect customer requirements and an optional, separate customization request. Once the customer and MRC agree to proceed outside the website, create a manual tracking record and transfer the relevant criteria into it. Assign the supplier or factory manually after checking the customer checklist; the app has no supplier directory or connected AI that can verify capability or availability. Require the assigned supplier/channel and agreed fixed total when creating a tracking record. Customers see three primary milestones: order received / processed, delivered to port, and on the way to you; the last milestone changes to Delivered when complete. Old detailed statuses map to these milestones. Share the generated reference and one-time access code yourself; the website does not take vehicle payment or notify the customer automatically.

## Admin access and setup

1. In Render's backend environment settings, configure a private `ADMIN_TOKEN` of at least 32 characters and a random `JWT_SECRET` of at least 32 characters.
2. Set `MONGODB_URI` (or `MONGO_URI`) and add the backend's public URL to `FRONTEND_URL` if needed for browser requests.
3. Open `/admin.html` on the storefront, enter the backend API URL and admin token, then select **Connect securely**. The token is held only in the current page; do not save it in frontend code or share it.

Never paste credentials into source code, issues, or chat. Do not commit `.env` files.

## Stock and availability requests

- Use the dashboard's bulk CSV upload with exactly `sku,stock` columns. Unknown SKUs are reported and not inserted; duplicate or invalid rows are rejected.
- Enter only the verified number physically available in Bangladesh. Do not count supplier or in-transit stock as on-hand.
- Published physical products with zero or insufficient stock can receive a COD availability request. It is not a confirmed order, does not reserve stock for backordered lines, and does not charge the customer.
- Orders with both available and backordered lines reserve stock only for lines that are currently available. Cancelling a pending mixed order restores only the lines that were reserved.
- Before confirming a request, record sufficient on-hand stock in the dashboard. **Confirm & reserve** atomically checks and reserves all backordered lines; it fails if any product is unpublished or still has insufficient stock.
- Contact the customer to confirm availability before dispatch. The application does not send an automatic customer SMS or email. If configured, the admin receives a separate email alert when a shop order is placed.

## Admin order and enquiry alerts

1. Choose a transactional email provider and verify a sender address with that provider.
2. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `ADMIN_ALERT_EMAIL_FROM`, and `ADMIN_ALERT_EMAIL_TO` in the backend host's secret environment. Use the provider's recommended TLS settings; do not put credentials in the repository or admin page.
3. Open **Admin → Alerts**. Confirm that email is configured and send a test alert. Check the recipient mailbox and spam/quarantine folder before launch.
4. Alerts are created for new shop orders, vehicle enquiries, and manually recorded vehicle-order progress changes. The email omits customer contact and address data; use the authenticated dashboard to view customer details.
5. Delivery failures are logged in the dashboard, retried automatically with bounded backoff, and can be retried manually. Monitor failed alerts and test after changing provider credentials.
6. This is admin email only. WhatsApp click-to-chat is customer-initiated and is not an automated alert channel. Customer notifications are not sent.

## Catalog and images

The source catalog is `beautyandskincareproducts.txt`. Validate it first:

```powershell
cd backend
npm run seed:products -- --dry-run
```

For imports, configure `MONGO_URI` (or `MONGODB_URI`) and Google Custom Search credentials as described in the README. The importer may remove only the known legacy demo products after a successful import; retain a database backup before running it.

Catalog re-imports update catalog metadata and image fields by SKU, while preserving managed stock, `inStock`, and publication values. New products start at zero stock. Update product stock through the dashboard after verifying inventory. Review every image match for accuracy and usage rights; search results are not automatically official or licensed images.

The dashboard also supports editing product information, image URLs, base retail prices, featured placement, and percentage discounts. Retail prices entered in the dashboard may be replaced by the source catalog on the next import, so update the source file too if a price change should persist. Avoid running a catalog import during customer orders because price and catalog details may change.

## Checkout and order handling

- COD is the only supported payment method. Other payment gateways are not implemented.
- Campaign discounts are calculated at checkout only for the supported percentage campaign type. Verify the total and campaign settings before advertising a promotion.
- Pending orders are requests. Confirm stock and contact the customer before dispatch. Do not treat a mock courier response as a live booking.
- Do not promise supplier availability or delivery timelines until logistics and suppliers are confirmed.

## Checks before and after deployment

From `backend`, run:

```powershell
npm test
npm run seed:products -- --dry-run
```

After deploying:

1. Check `/health`, `/ready`, and `/api/products?limit=1`; confirm the responses are valid JSON and the database is ready.
2. Sign in to `/admin.html`; verify product search and stock updates work.
3. Test an availability request only with your own contact details. Do not confirm it unless you have entered actual stock and can contact the test customer; cancel the test request afterward.
4. Verify a stocked-product request decreases stock and that cancelling a pending order restores the reserved amount.
5. Check that the storefront and admin dashboard show the expected prices, inventory, and publication state.
6. Open **Admin → Alerts**, send a test email, then create a test enquiry and shop order with your own details to verify operational alerts arrive.

Do not deploy or import catalog data against production without reviewing the exact commit, test results, and environment configuration. A database backup is the preferred rollback for data changes; do not reset inventory by rerunning the catalog importer.

The current app shares an Express deployment and MongoDB connection between vehicle and legacy marketplace features. Before recording vehicle deposits, payments, or binding purchase contracts, deploy the vehicle API with a separate database/user, unique credentials, backups, and tested recovery procedures.
