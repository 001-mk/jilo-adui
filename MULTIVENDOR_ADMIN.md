# Multivendor admin architecture

The admin panel is a separate React + Vite application backed by the NestJS API. Authentication uses HTTP-only cookies, CSRF protection, optional Turnstile, short-lived access tokens with refresh, and optional MFA.

## Roles and permissions

Every API route checks a **permission** (for example `payouts.manage`), never a role name. Roles are named bundles of permissions. The catalog lives in `backend/src/common/permissions.ts`, and the panel hides what an account can't use (`src/config/navigation.ts`, `src/config/permissions.ts`). The API is the real boundary.

**Platform staff.** A Super Admin manages roles in **Team & roles**. Changes apply within about 30 seconds.

| Built-in role | For | Notes |
|---|---|---|
| Super Admin | Owners | Always every permission; can't be edited or deleted; only a Super Admin can grant it; the last one can't be removed |
| Admin | Day-to-day operations | Everything except team, roles, audit log and platform settings |
| Finance | Money | Payouts, refunds, adjustments, ledger, GST/TCS/TDS, bank details, transactions and COD remittances, reports |
| Catalog manager | Sellers and listings | Approve sellers and products, categories, moderation, KYC review, inventory |
| Order manager | Fulfilment | Orders, local delivery and riders, returns, stock, payments lookup, reports |
| Vendor manager | Seller onboarding | Sellers, KYC review, seller performance, reports |
| Marketing | Promotions | Coupons, banners, blog, featured products and stores, website pages, newsletter |
| Support | Customer care | Read-only lookups, return decisions, moderation, enquiries, payment lookup |

Built-in roles (except Super Admin) can be edited. Custom roles can be created from any mix of permissions. A staff role also sets the account type and therefore the sign-in portal: Super Admin → Platform Control, Support → Support Desk, any other role → Admin Console.

**Seller stores.** The owner has every store permission. Team members are invited by email, choose their own password from the emailed link (valid 72 hours), and get one of these roles:

| Store role | Can |
|---|---|
| Manager | Everything except payouts, bank account and the team |
| Catalog | Products, stock, bulk tools, AI writer, questions, reviews, analytics |
| Fulfilment | Orders, shipping, invoices, returns, questions |

Only new emails can be invited, so a shopper account never silently becomes a store login. Removing a member signs them out everywhere and turns the login back into a shopper account.

## Commission & markup

Set in **Commission & markup** (permission `commission.manage`). One rule per target; the most specific active rule wins: **product → seller → category (then its parent) → default**.

| Model | Seller enters | Customer pays | Marketplace gets |
|---|---|---|---|
| Commission | Selling price ₹600 | ₹600 | 20% → ₹120 (seller gets ₹480) |
| Markup | What they want: ₹500 | ₹500 + 20% = ₹600 | ₹100 (seller gets ₹500) |

Each model can be a percentage, a fixed amount per unit, or both. Customer prices are always computed by the API from the seller's price. A markup never pushes a price above the MRP (the margin shrinks instead). Changing a rule re-prices the affected listings; the page shows the impact before saving. Every order line stores the rule it was sold under, so later changes never affect placed orders, refunds or returns.

## Seller payments: payouts and Razorpay Route

With `ROUTE_ENABLED=true` (and Route activated on the Razorpay account), sellers connected to Route are paid automatically:

1. **Connect** (seller drawer → Razorpay Route): creates a linked account from the seller's PAN, GSTIN, address and bank account on file. Razorpay reviews it; status follows `product.route.*` webhooks or **Refresh status**.
2. **Payment captured**: each connected seller's share (earning − TCS − TDS − any amount they owe) is transferred and **held**. Idempotent; a 10-minute sweep retries missed ones.
3. **Delivered**: the hold is set to end after `PAYOUT_HOLD_DAYS`; Razorpay then settles to the seller's bank.
4. **Cancelled before shipping**: the whole transfer is reversed before the customer refund.
5. **Item returned**: the returned items' share is reversed before the refund.
6. **Reversal refused** (already settled): the seller's ledger goes negative; the amount is kept back from their next transfers (or payouts) and shown under Finance → Razorpay Route.

