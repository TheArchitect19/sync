# CLAUDE.md — web-v2 (`@supplysync/web-v2`)

The SupplySync product UI, the only front end (A94). It reads and writes through the SupplySync
REST API (`api/`, default `:8080`). There is no GraphQL and no second backend.

React 19 SPA: Vite 5, TypeScript, TanStack Router, Tailwind v4 (`src/app/styles.css`), Storybook 8.
**Package manager: pnpm, never npm or yarn.** `frontend` is a package in the root pnpm workspace
(`pnpm-workspace.yaml`); the one lock file is the root `pnpm-lock.yaml`. Do not create a
`package-lock.json`. Add dependencies with `pnpm add <pkg>` (or `pnpm add -D <pkg>`) inside `frontend/`.

```bash
pnpm install             # once, from the repo root or this folder
pnpm dev                 # :5175 (strict). From the repo root the same scripts work: pnpm dev / pnpm test / …
pnpm typecheck
pnpm test                # Vitest: src/**/*.test.ts
pnpm build               # tsc + vite build -> dist/
pnpm storybook           # :6006, fixtures only (stories/fixtures/api.ts), never a database
```

The dev / preview server reads `SUPPLYSYNC_API_URL` and `SUPPLYSYNC_API_JWT_SECRET` from the
repository's `.env` (`vite.config.ts`, `loadEnv(..., 'SUPPLYSYNC_')`). An environment variable of the
same name wins. Only `VITE_*` would reach the page; do not add secrets under that prefix.

## How the page talks to the API

- **`server/session.ts`** — a Vite plugin on the dev and preview servers (the SPA has no server of
  its own). `POST /auth/signin` checks `server/users.ts` (local users; more in the git-ignored
  `local/users.json`) and mints an HS256 token into the httpOnly cookie `supplysync_v2_token` (8 h).
  `/api/v1/*` is forwarded to the API's `/v1/*` with that token as Bearer. `/api/act/<id>` is the one
  public door (the e-mailed act link). The page's script never sees the token. A deployment puts an
  OIDC issuer and a proxy with the same contract in front of `dist/`.
- **`src/lib/api.ts`** — the one entry point for HTTP:
  - `useApi<T>(path)` reads in a component (`path` null waits); `useApiOrNull(path, code)` when one
    problem means "none" (`no-draft`);
  - `get` / `getOrNull` outside components;
  - `send(method, path, body)` / `useSend()` for writes: each carries its own `Idempotency-Key`;
  - `ApiProblem` is the API's RFC 9457 error (`code`, `detail`, `errors`); a 401 redirects to
    `/signin?next=…`;
  - `Envelope<T>` / `Page<T>` / `Money` are the answer shapes; `qs()` builds query strings,
    `useDebounced()` waits for typing.
  - `auth.me / signIn / signOut` talk to the local session.
- **`src/lib/types.ts`** — the answer shapes in use.
- **`src/lib/session.tsx`** — `SessionProvider` (in `App.tsx`) and `useSession()`: `who`, `loading`,
  `can(cap)`, `refresh()`. Capabilities = the sign-in's own plus those its roles grant (`GET /v1/me`).
  It also sets the money currency from `/config/currency`.

## Layout

```
server/            session.ts (sign-in + proxy plugin), users.ts (local user store)
src/
  app/             main.tsx, App.tsx (SessionProvider + RouterProvider), router.tsx (every route), styles.css
  lib/             api.ts, session.tsx, types.ts, format.ts, nav.ts, cn.ts; page rules with unit tests
                   (settings, onboarding, people, sources, notify, ledger, ...)
  components/
    ui/            Button, Input / Select / Textarea / Field, Table (THead/TR/TH/TD/TBody), Tabs / Segmented,
                   Dialog, Panel, Badge, Skeleton, patterns (Stat, Meter, Empty, Delta, SectionHeader),
                   data (StatusBadge, Load, Pager, Failed, ProblemNote)
    scm/           StatTile, SectionTitle, CoverageBar, status / risk pills
    shell/         AppShell, sidebar, topbar, tabs bar, theme toggle
    brand/ icons/
  features/<name>/ <Name>Page.tsx (and tabs / parts of that page)
stories/           components, foundations, patterns, pages; fixtures/api.ts
```

Routes are all in `src/app/router.tsx` (one `createRoute` per path under the root `AppShell`).
Navigation is `src/lib/nav.ts`. `README.md` lists every page and the endpoints it reads.

## Rules

- **No computation on the frontend.** Totals, statuses, classifications and defaults come from the
  API. The UI formats (`src/lib/format.ts`: `fmtNum`, `fmtMoney`, `fmtQty`, `fmtPct`, `fmtDate`, …)
  and composes.
- **No date is ever estimated (A22).** A line with no supplier-confirmed date shows *Undated*
  (`NO_DATE_TITLE`). Money absent or unpriced shows as absent, never 0.
- **Every call goes through `src/lib/api.ts`.** No raw `fetch`, no new HTTP client.
- **Gate by capability** with `useSession().can('read:costs' | 'write:actions' | 'write:config' |
  'admin:sources' | 'admin:tenant' | …)`. The API enforces the same capabilities.
- **Statuses are the tenant's own vocabulary**, coloured by name in `src/components/ui/data.tsx`.
- **URL search is state.** Tabs and filters use `validateSearch` on the route (`?tab=`, `?id=`).
- **Reuse `src/components/ui`** for controls and tables before writing a raw element.
- **Show refusals as the API says them** (`ProblemNote`, `ApiProblem.detail`).
- `localStorage` only for per-browser conveniences (theme, remembered export ids), never for the
  token or business data.
- Never put real company data in stories, tests or fixtures; invented data only.
