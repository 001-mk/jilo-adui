# Marketplace admin panel

React + Vite + TypeScript admin for the multi-vendor marketplace. It talks to the NestJS API in `../backend`.
One app serves four role workspaces (Super Admin, Admin, Support, Seller Hub); see [MULTIVENDOR_ADMIN.md](MULTIVENDOR_ADMIN.md) for what each can do.

## Run it

```bash
bun install
cp .env.example .env   # or create .env with the variables below
bun run dev            # http://localhost:5173 (must be in the API's CORS_ORIGINS)
```

| Script | What it does |
|---|---|
| `bun run dev` | Dev server on port 5173 |
| `bun run check` | Run lint, regression tests, type checking and a production build |
| `bun test` | Run the tests in `tests/` without starting the API |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run lint` | ESLint, zero warnings allowed |
| `bun run build` | Typecheck, then production build to `dist/` |
| `bun run preview` | Serve the production build |

## Testing the UI

Bun preloads `tests/dom.ts` through `bunfig.toml` so React Testing Library can render components in Happy DOM.
Run `bun test tests/ui.test.tsx` for form and table interactions or `bun test tests/form.test.ts` for asynchronous validation.
These tests run locally without a browser or backend. Use the development server for visual checks and live API testing.

## Seller CSV imports

Download the template from Seller Hub → Bulk tools. Save it as a comma-separated UTF-8 file.
Keep the headers and quote values containing commas. Each row needs a unique SKU.
Prices accept up to two decimal places and Indian or international digit grouping.
For inventory updates, a blank cell preserves the current value and an MRP of zero clears it.
Review up to 2,000 changed SKUs per upload. Product imports accept up to 100 drafts with up to 100 variants each.

## Environment

| Variable | Required | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | yes | API base, e.g. `http://localhost:4000/api/v1` |
| `VITE_APP_NAME` | yes | Name shown in the title bar and sign-in pages |
| `VITE_TURNSTILE_SITE_KEY` | no | Cloudflare Turnstile public key for sign-in / password reset |
| `VITE_STOREFRONT_URL` | no | Public shop URL, used for "view on store" links |

Only public values belong here: every `VITE_*` variable is embedded in the browser bundle.

## Layout

```
src/
  api/          axios client (cookies + CSRF + token refresh), typed endpoint groups
  config/       navigation, route permissions, per-role portal themes
  components/   app shell, navbar, shared pieces (ui.tsx), forms, drawers
  pages/        one lowercase folder per area, all routes lazy-loaded (see routes/Routes.tsx)
  routes/       router definition
  ui/           the UI kit (see below)
  redux/        signed-in user only; server data lives in TanStack Query
  index.css     app shell and page layouts; component styles live in ui/ui.css
```

Adding a page: create it under `src/pages`, add a lazy route in `src/routes/Routes.tsx`, a sidebar entry in
`src/config/navigation.ts`, and its path prefix for the right roles in `src/config/permissions.ts`.
The API is still the real authorisation boundary; the panel only hides what a role cannot use.

## UI kit (`src/ui`)

The panel's own components replaced antd in December 2026 (first-screen JavaScript went from 562 KB to 224 KB gzipped).
Import from `src/ui` (`Button`, `Form`, `Input`, `Select`, `Table`, `Modal`, `Drawer`, `DatePicker`, `message`…). Props
follow the antd names, so antd docs remain a fair guide, but only the props listed in each component's interface exist.

- Popups, dialogs, menus and tooltips use Radix (`radix-ui`) for focus handling, Escape and screen readers.
- `Form` keeps values in the form instance (`Form.useForm()`); `onFinish` receives only fields rendered as `Form.Item`s,
  so unrelated values never reach the API. Rules support `required`, `type`, `min`/`max`/`len`, `pattern`, `validator`.
- Date pickers are native browser inputs that still return dayjs values.
- Colours come from CSS variables: `--ui-accent` is set per portal in `config/portals.ts`.
- The storefront has a copy in `frontend/src/ui` (without `DatePicker`/`QRCode`). Change both copies together.

## Fashion studio

See [Fashion Studio development architecture](FASHION_STUDIO.md) for the seller workflow, catalog format, existing storefront viewer and planned garment processing services.

## Products and local services

Deploy the matching catalog API, storefront and admin builds together. Department filters use the existing listing specs. No database migration or automatic category creation is required.

1. In **Categories**, create any missing categories using the suggested names. Use categories without required variant attributes for services.
2. In **My listings**, choose a department and **Add product** or **Add service**. Providers enter coverage, availability and work samples. Vendors can request a missing category and save a draft.
3. In **Listing approvals**, filter by department, review the listing and publish it. The storefront shows approved listings from approved stores.

Products use the existing cart. Service enquiries use signed-in seller chat. Scheduling and pricing are agreed directly with the provider. A service has one internal zero-price, zero-stock variant for catalog compatibility. It cannot be purchased or converted to a product. Existing products remain buyable and can be assigned a department when edited.

Use `/explore?department=products`, `/explore?department=services` or a department key such as `painting`. Keep the keys in `src/config/departments.ts`, the storefront's `src/lib/departments.ts` and the API's catalog department filters in sync.

## Recently viewed listings and product deal email

Deploy the backend migration `1791960000000-ViewedDealAlerts` with the normal backend migration command (`bun run migration:run` in the backend project) before running the updated API. Configure the existing `WEB_APP_URL`, `RESEND_API_KEY` and `MAIL_FROM_ADDRESS` settings. The scheduled worker skips delivery when mail is disabled.

Signed-in shoppers can manage **Product deal alerts** at `/more/latest-visited`. Email is off by default and requires a verified address. Turning alerts off on that page leaves newsletter preferences unchanged. The unsubscribe link in a marketing email stops both newsletters and deal alerts. Order messages are separate.

Every five minutes, the worker checks up to 50 eligible recipients against their latest 50 views within 90 days. It considers available products from approved sellers, current Best Deals, discounted variants, live flash sales and public coupons for that seller. A shopper gets at most one alert per 24 hours. The same product and price or coupon is suppressed for 90 days. Removing an item from history excludes it from future matching. Service views appear in history, but quote-only listings are excluded from product promotions.
