# CLAUDE.md: SyncOne (product knowledge)

SyncOne is an enterprise ERP for manufacturing companies. This file covers **what** to build: the
product, the modules and sessions, the UI design system, how screens link together, and the build
plan. **How** to write front-end code (stack, folder rules, API access, conventions) is in
[`frontend/CLAUDE.md`](frontend/CLAUDE.md). Read both before touching `frontend/`.

> Visual reference: [`mockups/syncone-ui.html`](mockups/syncone-ui.html). Open it in a browser.
> It is the approved look and behaviour. `mockups/ui-style-comparison.html` is history only.

---

## 1. Context

- **Client today:** a manufacturer running on Excel. They have a drawing / **Bill of Materials (BOM)**
  per **finished good (FG)**, current stock, and customer **demand** (FG, quantity, due date).
- **How the client works (27-Dec-2026):** a small steel fabricator (beams, columns). A customer sends an RFQ;
  the client prices a **quotation**, loads **items** and the **BOM**, and the accepted quote becomes the **demand**.
  **MRP** explodes the BOM and gives what to buy. Planned purchases are released as **purchase orders**; goods are
  received with a **GRN** (an *Inspection required* tick box sends them to **inspection** first, then they are
  available). Material is **transferred** to the shop-floor warehouse. **Cutting orders** (one per raw material per
  FG order: how much of each plate / tube to cut) and the **assembly order** are released and completed; the FG then
  shows in stock. Then **sales and purchase invoices** with GST, payments and receipts, and the ledgers.
- **Scope now:** only what this process needs (§5), plus **overview screens**: one screen per record (item,
  customer, supplier, sales order) with all its stock, orders and documents, and drill-down from every number.
  The full 19-module ERP stays in the code for when the business grows.
- **Current phase: front end only.** No backend and no data model yet. Data comes from an in-browser
  mock layer (see §6) built so a real API can replace it later without touching screens.

## 2. Engineering principles (non-negotiable)

1. **Simple, small and maintainable over clever.** Write the least code that does the job well. No
   speculative abstractions, no extra libraries unless they remove more code than they add.
2. **Config over code.** Most sessions are *configuration* (an entity schema plus a menu entry)
   rendered by a few generic session templates. Write a custom page only when a screen really is
   special (MRP run, planned orders, cockpit, import wizard).
3. **One way to do each thing.** One grid, one dialog, one toast, one API entry point, one registry.
4. **Components stay small** (aim for under ~150 lines). Split by responsibility, not by habit.
5. **Business logic lives behind the API boundary** (today: `src/mock/`), never inside components.
6. **Original work only.** See §11 (IP rules).

---

## 3. UI design system

### 3.1 Feel

Enterprise-grade but easy for a first-time user. It mixes:
- **multi-session work:** several screens open as tabs at once, each keeping its own state;
- **dense, power-user grids:** a filter row under the headers, sortable columns, bulk select;
- **fewest clicks:** a one-click action on each row, and columns that explain the numbers
  (Required / From stock / To order);
- **clean, calm layout:** generous page headers, number tiles and coloured statuses;
- **explanations built in:** a side panel shows *why* a record looks the way it does.

**Density: compact only.** There is no density toggle. Rows are about 30 px tall and the base
font is 13 px.

### 3.2 Design tokens (Tailwind v4 `@theme` in `src/app/styles.css`)

| Token | Value | Use |
|---|---|---|
| `bg` | `#f3f5f8` | app background, tab strip, status bar |
| `surface` | `#ffffff` | page, cards, grid |
| `ink` | `#1b2333` | primary text |
| `muted` | `#5d6779` | secondary text, grid headers |
| `faint` | `#8b94a5` | hints, timestamps |
| `line` / `line2` | `#e3e7ee` / `#eef1f5` | borders / inner row lines |
| `accent` / `accent-soft` | `#3355d6` / `#eaf0ff` | primary actions, active tab, selection |
| `rail` / `rail-ink` | `#121a2b` / `#b9c2d3` | left module rail |
| `ok` / `ok-soft` | `#167a4a` / `#e3f5ec` | released, done, valid |
| `warn` / `warn-soft` | `#9a5800` / `#fff3e0` | open, attention, out-of-date |
| `bad` / `bad-soft` | `#c2312b` / `#fde8e7` | late, error, exception |
| `info` / `info-soft` | `#2a62c9` / `#e7effd` | planned, informational |

- Font: **Inter** (fallback system-ui). Page title 21 px / 650. Card title 15 px. Grid header 12 px / 600.
- Radius: controls 8 px, cards 12 px, tags fully rounded. Shadows only on dialogs, toasts and menus.
- Brand mark: rounded square with a blue→teal gradient (`#3355d6 → #18a0b4`) and an open ring. Name: **SyncOne**.
- Icons: `lucide-react` (generic ISC-licensed set). Never copy another ERP's icons.
- Dates: `dd-Mon-yyyy` (e.g. `15-Jan-2027`). Locale `en-IN`. Currency comes from config (default INR).

### 3.3 App shell (always visible)