Ledger: on delivery the sale is offset by a `route_transfer` entry, so Route-paid money is never paid out again. Cash-on-delivery orders and sellers who aren't connected keep using payouts. A daily job reconciles transfers with Razorpay.

Enable the `transfer.processed`, `transfer.failed` and `product.route.*` events on the existing Razorpay webhook.

## Returns, refunds, replacements and damage

**Category policy** (Categories → edit → Return policy): return window in hours or days (e.g. 24 hours for dairy, 0 = not returnable), the reasons customers may pick, and whether a replacement may be asked for instead of a refund. Empty fields inherit from the parent category, then the marketplace default (`RETURN_WINDOW_DAYS`).

**Flow**: customer requests (items, reason, photos, refund or replacement) → seller or admin approves (with or without reverse pickup) → pickup tracked (scheduled / picked up / back with seller) → items inspected and the return completed.

**Who is responsible** decides who pays. New requests get a suggestion from the reason; damaged, missing and "other" wait for the marketplace (Returns → *Who pays?*). Only staff can set or change it, and the return can't be completed while it is undecided.

| Responsible | Customer | Seller | Extra |
|---|---|---|---|
| Seller (defective, wrong, expired) | Refund or replacement | Earning (and Route share) reversed | Optional seller charge |
| Customer's choice (size, no longer needed) | Refund minus optional return fee | Earning reversed (no sale) | — |
| Courier (transit damage, lost) | Refund | Compensated in full | Courier claim opened with the shipment AWB |
| Marketplace (our mistake) | Refund | Compensated in full | Cost shown in the report |
| Customer misuse | Rejected, with reason | — | — |

**Replacement**: approving creates a ₹0 package for the same items (stock reserved) that the seller ships like any order: no invoice, commission or payout. No money moves.

**Inspection**: only items in *good* condition go back on sale; damaged, expired, repairable, unsafe or missing items are logged under Returns → Stock adjustments.

**Ledger types**: `return` (+ TCS/TDS reversals), `compensation` (seller made whole), `penalty` (seller charge). Returns → Courier claims tracks claimed vs recovered amounts; Returns → Report shows cost by party, recoveries and written-off stock.

## Catalog management (master catalog & requests)

Only staff create categories, subcategories and brands. Sellers pick from the master lists, or **request** what is missing; the product is saved as a **draft** linked to the request and filled in automatically when it is approved.

