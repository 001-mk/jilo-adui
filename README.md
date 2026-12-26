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
| `bun run typecheck` | `tsc --noEmit` |
| `bun run lint` | ESLint, zero warnings allowed |
| `bun run build` | Typecheck, then production build to `dist/` |
| `bun run preview` | Serve the production build |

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