```
┌ Top bar ─────────────────────────────────────────────────────────────────────────┐
│ ☰  [mark] SyncOne ERP   Plant 1000 ▾   [🔍 Search or jump to…  Ctrl K]   🔔³  HR │
├────────┬─────────────────────────────────────────────────────────────────────────┤
│ Module │ Session tabs:  [Cockpit ×] [Bill of Materials ×] [Planned Orders 13 ×] + Open
│ rail   ├─────────────────────────────────────────────────────────────────────────┤
│        │                                                                         │
│ ★ Fav  │                     Active session (page)                               │
│ Recent │                                                                         │
│ ─────  │                                                                         │
│ Modules├─────────────────────────────────────────────────────────────────────────┤
│ …      │ Status bar: ● Online · Plant 1000 · Plan MAIN · Last MRP … · 3 sessions · Ctrl K │
└────────┴─────────────────────────────────────────────────────────────────────────┘
```

- **Top bar:** menu collapse, brand, plant/company switcher, global search (opens the command
  palette), notifications bell (count = open exceptions), user avatar menu (profile, Options, sign out).
- **Module rail (left, dark):** Favorites at the top, then the modules (§5) as a **folding tree inside
  the rail**: *Module → Group → Session*. The arrow on a module folds/unfolds its groups; the arrow on
  a group folds/unfolds its sessions (groups start unfolded). There is no side panel or flyout. The
  module of the active session unfolds automatically, and fold state is remembered per browser.
  Unbuilt sessions show their phase (`P5`). A star on any session adds it to Favorites. The rail
  collapses to icons only; clicking an icon expands it again.
- **Session tabs:** every opened session is a tab (icon, title, optional count badge, close ×).
  Opening a session that is already open focuses its tab. A detail record opens its own tab
  (`Item FG-1001`). Tabs keep their state while hidden, so open tabs stay mounted. Limit: 12 tabs;
  past that, the oldest inactive tab closes. The list of open tabs is remembered per browser.
- **Status bar:** connection, plant, plan, last MRP run (with "out of date"), open session count,
  shortcut hint.
- **Command palette (Ctrl/⌘ K):** searches sessions, actions ("Run MRP", "Upload BOM") and
  records (items, orders). Enter opens the first match, Esc closes.

### 3.4 Page anatomy (inside a session)

1. **Page header:** title, one-line subtitle (context such as run id or record status) and actions on
   the right: at most **one primary** button plus secondary buttons, then an `Actions ▾` menu
   (process actions) and a `Related ▾` menu (jump to linked sessions).
2. **Out-of-date banner** (warn colour) when inputs changed after a calculation, with a button to re-run.
3. **Card** holding:
   - **Toolbar:** search box, **quick-filter chips with counts** (`All 13`, `Make 4`, `Buy 9`,
     `Exceptions 1` in red), and a hint on the right.
   - **Bulk bar:** replaces the toolbar while rows are selected: `3 selected · [Release 3] ·
     Reschedule · Export · Clear selection` (accent-soft background).
   - **Data grid** (see §3.5).
   - **Footer:** `n of N records` plus a hint.
4. **Side panel** (340 px, right) for the focused row: what it is, a status tag, a **"Why?" calculation**,
   a timeline, **what it is for** (pegging / links) and the main action. When no row is selected it
   shows an empty hint telling the user what will appear. It is hidden below 1150 px wide.

### 3.5 Data grid (one component: `DataGrid`)

- Sticky header. **Click a header to sort** (↑/↓). A **filter row** under the headers has one small
  input per column, and filters combine with AND.
- Optional checkbox column with select-all (only rows that can be acted on).
- **Click a row to focus it** (accent left bar), which fills the side panel or opens the detail.
- Two-line item cell: **code** in bold with the description below.
- Numbers right-aligned, units in faint small text (`40 EA`).
- Row action button in the last column (`Release`). Released or closed rows are dimmed.
- Link cells (another entity's key) are clickable and open that record in a new tab.
- Empty state: a sentence explaining why it is empty plus the action that fills it.
- Columns are defined by the entity schema (§6.2). The grid never knows business rules.

### 3.6 Other patterns

- **Tags / statuses:** coloured pills by meaning: `info` Planned/Draft, `warn` Open/Pending,
  `ok` Released/Done/Valid, `bad` Late/Blocked/Error, `neutral` Make/Buy and other types.
- **Home dashboard** (`features/home/dashboard.tsx`, numbers from `demo/home.ts`): an **8-step process strip**
  (Quotation → Sales order → Run MRP → Release → Buy & receive → Make → Invoice & ship → Paid). Each step shows ✓ done /
  **NEXT STEP** (accent ring) / to-do. Below it are 8 KPI tiles (click → the session), "Needs your attention" (MRP out
  of date, late starts, blocked purchase invoices, overdue customer invoices, approvals and inspections pending, orders
  ready to invoice) and "Recent activity". Every module dashboard follows this shape.
- **Process run (worksheet):** parameters form, a big primary button, an animated phase list
  (✓ / spinner / grey), a result summary, a "Review …" button, and run history.
- **Import wizard:** drop zone (xlsx/csv), expected columns, "Use sample file" and "Download
  template", then a preview grid with a check per row and an `Import N lines` button.
- **Dialogs:** centred, 660 px wide, header / body / footer, Esc and backdrop close.
- **Toasts:** dark, bottom centre, about 3 s, one sentence saying what happened and where to see it.
- **Guidance over training:** every empty state, banner and side panel tells the user the next step.

---

## 4. Navigation and linking model

- **Session** = one screen that opens in a tab. Identified by `sessionId = <module>.<slug>`
  (for example `planning.planned-orders`, `mfg.bom`, `sales.orders`). The ids are readable words;
  never use numeric codes that imitate another product.
- **Session templates** (`type`), so most screens need no custom code:

  | type | What it renders | Example |
  |---|---|---|
  | `list` | `ListSession`: header, chips, grid, bulk bar, side panel or open detail | Sales Orders |
  | `detail` | `DetailSession`: record header (key fields + status), tabs of fields and sub-grids, Actions / Related | Sales Order SO-26-00012 |
  | `dashboard` | `DashboardSession`: process strip, KPI tiles, attention list, activity | Planning Cockpit |
  | `process` | custom component (run a calculation or a wizard) | MRP Run, Data Import |
  | `settings` | `SettingsSession`: grouped form | Planning Parameters, Options |
  | `placeholder` | `PlaceholderSession`: title, purpose, planned fields, "coming in phase N" | any session not built yet |

- **Every menu entry works from day one.** Unbuilt sessions are `placeholder`, so the whole ERP is
  navigable while it is being built.
- **Linking:** an entity field of type `link` (for example `item`, `customer`, `supplier`) renders as a
  link that opens that record's detail session. Each entity declares `related` sessions (opened with
  a filter, for example Item → *Where used*, *Stock*, *Planned orders*, *Purchase orders*). Detail
  pages list them under `Related ▾`.