**Seller product form:** Category → Subcategory (required when the category has subcategories) → Brand, each with *+ Request new*. Brand choices: master brands, **Unbranded / Generic** (built in; used when no brand is chosen) and **Own brand** (the store's name, usable only by that store). Restricted brands show "authorised sellers only" with *Request authorization*. Category attributes appear as fields (product details and per-variant options).

**Requests** (Seller Hub → Catalog requests; admin → Catalog management → Catalog requests): category, subcategory (parent validated), brand (logo required, website and documents optional), brand authorization (documents: dealership / distributor / brand-owner letter, stored privately). Fields: name, description, image/logo, sample product, reason. Status: pending → under review → revision required / approved / rejected / merged / cancelled.

| Situation | What happens |
|---|---|
| Name already exists | The request is refused and points to the existing entry |
| Similar names | Shown to the seller while typing and to staff in the review drawer |
| Same thing already requested | The seller joins that request (merged automatically); everyone is notified of the decision |
| Request pending | Linked product stays a draft; submitting is blocked |
| Approved / edited & approved / mapped to existing | Linked drafts of every requesting seller get the category or brand (and are re-priced for the category's commission) |
| Revision required | Seller edits and sends again |
| Rejected | Draft released; seller notified (in-app + email) with the reason |
| Restricted brand approved | Requesting sellers are authorised; others need a brand-authorization request |
| Category deactivated | No new listings or submissions under it |
| Brand renamed | Every product shows the new name (search too); categories are referenced by id, so renames show everywhere |
| Bulk upload with an unknown brand name | A brand request is created and the draft waits for it; *requests/bulk* accepts many requests at once |

**Product attributes:** per category (subcategories inherit their parents'), product-level (warranty, shelf life) or per variant (size, colour), text / number / list / yes-no, optionally required. Required ones and list values are enforced on submit.

**Approval history:** every submit, change request, resubmission, approval, mapping, merge and rejection with who and when; also in the audit log. Existing free-text brand names were turned into master brands by the migration.

## Seller shop pages

Every approved store has its own shop at `/store/<store-slug>` on the storefront, and all shops are listed at `/stores` (search, sort by popular / top rated / new / A–Z; featured stores first).

**What the shop shows:** cover image and logo (Store profile), name, tagline, *Verified seller* badge (KYC verified), rating, product count, followers, items sold, location, local delivery; an announcement strip in the shop's colour; tabs *Shop home*, *All products* (search and filters limited to that store), *About* (story, shipping and return notes) and *Reviews*.

**Seller Hub → My shop page:**
- *Look & sections*: shop colour, tagline, announcement, social links; which home sections appear and in what order (banner slider, offers, featured products, categories, new arrivals, best sellers, deals, reviews); up to 12 featured products (own live products only).
- *Banners*: up to 8, each with wide and phone images, headline, button text, a link on the marketplace, and an optional start/end time.
- *About & policies*: rich text, sanitised by the API.
- *Offers*: the shop's coupon codes marked "Show on product pages" and its discounted products appear automatically; each shop shows only its own coupons.

**Customers** can follow shops (My profile → Followed shops shows new products since following). Product cards and product pages link to the seller's shop.

**Staff:** vendor drawer → *Shop banners* can hide a banner (the seller sees the reason); suspended stores' pages are not public. Shop pages are in the sitemap and carry `Store` structured data.

## Trust, safety and financial controls

**Fraud risk.** Every order gets a 0–100 risk score at checkout from simple, explainable signals (`backend/src/common/risk.ts`): high-value COD, new account, many orders in 24 h, a phone number shared across accounts, earlier COD refusals, repeated failed payments, many orders from one network. 40+ is listed under Orders → *Fraud check*; **cash-on-delivery orders scoring 70+ are held**: sellers don't see them until staff *release* or *cancel* them (with a reason the customer sees).

**Chargebacks.** Razorpay `payment.dispute.*` webhooks create/update entries under Transactions → *Chargebacks* (respond-by date, reason, status). Respond with evidence in the Razorpay dashboard. A *lost* chargeback can be recovered from the responsible seller (one `chargeback` ledger debit per seller package, never more than the disputed amount). Enable the dispute events on the Razorpay webhook.

**Payout approval (maker-checker).** Payouts of at least `PAYOUT_APPROVAL_THRESHOLD` paise (default ₹50,000) wait for a *second* finance person to approve; the creator can't approve their own, and they can't be sent or marked paid before approval. Payouts still require two-factor sign-in, one open payout per store, and a per-store lock (double clicks create one payout).

**Delivery proof.** Local-delivery packages get a 6-digit code when they leave with the rider; only the customer sees it (order page and notification). The seller must enter it to mark the package delivered; staff can confirm without it only with a written reason (recorded as an override).

**Seller agreement.** Website → *Seller agreement* publishes numbered versions (HTML, sanitised). Store owners must accept the latest version in a dialog before using Seller Hub; acceptance is kept with time and IP (vendor drawer → KYC & agreement).

**Product reports.** Shoppers can report a listing (counterfeit, prohibited, misleading, unsafe, expired…). Moderation → *Customer reports* groups them per product; staff can take the listing down (sent back to the seller as rejected with the reason) or dismiss.

**Price history.** Every change to a variant's customer price, seller price or MRP is logged by a database trigger (Inventory → History → Price history).

**Batch & expiry.** Variants can carry a batch number and best-before date. A daily job takes expired variants off sale and warns sellers 7 days ahead.

**Late dispatch.** Packages not shipped within `DISPATCH_SLA_HOURS` (default 48) are marked late hourly; sellers are notified and the late-dispatch rate shows in seller performance.

**Integration monitoring.** Failed calls to Razorpay (refunds, amount mismatches, late-payment refunds), Route, RazorpayX, Shiprocket, email and SMS are recorded and shown in System health (last 24 h by service, latest errors). Scheduled jobs can be re-run there.

**Profit.** Razorpay's fee (and its GST) is stored on each captured payment and shown in Transactions, so platform contribution = commission/markup − platform-funded discounts − gateway fees.

**Grievance officer.** Website → Store details: name, email and phone shown in the shop footer (Consumer Protection (E-Commerce) Rules, 2020).

## Request center, seller requests and support

**Request center** (Overview → Request center) counts everything waiting on the team, grouped as Sellers, Catalog, Orders & returns, Money and Support, each linking to the filtered queue. Staff see only the queues their role can open. Items: seller applications, KYC to verify, seller requests, catalog requests, listings to approve, reported listings, orders not accepted, late dispatch, COD risk holds, returns waiting on the seller (48 h+), returns needing a responsibility decision, payouts awaiting approval, open chargebacks, integration failures, and support tickets (open, unassigned, high priority, no reply in 24 h).

**Seller requests** (Seller Hub → Requests; staff: Request center → Seller requests, `requests.manage`). Each request has a number (`VR-…`), status (pending → under review / needs info → approved / rejected / cancelled), a history, up to 5 private documents, and an email + notification on every decision. Approving applies the change where it can:

| Type | What approval does |
|---|---|
| Business details change | Saves the new store name, pickup address, GSTIN or courier pickup location. **A live store can no longer change its name or pickup address directly.** |
| GST rate | Adds the rate to the allowed list (`site_settings.taxRates`). Products can only use listed rates (default 0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28, 40). |
| Attribute value | Appends the value to that category's dropdown attribute |
| Category correction | Moves the product and recalculates commission and the customer price |
| Commission revision | Optional: applies the rate staff enter as the seller's commission rule |
| Suspension appeal | Reinstates the store. A suspended seller can still sign in, sees the reason on every Seller Hub page, and can only appeal or send *Other*. |
| Store closure | Only when there are no open orders, no open returns and a zero balance (shown to the seller and to staff); archives the listings and closes the store |
| Unit, early payout, settlement dispute, other | Handled by staff (e.g. create the payout or post an adjustment in Settlements), then approved with a note |

Only one open request at a time for business details, appeals, closure and early payouts. Team members need the `store.support` store permission (owners and Fulfilment have it).

**Support tickets** (`TK-…`; staff: Support tickets, `support.manage`; Seller Hub → Support; storefront → My profile → Help & support). A customer can open a ticket on its own, about an order, or about one seller's package (*Get help* on the order page). The package's seller then sees the ticket and can reply; other sellers in the same order cannot. Sellers can also open tickets to the marketplace. Staff can reply, add **internal notes** (never shown to the customer or seller), set status and priority, assign a ticket to themselves, decide whether the seller can reply, and **lock** a thread to stop abusive messages. Emails and phone numbers are never exchanged. Complaints and payment tickets start as high priority. A staff reply sets the ticket to *waiting*; a customer reply reopens it. Resolved tickets close after 7 days without a reply. At most 10 open tickets per account.

**Exception handling added with this:**
- **Duplicate payments.** If a second payment is captured for an order that is already paid (two tabs, a retry), it is recorded (`duplicate_payments`) and refunded automatically; staff are notified, and failures are logged in System health.
- **Double-click / retry at checkout.** The storefront sends an `Idempotency-Key` per checkout. Repeating it returns the same order instead of creating a second one.
- **Delivery address change.** Customers can change the address on the order page until any package is shipped (local-delivery pincodes are re-checked). Each seller sees the change in the order history.
- **Order not accepted.** Packages still *pending* after `ORDER_ACCEPT_SLA_HOURS` (default 24) are escalated hourly: the seller gets a reminder and staff a list (Request center → Orders not accepted). COD orders on risk hold are excluded.
- **Barcodes.** Variants can carry an EAN-8, UPC-A, EAN-13 or GTIN-14 barcode, validated with the GS1 check digit.

## Marketplace operations

**Seller KYC** (Vendors → KYC tab; sellers upload in Store profile). Required: PAN card, owner identity proof, bank proof. Optional: GST certificate, address proof, business registration, FSSAI. Files (PDF/JPEG/PNG/WebP, max 8 MB, checked by content) are stored privately in R2 under `private/kyc/…` and streamed only through the API to the uploading owner and staff with `vendors.kyc`, never via the public CDN. Each document is verified or rejected with a reason; the store is marked verified only when all required documents are.

**Inventory** (sellers see their own). Stock levels, low/out-of-stock filters, stock value, days of stock left, and a full movement history. Every stock change (sale, cancellation, unpaid order, return, replacement, listing edit, spreadsheet update, manual adjustment) is logged by a database trigger on `product_variants.stock`; code tags the reason through a transaction-local setting (`tagStockChanges`).

**Local delivery.** A product can be *Local delivery only* (fresh food, ice). Sellers list the pincodes they deliver to (Store profile → Local delivery). At checkout a package containing a local-only item must be inside those pincodes; it skips the Shiprocket check and becomes a *local* package (no courier booking). Riders (marketplace riders or the seller's own) are assigned in **Local delivery**; the customer is notified with the rider's name and phone. Status still moves Shipped → Delivered as usual. The product page pincode check uses the same rule.

**Transactions.** Online payments (captured, failed, not completed, refunded), cash-on-delivery packages delivered but not yet remitted by the courier (tick the packages in the courier's remittance report and record the UTR), and the verified webhook log.

**Reports** (CSV, opens in Excel). Orders, order lines with commission, sellers, customers, products, stock, stock movements, returns, ledger, settlements, payments, COD, commission by seller, newsletter. Date range and seller filter; sellers download only their own rows. Cells that a spreadsheet would run as formulas are neutralised; every export is audit-logged. Also: abandoned carts.

**Website.** Store details (name, support contacts, company name and GSTIN, social links) shown in the shop footer; **maintenance mode** (checkout closed with your message, optional automatic reopen time; browsing continues); announcement bar; information pages (HTML is sanitised; pages with the same address as a built-in page such as `privacy-policy` or `return-policy` replace it once published; the legal drafts are created empty and unpublished); newsletter subscribers. Featured stores are switched on in the vendor drawer.

**System health** (Super Admin). Database and Redis response times, storage/payments/courier/email configuration, last webhook per provider, stuck queues (failed refunds include failed item-cancellation refunds), and **backups**: the last independent backup (size, encrypted or not); flagged when the last run failed or the newest good one is over 36 hours old.

## Backups

Two layers: the database host's own snapshots (Aiven: daily backups and point-in-time recovery, restored from its console), and **independent backups** you control, in case the host account itself is lost or locked.

**Set up (once):**
1. Create a **separate, private** R2 bucket (no public domain or `r2.dev` access), e.g. `mogo-backups`; give the API's R2 token access to it.
2. Generate an encryption key: `openssl rand -base64 32`. **Store a copy outside the server** (password manager). Without it, the backups can't be restored.
3. Set `BACKUP_R2_BUCKET`, `BACKUP_ENCRYPTION_KEY` (and optionally `BACKUP_KEEP_DAILY`, default 14, and `BACKUP_KEEP_MONTHLY`, default 12) on the API.
4. Either set `BACKUP_SCHEDULE=on` (nightly at 02:00 IST inside the API; the Docker image includes `pg_dump` 18; with several API instances only one runs it), or run `node dist/database/backup.js` from the host's cron.
5. Run one now: `bun run backup`. System health shows it.

**What a backup is:** `pg_dump` (custom format, compressed) → AES-256-GCM encryption → SHA-256 → `backups/db/<month>/<date>-<random>.dump.enc` in the backup bucket. Kept: the newest 14, plus the newest of each of the last 12 months. The database password is passed to `pg_dump` through its environment, never on the command line. Each run is recorded in `backup_runs`; failures also appear under integration failures.

**Restore (drill it every quarter):**
1. Create an empty database (Aiven console, or `CREATE DATABASE mogo_restore`).
2. `bun run backup:list` to see backups, then `node dist/database/restore.js latest --target postgresql://…/mogo_restore` (or a specific key). The file's checksum and encryption tag are verified before anything is written; a damaged file or a wrong key restores nothing.
3. Check the restored copy (row counts, recent orders, a seller balance), then point `DATABASE_URL` at it and restart the API.
4. Restoring straight over the live database is refused unless you add `--i-understand-this-overwrites-production`. Prefer steps 1–3.

`BACKUP_TARGET=local` with `BACKUP_DIR` writes to a folder instead (for a server you control; encryption optional there). Tested end to end against PostgreSQL 18: encrypted backup → restore into a new database → every table's row count matched; a tampered file and a wrong key were both rejected without touching the target.

## Notifications: in-app, push, SMS and WhatsApp

- **In-app** (the bell) for every account, as before.
- **Browser push.** Every in-app notification is also sent to the user's browsers that have push turned on (shoppers: My profile → Account → *Notifications on this device*; sellers and staff: Settings → *Notifications on this browser*). Standard Web Push with VAPID keys: generate once with `npx web-push generate-vapid-keys` and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a `mailto:`); with no keys the toggles are hidden. Only the browsers' own push services are accepted as addresses; links in notifications stay on our site; at most 10 browsers per account; subscriptions the browser revoked are removed automatically. Sending never delays or breaks the action that caused it. iPhone: works once the shop is added to the Home Screen (iOS 16.4+).
- **SMS / WhatsApp** order updates through Twilio: `MESSAGING_CHANNEL=sms|whatsapp` with `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`. India SMS needs DLT-registered templates; WhatsApp needs an approved sender (and approved templates for messages outside a 24-hour chat).

## AI & features

**Administration → AI & features** (`settings.manage` to change; `platform.view` can view).

- **Usage & activity.** Every call to the AI provider is logged in `ai_usage_logs`: feature, model, tokens (input, output, cache reads/writes), cost in micro-dollars, latency, outcome (answered, declined, failed, blocked). Prompts and answers are **not** stored. Prices live in `backend/src/modules/ai/ai-governance.ts`; an unknown model is priced at the highest rate so a budget is never under-counted.
- **Switches.** Each AI feature (smart search, assistant, compare, listing writer, review summaries, seller insights, moderation) can be turned off. The storefront reads `/ai/status` (once per page) and hides what is off; search falls back to normal search. Background jobs skip their work.
- **Monthly budget (USD).** When this month's spend reaches it, every AI call is blocked (logged as *blocked*) until the 1st or until the budget is raised.
- **Experimental marketplace features** (reverse marketplace, group buying, AI bargaining, smart cart, reels, nearby sellers): off by default, public at `/features` so the storefront can show a module only when it is switched on. Stored in `site_settings` under `features`.
- **Instructions** (prompt management). Each AI feature shows its built-in instructions read-only; staff add up to 2,000 characters of their own guidance (tone, wording, things to avoid). These are appended after the built-in rules inside a marked block that says they never override them, so the safety rules (no invented specifications, prices or discounts; seller and customer text is data, not instructions) can't be removed. Every save is a new version (`ai_prompt_versions`) with an optional note; History restores any earlier version; saving empty text goes back to the built-in instructions only. Applies to new AI requests within 10 seconds.
- **Recommendations** (analytics). Views and clicks per storefront recommendation surface (product-page shelves, other sellers, AI smart search, assistant suggestions, recently viewed), with click rate, for 7/30/90 days. The storefront sends only the surface and the event type, batched; no user or product is stored (`rec_daily_stats`).

## Duplicate listings

The product review drawer shows **possible duplicates** (`/admin/products/:id/duplicates`): the same barcode anywhere in the catalog (strongest), the same seller listing the same title twice, or a near-identical title (word overlap ≥ 72%, filler words ignored) under the same brand or category. Different sizes ("340 ml" vs "650 ml") never match. Advisory only: several sellers may legitimately sell the same item. Sellers can call `/vendor/products/duplicate-check` while filling the form; they see their own matches and only a *count* of other sellers' listings.

## Same item, several sellers (product groups)

Each seller's listing stays its own product (their price, stock, SKU, photos and fulfilment). When several sellers sell the **same item**, staff group their listings: product drawer → *Possible duplicates* → **Same item** (moderators only; *Remove this listing from the group* undoes it). Rules:

- One listing per seller per group (enforced by a unique index): a seller listing it twice is a duplicate to reject or archive, not a group.
- Grouping merges groups when both sides already belong to one; a group left with one listing is dissolved.
- Shoppers see **Sold by N sellers** on every listing of the item (`/products/:idOrSlug/sellers`): only active listings from approved sellers, ranked by can-buy-now (in stock, not on holiday), then price, then seller rating (fewer than 5 reviews count as neutral), with a *Best price* badge.
- Nothing else changes: orders, commission, payouts and reviews stay per listing, and a listing without a group behaves exactly as before.

## Flash sales

**Marketing → Flash sales** (`coupons.manage` to create; moderators can view and remove entries). A sale has a window (at most 14 days), an address (`/flash-sale?sale=<slug>`) and a **minimum discount**. **Seller Hub → Flash sales**: sellers add their own live variants with a sale price (entered like any listing price; the customer price follows their commission rule) and an optional **quantity** at that price. Joining closes 10 minutes before the end, and an item can't be in two overlapping sales.

How prices change (`backend/src/modules/catalog/flash-sales.ts`, job every minute):

- **Start:** the seller's current price is saved and the sale price applied; customer prices and the listing's "from" price are recomputed by the normal re-pricing. If the seller has meanwhile set a price at or below the sale price, the entry closes instead (*your price was already lower*).
- **End:** at the end time, when staff end or cancel the sale (applied at once), when the seller leaves, when staff remove the entry, or when the sale quantity sells out, the saved price comes back.
- **Locked while live:** a database trigger refuses any change to a live item's seller price or MRP except by this job, on every path (form, bulk sheet). The seller sees why (HTTP 409).
- **Quantity limit:** counted inside the checkout's stock transaction, so it can't be oversold. The checkout that would exceed it fails with a clear message, and the regular price returns within a minute.
- Orders keep the price they were placed at. Reverting the migration puts live items' prices back first.

Storefront: a strip on the home page while a sale is live, and `/flash-sale` with a countdown (server clock) and "% claimed" bars.

## Sponsored products (ads)

**Seller Hub → Sponsored products.** The store owner (`store.payouts`, because it spends earnings) promotes one live listing per campaign with a **maximum cost per click** (₹1–₹500) and a **daily budget** (resets at midnight IST), optionally an end date; campaigns can be paused, resumed or ended. **Marketing → Sponsored products** (staff): every campaign with views, clicks, CTR and spend, ad income totals, and **Stop** with a reason the seller sees.

- **Where ads show:** up to two "Sponsored · Ad" cards above page 1 of a category (including subcategories) or a search (every word in the title or tags). Only live, in-stock listings from approved sellers, with a running campaign that can still afford a click today. Highest bid first; equal bids rotate.
- **Clicks:** each served ad carries a signed token valid for 30 minutes, so clicks can't be forged for other campaigns. A visitor (account, or browser fingerprint when signed out) is charged at most once per campaign per day; the seller's own team is never charged; a click is never charged past the daily budget or above the bid the ad was served at.
- **Billing:** each day's spend is posted the next day (00:30 IST) as a single `advertising` debit on the seller's ledger, deducted from their earnings like any other entry. Posting is idempotent per campaign-day.
- **Finance:** ad spend appears in Profit & expenses as *Sponsored products (ad spend)*, part of net revenue.

## Profit & expenses

**Finance → Profit & expenses.** Staff with `adjustments.manage` record operating expenses (category, amount excluding GST, GST, date, payee, reference); removing one needs a reason and keeps it in the audit log. The profit and loss for any period:

| Line | Source |
|---|---|
| Commission & markup earned | Packages delivered in the period |
| − Platform-funded discounts | Same packages (platform coupons, points) |
| − Payment gateway fees | Captured payments' fee + GST |
| − Seller compensation | Ledger `compensation` (returns that weren't the seller's fault) |
| + Penalties charged to sellers | Ledger `penalty` |
| − Operating expenses | Entered expenses (GST shown separately as input credit) |
| **= Net profit** | |

## Cancelling some items of a package

Before a courier shipment is booked (pending, confirmed, or processing with no shipment), the **customer** (order page → *Cancel items*; pending/confirmed only), the **seller** or **staff** (order drawer → *Cancel items…*) can cancel some units while the rest of the package still ships. Money model (`backend/src/modules/orders/item-cancel.ts`):

- The units leave the order lines: quantity, line total, tax, discount share and commission shrink in proportion, so invoices, courier manifests and later returns see only what is left. `cancelledQuantity` keeps the history.
- The package's subtotal, discounts, tax, commission and seller earning shrink by the same amounts (the result equals pricing the smaller cart). `total` stays what was charged; `cancelledAmount` records what came off. The courier collects `total − cancelledAmount` on cash on delivery, and every sales/COD report uses that net amount.
- Online payments: the seller's share of the Route transfer is reversed first (measured against the *original* transfer, so repeated cancellations never over-reverse), then the customer is refunded for those units. Each cancellation is a row in `item_cancellations` with its own refund status; staff retry a failed one from the order drawer. If the package is later cancelled in full, the remaining refund covers any failed partial refund (marked *superseded*), so nothing is refunded twice.
- Shipping is not refunded while part of the package ships; cancelling every unit is a normal package cancellation (full refund, coupon and points back).

Covered by unit tests (`item-cancel.spec.ts`) and end-to-end tests against a real Postgres (`test/route.e2e-spec.ts`: refund, stock, transfer reversal, ledger at delivery, repeated cancellations, last-unit cancellation, shipped packages, other customers' orders).

## Operational pages

| Area | Available operations |
|---|---|
| Dashboard | Role-specific live metrics, work queues and recent activity |
| Vendors | Search/filter, inspect, approve, reject, suspend, reinstate, commission, balance and protected payout-detail reveal |
| Products | Vendor create/edit/archive/stock, brand (shared marketplace list), MRP/discount per variant, up to 12 linked products; staff review; admin approve/reject; placement flags (Featured, New arrival, Top selling, Best deal); copy shareable link |
| Categories | Hierarchical create, edit, hide/show and safe delete; return window (hours/days), allowed reasons and replacement per category |
| Orders | Search/filter, details, per-vendor fulfilment state, refund retry and shipment booking/tracking |
| Customers | Search, profile/order history and suspend/reactivate |
| Finance | Period summary, ledger, adjustments, payout creation, manual settlement and cancellation |
| Returns | Item-level requests with refund or replacement; responsibility decision, reverse pickup, inspection, seller charges and return fees; courier claims, stock adjustments and cost report; disputes, manual (COD) refunds, credit notes |
| Product questions | Sellers answer shopper questions; staff hide abusive ones |
| Tax | GST invoices per shipped package and credit notes per return (printable); monthly GST register and TCS/TDS reports (Finance → GST & TCS/TDS, Seller Hub → Earnings → Tax & invoices) |
| Coupons | Platform CRUD plus vendor-scoped coupon CRUD; “Show on product pages” makes a code public under Offers |
| Content | Banner and blog CRUD; comment moderation |
| Reviews | Platform moderation and vendor replies |
| Support | Support tickets (customers and sellers), contact-form enquiries and email-suppression management |
| Request center | One overview of every queue; seller requests with approve / ask for info / reject |
| Platform | Staff creation/access, audit log, runtime/integration configuration overview and system health |
| Operations | Inventory, local delivery, transactions & COD, CSV reports, abandoned carts, website settings/pages/newsletter, seller KYC |
| Seller Hub | Application, store profile/bank account, holiday mode, AI listing writer, products, orders, coupons, reviews, earnings and payouts, requests to the marketplace, support tickets |
| Account | Password, MFA, recovery codes, active sessions and sign-out-all |

## Performance conventions

- Every route is lazy-loaded.
- TanStack Query deduplicates requests, caches server data, and invalidates related views after mutations.
- List pages use server pagination and deferred search input.
- Drawers fetch detail records only when opened.
- Heavy editors, forms, charts, and country data stay in route-level chunks.
- API requests share one cookie/CSRF-aware client with refresh-request deduplication.
- Images are rendered from CDN/object-storage URLs and upload validation stays server-side.

## Environment

- `VITE_APP_NAME`: visible application name.
- `VITE_API_BASE_URL`: Nest API including `/api/v1`.
- `VITE_TURNSTILE_SITE_KEY`: optional public Cloudflare Turnstile site key.

The backend must allow the admin origin in `CORS_ORIGINS`, use matching cookie settings, and set `WEB_APP_URL` to the public web application used by password-reset links.