- **URL = active session.** Route `/s/$sessionId?id=&tab=&q=` (TanStack Router `validateSearch`).
  This single dynamic route replaces one route per session (there will be 150+ sessions). Home is
  `/` and shows the user's start session (default: Home › Dashboard).

### Cross-module flows (what "everything is linked" means)

- **Plan-to-produce:** Demand → MRP run → Planned production order → *release* → Production order →
  Material issue (warehouse) → Operation reporting → Completion → Final inspection (quality) → Stock.
- **Procure-to-pay:** MRP planned purchase / Requisition → *release* → Purchase order → Goods receipt
  (warehouse) → Incoming inspection (quality) → Purchase invoice (3-way match: PO / receipt / invoice)
  → Payment (AP) → General ledger.
- **Order-to-cash:** Lead → Opportunity (CRM) → Quotation → Sales order → Demand for planning →
  Pick & ship (warehouse) → Freight load → Sales invoice → Receipt (AR) → General ledger.
- **Service:** Installed base → Service order → Parts from warehouse → Service invoice.
- **Project:** Project → WBS tasks → Project demand / purchases / timesheets → Project costs → Invoicing.

---

## 5. Module catalog (menu = Module → Group → Session)

The menu (`src/modules/index.ts`) has only what the client uses today. Legend: **L** list (+ its detail record),
**B** dashboard, **P** process / custom page, **S** settings; *(n)* = placeholder until build step n (§8).

| # | Module (id) | Groups → sessions |
|---|---|---|
| 1 | **Home** (`home`) | *Overview:* Dashboard B (process strip RFQ → invoice, KPI tiles, needs attention) |
| 2 | **Sales** (`sales`) | *Orders:* Quotations L (costed: material from the MRP layout / nesting engine × supplier price, fabrication per kg, overhead, margin), Sales Orders L · *Customers:* Customers L |
| 3 | **Items & Engineering** (`master`) | *Items:* Items L (overview screen), Item Groups *(2)* · *Engineering:* Bills of Material P |
| 4 | **Planning** (`planning`) | *MRP:* MRP Run P, Planned Orders P (demand = open sales orders) |
| 5 | **Purchasing** (`proc`) | *Buying:* Purchase Requisitions L (non-MRP buys), Purchase Orders L, Purchase Returns L · *Suppliers:* Suppliers L, Supplier Prices L |
| 6 | **Warehouse** (`wh`) | *Inbound:* Goods Receipts L, Inspections *(3)* · *Stock:* Stock On Hand L, Transfers L, Stock Movements *(3)* · *Setup:* Warehouses L (Main Store, Shop Floor, FG Store) |
| 7 | **Production** (`mfg`) | *Production:* Production Orders L (cutting + assembly) |
| 8 | **Invoicing** (`inv`) | *Sales:* Sales Invoices L · *Purchase:* Purchase Invoices L (checked against PO price and GRN qty) · *Setup:* GST Tax Codes L, Payment Terms L |
| 9 | **Finance** (`fin`) | *General Ledger:* Chart of Accounts L, Journal Entries L, Trial Balance L · *Payables:* Supplier Ledger L, Payments L · *Receivables:* Customer Ledger L, Receipts L |
| 10 | **Administration** (`admin`) | *Approvals:* Approval Rules L, Approval Requests L · *Security:* Users L, Roles L · *Data:* Data Import P · *Personal:* Preferences S |

**For later (not in the menu, kept in `src/modules/full-erp.ts`):** CRM, Project, Freight, Service, Quality beyond
incoming inspection (NCR, CAPA, calibration), the rest of Financials (bank, fixed assets, costing, close),
Localization beyond GST on invoices (e-invoice, e-way bill, GST returns), Process monitor, Rules beyond approvals,
Common, Tools beyond users / roles / import, routings, work centers, capacity, forecast, MPS, supplier RFQs,
shipments and the module dashboards. Do not show them to the client unless the user asks.

Released planned orders become rows in *Production Orders* and *Purchase Orders*; there is no separate
"released orders" session.

---

## 6. Front-end architecture (how the sessions are built)

Stack and coding rules: see `frontend/CLAUDE.md` (React 19, Vite, TypeScript, TanStack Router,
Tailwind v4).

**Package manager: pnpm only (never npm or yarn).** The repo root is a pnpm workspace
(`pnpm-workspace.yaml`, packages: `frontend`) with one lock file, the root `pnpm-lock.yaml`. Run
`pnpm install` once, then `pnpm dev | build | typecheck | test` from the root or from `frontend/`.
Add packages with `pnpm add` inside the package folder. Never commit a `package-lock.json` or `yarn.lock`.

SyncOne-specific structure:

```
frontend/
  db/demo.sql   demo tables + seed + read views (create with `pnpm db:setup`)
  server/       demo-db.ts (Vite plugin: GET /api/rows/<table>, read-only), setup-db.mjs (runs db/demo.sql)
  src/
    app/          main.tsx, App.tsx, router.tsx (/ and /s/$sessionId), styles.css (tokens §3.2)
    lib/          api.ts (single data entry point), db.ts (fetch /api/rows), format.ts, cn.ts, settings.ts,
                  workspace.ts (open tabs, favorites, recents, rail size), registry.ts (sessionId → definition)
    modules/      define.ts (types + defineModule helper), index.ts (the menu, §5), full-erp.ts (19-module catalog for later)
    entities/     index.ts: per entity the source table/view and the fields to show (config only)
    dashboards/   index.ts: module dashboards (steps, KPI tiles, attention) by session id (config only)
    settings/     index.ts: settings forms by session id (config only); values in lib/settings.ts (browser)
    components/
      ui/         button.tsx, tag.tsx, page.tsx (PageHeader, Empty), data-grid.tsx; Dialog, Toast, Menu… when needed
      shell/      app-shell, top-bar, module-rail, menu-flyout, session-tabs, status-bar, command-palette
    sessions/     session-view.tsx (type → page), list, detail, dashboard, settings and placeholder sessions
    features/     custom sessions (type 'custom'), registered in features/index.ts:
                  home/ (dashboard), planning/ (mrp-run, planned-orders + order-panel, parts), mfg/ (bom), tools/ (data-import)
    demo/         MRP demo module: mrp.ts, import.ts, planning.ts (+ *.test.ts)
```

Files are kebab-case, named exports, no semicolons, `@/` imports (as in `frontend/CLAUDE.md`'s sibling
project). Recent sessions appear in the command palette (empty query), not in the rail.

### 6.1 Session and module definitions

```ts
type SessionType = 'list' | 'detail' | 'dashboard' | 'process' | 'settings' | 'placeholder';

interface SessionDef {
  id: string;              // 'planning.planned-orders'
  title: string;           // 'Planned Orders'
  type: SessionType;
  entity?: string;         // list/detail: entity id from src/entities
  component?: React.LazyExoticComponent<React.FC>; // process/custom pages only
  purpose?: string;        // one line, shown in menu tooltip and placeholder page
  phase?: number;          // build phase; placeholder until then
}
interface ModuleDef { id: string; title: string; icon: LucideIcon; groups: { title: string; sessions: SessionDef[] }[] }
```

`registry.ts` flattens all modules into a `Map<sessionId, SessionDef>`. The router, menu flyout,
command palette and favorites all read from it. Adding a session = adding one line to a module file.

### 6.2 Entity schema (drives grid, forms, filters, links)

```ts
interface FieldDef {
  key: string; label: string;
  type: 'text' | 'number' | 'qty' | 'money' | 'date' | 'status' | 'enum' | 'link';
  link?: string;           // entity id when type = 'link'
  list?: boolean;          // show as grid column
  width?: number; align?: 'right';
}
interface EntityDef {
  id: string; title: string; plural: string; key: string;   // key field, e.g. 'code' | 'no'
  path: string;                                              // mock API path, e.g. '/sales/orders'
  fields: FieldDef[];
  chips?: { id: string; label: string; filter: Record<string, unknown> }[];
  tabs?: { title: string; fields?: string[]; lines?: string }[];   // detail layout; lines = child entity
  sections?: { title: string; fields: string[] }[];   // General tab in titled groups
  tiles?: { label: string; lines: string; sum?: string; unit?: string; where?: Record<string, string[]> }[];
                           // overview numbers: count / sum of one tab's rows; a click opens that tab
  actions?: { id: string; label: string; primary?: boolean; bulk?: boolean }[]; // calls api send()
  related?: { label: string; session: string; filter: Record<string, string> }[]; // '$key' = this record
}
```

### 6.3 Data access (demo tables in Postgres now, API later)

- **Demo data lives in a Postgres database (Supabase)** as simple tables plus read views created by
  `frontend/db/demo.sql`. Run `pnpm db:setup` once (safe to re-run). These tables are **not** the
  product data model: they exist only so the UI shows real rows.
- **Connection string, server side only:** `SYNCONE_DATABASE_URL` in `frontend/.env.local`
  (git-ignored; template `.env.example`). The dev / preview server plugin `server/demo-db.ts` uses it
  to serve `GET /api/rows/<table>?order=<col>` from an allow-list, in read-only transactions. The
  browser never sees the connection string. Never put it (or any secret) under a `VITE_*` name.
- **Deploy (Vercel):** root directory `frontend`, preset Vite, env var `SYNCONE_DATABASE_URL`. The handler is
  `frontend/api/rows/[table].ts`: a serverless function on Vercel, and the dev server calls the same file.
  `frontend/vercel.json` sends every other path to `index.html`.
- Joins happen in SQL views (`v_bom_lines`, `v_stock`, `v_demand`) so components only format.
  View/table column names are the entity field keys, so there is no mapping layer.
- Components call only `src/lib/api.ts` (`useApi<T>(table, orderBy)`). Replacing `/api/rows` with the
  real REST API later must not change any component.
- **MRP demo = small front-end module `src/demo/`** (decided with the user): `mrp.ts` (pure engine),
  `import.ts` (upload formats + row checks), `planning.ts` (store: loads items / BOM / stock / demand
  from the database once, then uploads, MRP runs and releases live in the browser; a refresh starts over).
  `api.ts` serves the planning lists (`items`, `v_bom_lines`, `v_stock`, `v_demand`, `v_quotations`, `quotation_lines`,
  `v_sales_orders`, `sales_order_lines`, `production_orders`, `production_order_lines`, `purchase_orders`,
  `purchase_order_lines`, …: `PLANNING_SOURCES`) from that store. Nothing is written to the database.
  **Demand = the lines of Confirmed sales orders** (`demandOf`), one demand per line, id = the sales order number.
  **Quotation costing** (`demo/costing.ts`, pure): material = the whole standard pieces MRP buys for the quoted
  quantity from zero stock × the cheapest supplier price; finished weight = each part's Actual material × the standard
  piece weight per mm² / mm; fabrication = weight × rate per kg; overhead % on material + fabrication; margin % on cost;
  price per unit = (cost + margin) ÷ qty. A missing price, size or weight leaves the money absent and says why. A new
  quotation takes the rates of the latest costed one; its costing is saved as quoted. *Accept* (asks due date and
  customer reference) makes a Confirmed sales order.
  **Invoicing** (`demo/invoices.ts`, pure; actions in `planning.ts`): GST = CGST + SGST (half the rate each) when the
  party's state is the company's (`company` row, Karnataka), otherwise IGST; the rate comes from the item's GST tax code
  (items carry `hsn` and `tax_code`); each tax is rounded to paise. Due date = invoice date + the party's payment terms
  days. *Invoice and ship* on a Confirmed sales order invoices the whole order and takes the goods out of the FG Store
  (the invoice goes with the delivery; there is no separate shipping step), the order becomes Shipped and stops being
  demand. *Enter supplier invoice* on a received purchase order (supplier invoice no, pieces and price per material,
  defaulting to accepted pieces and PO price) is matched three ways: invoiced pieces vs pieces accepted at the GRN
  (received minus rejected in inspection) and price vs PO price; a difference makes it *Blocked* until *Release for
  payment*. One invoice per order.
  **Finance** (`demo/ledger.ts`, pure): journal entries are *worked out* from the documents, never stored, so the books
  always agree with them (`JE-<document no>`). Sales invoice Dr receivables / Cr sales + output CGST / SGST / IGST;
  purchase invoice Dr purchases + input GST / Cr payables; receipt Dr bank / Cr receivables; payment Dr payables /
  Cr bank. The account of each posting comes from the chart of accounts by `role` (data). *Record receipt* on a sales
  invoice and *Pay* on a purchase invoice (not while Blocked) record money against one invoice, at most what is open
  and not dated before the invoice; the invoice shows Open / Part paid / Paid. Customer and supplier ledgers: invoiced,
  received / paid, balance and ageing by days past the due date (not due, 1–30, 31–60, 61–90, over 90) as of today,
  with entries and a running balance. Trial balance: per account debits, credits and balance; the Total row says
  Balanced when debit balances = credit balances.
  **Approvals** (`demo/approvals.ts`, pure `ruleFor`): an active rule sends a document above its amount to a role; the
  highest limit exceeded decides, and a document with no amount takes the strictest rule. *Release* makes each new
  purchase order *Awaiting approval* when a rule applies and opens an approval request (`AR-26-00001`); it cannot be
  received or printed, but MRP counts it as supply. *Approve* releases it; *Reject* sends its lines back to Planned (no
  number). There is no sign-in yet, so the decider is chosen from the users with the rule's role (checked).
  **Sales order overview** (config only): tiles (open / completed production, invoiced, still to collect, quoted and
  actual margin) and tabs for the whole chain: lines, quotation, demand, production orders (found by following the
  planned orders' pegs to the order, `salesOrderOf`), sales invoices and **Quoted vs actual** (`demo/order-cost.ts`):
  material quoted (whole pieces for the quoted quantity) vs issued to the order's completed cutting orders at the price
  paid (last supplier invoice, else PO, else cheapest price), fabrication at the quoted rate on the actual weight,
  overhead %, cost, revenue (quoted vs invoiced) and margin.
  Tests: `pnpm test` (Vitest) covers engine, checks and store.
- **Business rules never live in components.** They belong in `src/demo/` now and the real API later.
- `can(capability)` is added with the first gated action (returns `true` until auth exists).

### 6.4 MRP engine (`demo/mrp.ts` + `demo/nesting.ts`, unit tested)

Built from the client's BOM template (steel fabrication: beams and columns from plates and tubes). All sizes in mm.
No number is hard-coded: standard sizes, cut allowance, stock, suppliers, prices and lead times are data.
**Only whole standard pieces are bought** (never a cut piece) and **no wastage % is added**: what is left over goes to
stock, and the client sends it back to the supplier with a purchase return (step 10).

1. Sort demand by due date. Per demand: production qty = demand − FG stock.
2. **Assembly orders, one per BOM level, each with its cutting orders.** A BOM row with a raw material (`Parts`) is
   a part cut from it; a row without one is a sub-assembly that gets its own assembly order one level down, due when
   its parent starts. Sub-assemblies are listed (and made) before their parent. Per assembly order, **one cutting
   order per raw material** holds that material's parts (pieces to cut, Actual, whole sheets / bars by the same
   layout / nesting as purchases), due when the assembly starts (cutting lead time 0 days for now). Cutting orders are
   listed before their assembly; releasing an assembly releases its cutting orders. The assembly's lines are its parts
   and sub-assemblies in pieces.
3. **Cutting order lines** (client sheet *Planned Production Order*): per part, `pieces = qty × order qty`,
   minus already-cut parts in stock; `landed per FG = (length + cut allowance) × qty × (width + cut allowance)`
   (no width for a tube); `net per FG = landed` (the BOM's Wastage column is read but not used); **Actual** = net per FG × pieces still to cut.
   *Estimate* and *Scrap* stay empty until processing is built.
4. **Raw material** is totalled per material over all production orders, then stock is used first. Width empty
   or 1 = tube / section (by length, stock in mm); otherwise plate (by sheet, stock in mm²). Thickness only
   identifies the material; it is never converted.
5. **Plates (by sheet layout, 0 mm gap):** each part is laid out on the standard sheet in a straight grid of whole
   pieces, both ways round, the better one wins (`across × down = per sheet`). Sheets per part = pieces ÷ per sheet;
   the sheets of all parts of one material are added (part-filled last sheets share sheets), stock (mm²) counts as
   part sheets, and the total is **rounded up** to whole sheets. The leftover area goes to stock.
6. **Tubes (by length): nesting.** The real pieces (length + cut allowance) are packed longest first into
   standard bars (stock bars first). Only whole bars are bought; the offcut is shown and goes to stock.
7. **Purchases:** one planned purchase per material, needed when the first cutting order using it starts,
   ordered `supplier lead time` earlier from the cheapest supplier price. **Release** makes one purchase order
   per supplier (`PO-26-00001`), a line per standard size. Price is per standard piece. Weight shows once the item has a standard piece weight.
8. Released orders count as supply on the next run (cutting: its parts; assembly: its item) and what they still use
   as demand (cutting: its material; assembly: its parts), so new demand does not take their parts; a re-run replaces
   only unreleased planned orders. Any upload after a run sets **out-of-date**. Receiving a PO adds its mm² / mm to
   stock; completing a cutting order issues its Actual material and adds the cut parts (shop floor); completing an
   assembly order issues its parts and sub-assemblies and adds the made item (a finished good to the FG Store).
   **Stock status** (`demo/stock.ts`): *Available*, *In inspection*, *Rejected*. A GRN with *Inspection required* puts
   the material In inspection and opens one inspection per material (counted in standard pieces); the result moves
   accepted pieces to Available and rejected ones to Rejected, with a purchase return (*Rejected in inspection*) to the
   supplier. Production and leftover returns use only Available stock; MRP counts In inspection as incoming supply
   (so a re-run does not buy it again) and ignores Rejected. Every stock change is logged (Stock Movements).
   **Warehouses** (`demo/warehouses.ts`) have a *use*: Receiving (Main Store: goods receipts), Production (Shop Floor:
   the only place production takes material from), Finished goods (FG Store: a made item no BOM uses). The seed adds
   these to the database's warehouses. *Transfer material* on a production order moves what it still needs from the
   store to the shop floor, raw material as whole sheets / bars (same layout / nesting as MRP); transfers post at once.
9. The purchase order prints as a document (browser "Save as PDF", `demo/po-document.ts`).
10. **Purchase return** (`RT-26-00001`): *Return leftover* on a received PO makes a return to the same supplier,
    per material = stock not needed by released (not completed) production orders, at most what that PO delivered,
    valued pro rata of the standard-piece price. *Send back* takes it out of stock. Session `proc.purchase-returns`.

Planned dates are the planning engine's output, so they are not "estimated" dates in the
`frontend/CLAUDE.md` sense. Label them *Order by*, *Start* and *Needed by*.

### 6.5 Import formats (Excel / CSV via SheetJS)

| File | Columns |
|---|---|
| BOM | FG · FG desc · Level · Item no · Section/desc · Parts · Thickness · Width · Length in mm · Qty · Wastage · Std length · Std width · Std thickness · Cut allowance · Lead time (days) |
| Demand | Demand ID · Customer · FG Code · Quantity · Due date (each Demand ID becomes a Confirmed sales order with that customer reference; an open order with the same reference is updated) |
| Stock | Item · Warehouse · On hand (pieces; mm² for plates; mm for tubes) |

The header row is found automatically (title rows above it are skipped), so the client's own template uploads
as is. A row's parent is the nearest row above it with one level less. Validation per row: missing level / item
/ qty, missing standard size, a piece that does not fit the standard size, two standard
sizes for one material, a sub-assembly with no rows below it, loops. Import is blocked while errors exist.

---

## 7. Demo seed data (keep consistent everywhere)

- The client's BOM template: `SR130` Beam (Make, LT 5) = 7 parts at level 1: `a2295` (tube TSR200x100x4.0,
  3825 mm × 1), `a2450` (tube, 242 × 2), `pl2938` (pl12, 207 × 250 × 1), `pl2939` (pl12, 135 × 207 × 1), `pl2940`
  (pl10, 54 × 135 × 1), `pl2941` (pl12, 120 × 207 × 1), `pl2943` (pl8, 207 × 250 × 2). The sheet shows Wastage 10% on plates; it is not used.
- Standard sizes (client, 19-Dec-2026; per item later): plates 3000 × 1250 for pl8 / pl10 / pl12, tube 12000 mm (test value).
  Test suppliers: S-2001 plates (lead 10), S-2002 tube (lead 7). Stock 0. Customer C-1001 Apex Controls.
  Standard piece weights (test, steel 7850 kg/m³): pl12 353.25, pl10 294.375, pl8 235.5, tube 220 kg (18.34 kg/m).
  Quotation rates (seed): fabrication 25 per kg, overhead 12 %, margin 18 %.
  Company SyncOne Demo Fabricators, Karnataka. GST tax codes GST18 / 12 / 5 / 0; SR130 HSN 7308, plates 7208, tube 7306,
  all GST18. Payment terms Immediate, Net 30 / 45 / 60. Apex Controls (Karnataka) = CGST + SGST; the test suppliers
  (Maharashtra, Chhattisgarh) = IGST.
  Chart of accounts: 1100 Bank, 1200 Trade receivables, 1410 / 1420 / 1430 Input CGST / SGST / IGST, 2100 Trade
  payables, 2210 / 2220 / 2230 Output CGST / SGST / IGST, 3000 Capital, 4000 Sales, 5000 Purchases.
  Roles ADMIN, DIRECTOR, PURCHASE, PLANNER, STORES; users U-01…U-05 (invented). Approval rules: purchase order above
  5,00,000 → Purchase manager, above 25,00,000 → Director. SR130 × 500: plates PO 9,96,500 (Purchase manager), tube PO
  39,45,800 (Director): both wait.
  Warehouses: WH-MAIN Main Store (receiving), WH-SHOP Shop Floor (production), WH-FG FG Store (finished goods).
- Demand: sales order `SO-26-00012` (customer reference `DEM-001`, from quotation QT-26-00031) Apex Controls, SR130 × 500,
  due 15-Feb-2027, the only Confirmed order (SO-26-00008 and SO-26-00013 are Shipped). Costed at the seed rates:
  material 4,942,300 (181 bars + 15 + 1 + 14 sheets), 95.918 kg per beam.
- Expected MRP result: 1 assembly order (500) + 4 cutting orders (tube 181 bars, pl12 15, pl10 1, pl8 14 sheets) and 4 purchases: pl12 15 × 3000×1250 (14.07 needed: pl2938 72 /
  pl2939 132 / pl2941 150 per sheet), pl8 14 (13.89: 72 per sheet), pl10 1 (0.99: 506 per sheet), tube 181 × 12000
  (offcut 17,500 mm). `mrp.test.ts` checks this. The client's own layout with a 3 mm gap gives 17 pl12 by the same method.
- Customers, suppliers and every other name are invented. Never use real company data.

---

## 8. Build phases

Earlier phases (done): 0 scaffold, 1 shell, 2 building blocks, 3 MRP MVP, 4 config-driven sales / procurement /
warehousing lists. The current plan (27-Dec-2026) numbers its steps 1–10; placeholders show their step as the phase.
Each step ends runnable (`pnpm dev`), type-checked, tested, and reviewed by the user before the next one starts.

| Step | Scope | Done when |
|---|---|---|
| **1. Lean menu** | The 10 modules of §5, demo mode removed, full catalog moved to `full-erp.ts` | Menu shows only §5; every entry opens |
| **2. Overview screens** | Item overview (tiles: stock by status, demand, planned, POs, production orders; tabs; drill-down), then Customer and Supplier; Item Groups | Any number on an overview opens the records behind it |
| **3. GRN + inspection** | *Inspection required* on a GRN; stock status In inspection / Available / Rejected; Inspections (accept / reject pieces, rejected → purchase return); Stock Movements | Only accepted stock is usable by production; MRP counts stock in inspection as incoming |
| **4. Transfers + shop floor** | Main Store → Shop Floor transfers; production takes material only from the Shop Floor | A production order cannot complete without shop-floor stock |
| **5. Cutting + assembly orders** | One cutting order per raw material per FG order (parts and pieces, sheets / bars), due when the assembly starts; completing cutting adds cut parts, assembly adds the FG to the FG Store | SR130 × 500 = 1 assembly + 4 cutting orders |
| **6. Quotation → Sales order → demand** | Costed quotation, *Accept* makes a sales order, MRP plans open sales orders | Customer Demand session removed |
| **7. Invoicing** | Sales invoice (GST: CGST + SGST same state, IGST otherwise, by HSN / tax code), purchase invoice checked against PO and GRN, GST tax codes, payment terms | Both invoices post correct GST |
| **8. Finance** | Automatic journal entries from invoices / payments / receipts, chart of accounts, supplier and customer ledgers with ageing, trial balance | Trial balance balances |
| **9. Administration** | Approval rules (PO release above an amount → role) and requests, users, roles | A PO over the limit waits for approval |
| **10. Home dashboard + Sales Order overview** | Process strip, KPIs, attention list; sales order chain quote → invoice with quoted vs actual cost; polish | Client walkthrough ready |

The backend and the real data model are out of scope until the client approves the front end (§10).

---

## 9. Glossary

**FG** finished good · **SA** sub-assembly · **RM** raw material · **BOM** bill of materials (parent →
components with qty per) · **MRP** material requirements planning · **Gross requirement** quantity needed
· **Net requirement** gross minus available stock · **Lot-for-lot** order exactly the net quantity ·
**Lead time** days from order/start to availability · **Pegging** which demand or parent order a
requirement serves · **Planned order** an MRP suggestion (not yet real) · **Release** turn a planned order
into a real production or purchase order · **Exception** a planned order that needs attention (for example
a start date in the past) · **Session** one screen opened in a tab.

## 10. Working agreements

- Follow the **Karpathy guidelines** skill (`.claude/skills/karpathy-guidelines/SKILL.md`): think
  before coding and state assumptions, simplicity first, surgical changes, and verifiable success criteria.
- Build **step by step** (§8). Show the result and wait for approval before the next step.
  Current plan: step 1 done (lean menu), step 2 done (overview screens), step 3 done (GRN + inspection), step 4 done (transfers + shop floor), step 5 done (cutting + assembly orders), step 6 done (costed quotation → sales order → demand),
  step 7 done (invoicing with GST), step 8 done (finance: automatic journal entries, receipts / payments, ledgers with
  ageing, trial balance), step 9 done (users, roles, approval rules and requests), step 10 done (home dashboard,
  sales order overview with quoted vs actual cost; awaiting review). Run `pnpm db:setup` once for the seed of steps 6–9. Earlier status: Phase 0 ✓, Phase 1 ✓, Phase 3 ✓ (Planning Cockpit, MRP Run, Planned Orders with side
  panel and bulk release, Production / Purchase Orders, Data Import for BOM / demand / stock).
  Phase 2 extras done: record detail tabs (`?id=`, General + sub-grid tabs from entity `lines`, `Related ▾`),
  link cells between records, the BOM tree view (`features/mfg/bom.tsx`, `demo/bom.ts`), and the
  dashboard / settings templates (config in `src/dashboards`, `src/settings`; live: Production and
  Procurement dashboards, Planning Parameters, Options › Preferences with a working start session).
  Phase 4 built (awaiting review): Quotations, Sales Orders, Sales Dashboard, Purchase Requisitions,
  Supplier Price Lists, Goods Receipts, Shipments, Transfers, Warehouses, all config-driven. Document lines share one
  `doc_lines` table. Status actions (entity `actions` → `api.send`) follow the rules in `demo/documents.ts` and
  live in the browser until refresh. Purchase Orders = earlier orders from the database + MRP releases (supplier = cheapest price).
- **Menu scope (27-Dec-2026):** demo mode is gone; the menu is §5 (`src/modules/index.ts`). Screens for later live in
  `src/modules/full-erp.ts`; their entities' detail tabs and links stay hidden (`isHiddenEntity` in `lib/registry.ts`).
  Branch `full-erp` is the snapshot from before demo mode.
  Execution lives in `demo/planning.ts`: *Receive (GRN)* on a purchase order asks *Inspection required* (an action
  `form`, shown by `sessions/form-dialog.tsx`), posts a goods receipt and adds stock; *Record result* on an inspection
  releases or rejects it; *Transfer material* on a production order moves its material to the shop floor;
  *Complete* on a production order issues its BOM components and adds the made item; *Close* follows;
  *Return leftover* on a received purchase order opens a purchase return, *Send back* takes it out of stock. A demand is
  *Ready to ship* once every order made for it is completed.
- **Order of work (team decision, 27-Dec-2026):** finish the front end first, about 90% of all pages and UI, and
  show it to the client. The data model and backend start only after the client approves the whole front end.
- Prefer editing config (`modules/`, `entities/`, `mock/seed/`) over writing new components.
- Keep `mockups/syncone-ui.html` as the visual source of truth. If the real app has to differ, say
  why and update this file.
- When this file and `frontend/CLAUDE.md` disagree, say so and ask rather than guess.

## 11. IP rules (originality)

General ERP ideas (tabs, grids, menus, filter rows, side panels, MRP itself) belong to no one. To keep
SyncOne clearly our own:
- never use another product's **name, logo, icons, colours as a brand set, screenshots or text**;
- never imitate another product's **session-code scheme** or exact screen layouts and labels. Use our
  own readable ids (`planning.planned-orders`) and our own words (`Related ▾`, `Release`);
- write all code ourselves or use permissively licensed open-source libraries (MIT / ISC / Apache-2.0);
- all demo data is invented.
