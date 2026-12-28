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
- **First goal (MVP demo):** upload BOM + demand + stock, **run MRP**, review **planned production
  orders** and **planned purchase orders**, then **release** them as real orders.
- **Bigger goal:** a full ERP (sales, procurement, warehousing, finance, …) where every module
  links to the others. The MVP is the first slice of that.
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
- **Planning Cockpit (dashboard):** a **5-step process strip** (BOM → Inventory → Demand → Run MRP →
  Release). Each step shows ✓ done / **NEXT STEP** (accent ring) / to-do. Below it are KPI tiles
  (click → filtered list), "Needs your attention" (exceptions, out-of-date) and "Recent activity".
  Every module dashboard follows this shape.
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
  `/` and shows the user's start session (default: Planning Cockpit).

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

Legend after each session: **L** list (+ its detail record), **D** detail only, **B** dashboard,
**P** process, **S** settings. ★ = built for real in the MVP (Phase 3). Everything else starts as
`placeholder` or as a config-only list with invented seed data.

| # | Module (id) | Groups → sessions |
|---|---|---|
| 1 | **Process** (`process`) | *Workflows:* My Tasks L, Workflow Definitions L, Running Workflows L · *Approvals:* Approval Requests L, Approval History L · *Monitor:* Process Monitor B, Event Log L |
| 2 | **Rules** (`rules`) | *Business Rules:* Validation Rules L, Field Defaults L, Alert Rules L · *Approval Rules:* Approval Matrix L, Spend Limits L · *Numbering:* Number Series L · *Pricing Rules:* Price Rules L, Discount Rules L |
| 3 | **Master Data** (`master`) | *Items:* Items ★L, Item Groups L, Units of Measure L, UoM Conversions L · *Business Partners:* Customers L, Suppliers L, Contacts L, Addresses L · *Organization:* Companies L, Sites & Plants L, Departments L, Employees L |
| 4 | **CRM** (`crm`) | *Pipeline:* CRM Dashboard B, Leads L, Opportunities L · *Engagement:* Activities L, Campaigns L · *Accounts:* Accounts L (link → Customers), Contacts L |
| 5 | **Sales** (`sales`) | *Overview:* Sales Dashboard B · *Orders:* Quotations L, Sales Orders L, Sales Contracts L, Sales Returns L · *Pricing:* Price Lists L, Discounts L · *Settings:* Sales Parameters S |
| 6 | **Project** (`project`) | *Projects:* Projects L, WBS & Tasks L, Milestones L · *Control:* Project Budgets L, Project Costs L, Timesheets L · *Overview:* Project Dashboard B |
| 7 | **Planning** (`planning`) | *Overview:* Planning Cockpit ★B · *Demand:* Customer Demand ★L, Demand Forecast L · *MRP:* MRP Run ★P, Planned Orders ★L, Exception Messages L, Pegging Explorer D · *Master Schedule:* Master Production Schedule L · *Capacity:* Resource Load B · *Settings:* Item Planning Data L, Planning Parameters S |
| 8 | **Manufacturing** (`mfg`) | *Engineering:* Bills of Material ★L, Routings L, Operations L, Work Centers L, Engineering Changes L · *Production:* Production Orders ★L, Dispatch List L, Material Issue L, Production Reporting L · *Overview:* Production Dashboard B |
| 9 | **Procurement** (`proc`) | *Overview:* Procurement Dashboard B · *Buying:* Purchase Requisitions L, RFQs L, Purchase Orders ★L, Purchase Returns L, Purchase Contracts L · *Suppliers:* Supplier Price Lists L, Supplier Performance B · *Settings:* Procurement Parameters S |
| 10 | **Warehousing** (`wh`) | *Stock:* Stock On Hand ★L, Stock Transactions L, Lots & Serials L · *Inbound:* Goods Receipts L, Put-away L · *Outbound:* Pick Lists L, Shipments L · *Internal:* Transfers L, Cycle Counts L, Stock Adjustments L · *Setup:* Warehouses L, Locations L |
| 11 | **Freight** (`freight`) | *Transport:* Loads L, Shipments in Transit L, Tracking B · *Carriers:* Carriers L, Freight Rates L, Routes L · *Costs:* Freight Costs L |
| 12 | **Service** (`service`) | *Customer Service:* Installed Base L, Service Contracts L, Service Orders L, Warranty Claims L · *Maintenance:* Maintenance Plans L, Maintenance Orders L · *Resources:* Technicians L |
| 13 | **Quality** (`quality`) | *Inspection:* Inspection Plans L, Inspections L (incoming / in-process / final) · *Issues:* Non-conformances L, Corrective Actions (CAPA) L · *Assets:* Calibration L, Certificates L · *Overview:* Quality Dashboard B |
| 14 | **Financials** (`fin`) | *General Ledger:* Chart of Accounts L, Journal Entries L, Trial Balance D · *Payables:* Supplier Ledger L, Payments L · *Receivables:* Customer Ledger L, Receipts L · *Cash & Bank:* Bank Accounts L, Bank Reconciliation P · *Assets:* Fixed Assets L, Depreciation Run P · *Costing:* Cost Centers L, Standard Costs L · *Close:* Budgets L, Period Close P, Financial Reports B |
| 15 | **Invoicing** (`inv`) | *Sales:* Sales Invoices L, Credit Notes L · *Purchase:* Purchase Invoices L (3-way match), Debit Notes L · *Batches:* Invoice Batches L · *Settings:* Payment Terms L |
| 16 | **Localization** (`loc`) | *India (first):* GST Tax Codes L, GST Registrations L, E-Invoice (IRN) L, E-Way Bills L, GST Returns B · *General:* Countries L, Tax Settings S, Languages L |
| 17 | **Common** (`common`) | *Reference:* Currencies L, Exchange Rates L, Calendars L, Holidays L, Payment Methods L · *Records:* Documents & Attachments L, Notes L, Audit Trail L |
| 18 | **Tools** (`tools`) | *Data:* Data Import ★P (BOM / demand / stock / any entity), Data Export P · *Automation:* Job Scheduler L, Integrations L · *Security:* Users L, Roles L, Permissions L · *Customize:* Column Layouts L, Report Designer P |
| 19 | **Options** (`options`) | *Personal:* Preferences S (language, date/number format, start session), Favorites L, Notifications S, Keyboard Shortcuts D, About D |

MVP extras that link to the ★ sessions: **Released Orders** is not a separate session; released
planned orders become rows in *Production Orders* (mfg) and *Purchase Orders* (proc).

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
    modules/      define.ts (types + defineModule helper), index.ts (all 19 modules; split per module only if it grows)
    entities/     index.ts: per entity the source table/view and the fields to show (config only)
    dashboards/   index.ts: module dashboards (steps, KPI tiles, attention) by session id (config only)
    settings/     index.ts: settings forms by session id (config only); values in lib/settings.ts (browser)
    components/
      ui/         button.tsx, tag.tsx, page.tsx (PageHeader, Empty), data-grid.tsx; Dialog, Toast, Menu… when needed
      shell/      app-shell, top-bar, module-rail, menu-flyout, session-tabs, status-bar, command-palette
    sessions/     session-view.tsx (type → page), list, detail, dashboard, settings and placeholder sessions
    features/     custom sessions (type 'custom'), registered in features/index.ts:
                  planning/ (cockpit, mrp-run, planned-orders + order-panel, parts), tools/ (data-import)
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
  `api.ts` serves the planning lists (`items`, `v_bom_lines`, `v_stock`, `v_demand`,
  `production_orders`, `production_order_lines`, `purchase_orders`, `purchase_order_lines`) from that store. Nothing is written to the database.
  Tests: `pnpm test` (Vitest) covers engine, checks and store.
- **Business rules never live in components.** They belong in `src/demo/` now and the real API later.
- `can(capability)` is added with the first gated action (returns `true` until auth exists).

### 6.4 MRP engine (`demo/mrp.ts` + `demo/nesting.ts`, unit tested)

Built from the client's BOM template (steel fabrication: beams and columns from plates and tubes). All sizes in mm.
No number is hard-coded: standard sizes, cut allowance, stock, suppliers, prices and lead times are data.
**Only whole standard pieces are bought** (never a cut piece) and **no wastage % is added**: what is left over goes to
stock, and the client sends it back to the supplier with a purchase return (step 10).

1. Sort demand by due date. Per demand: production qty = demand − FG stock.
2. **Production orders, one per BOM level.** A BOM row with a raw material (`Parts`) is a part cut from it;
   a row without one is a sub-assembly that gets its own production order one level down, due when its parent
   starts. Sub-assemblies are listed (and made) before their parent.
3. **Production order lines** (client sheet *Planned Production Order*): per part, `pieces = qty × order qty`,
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
7. **Purchases:** one planned purchase per material, needed when the first production order using it starts,
   ordered `supplier lead time` earlier from the cheapest supplier price. **Release** makes one purchase order
   per supplier (`PO-26-00001`), a line per standard size. Price is per standard piece. Weight shows once the item has a standard piece weight.
8. Released orders count as supply on the next run; a re-run replaces only unreleased planned orders. Any
   upload after a run sets **out-of-date**. Receiving a PO adds its mm² / mm to stock; completing a
   production order issues cut parts and Actual material and adds the made item.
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
| Demand | Demand ID · Customer · FG Code · Quantity · Due date |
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
  Test suppliers: S-2001 plates (lead 10), S-2002 tube (lead 7). Stock 0.
- Demand: `DEM-001` Apex Controls, SR130 × 500, due 15-Feb-2027.
- Expected MRP result: 1 production order (500) and 4 purchases: pl12 15 × 3000×1250 (14.07 needed: pl2938 72 /
  pl2939 132 / pl2941 150 per sheet), pl8 14 (13.89: 72 per sheet), pl10 1 (0.99: 506 per sheet), tube 181 × 12000
  (offcut 17,500 mm). `mrp.test.ts` checks this. The client's own layout with a 3 mm gap gives 17 pl12 by the same method.
- Customers, suppliers and every other name are invented. Never use real company data.

---

## 8. Build phases

Each phase ends runnable (`pnpm dev`), type-checked, and reviewed by the user before the next one starts.

| Phase | Scope | Done when |
|---|---|---|
| **0. Scaffold** | Vite + React + TS + Tailwind v4 + TanStack Router + lucide-react in `frontend/`; tokens in `styles.css`; scripts per `frontend/CLAUDE.md` | Blank app runs, typecheck passes |
| **1. Shell** | TopBar, ModuleRail + MenuFlyout (all 19 modules from §5), SessionTabs, StatusBar, CommandPalette, registry, `/s/$sessionId` route, PlaceholderSession, favorites and recents | Every menu entry opens a tab, tabs keep state, Ctrl K works |
| **2. Building blocks** | `components/ui` (DataGrid, Tag, Dialog, Toast, Menu, Field, Empty, Stat), mock `api.ts`/`server.ts`/`db.ts`, entity schema, generic List / Detail / Dashboard / Settings sessions | One entity (Items) works end to end from config alone: list, filter, sort, detail, related links |
| **3. MVP: Planning + Manufacturing** | Items, Bills of Material (tree), Stock On Hand, Customer Demand, Data Import (BOM / demand / stock), MRP Run, Planned Orders (chips, bulk release, side panel "Why?"), Production Orders, Purchase Orders, Planning Cockpit, out-of-date flow, `mrp.test.ts` | The client demo from §1 works end to end, matching `mockups/syncone-ui.html` |
| **4. Order-to-cash and procure-to-pay** | Sales (quotations, orders), Procurement (requisitions, POs), Warehousing (receipts, shipments, transfers) as config-driven list/detail with links and simple status actions | Each flow in §4 is clickable across modules with seed data |
| **5. Breadth** | CRM, Project, Freight, Service, Quality, Financials, Invoicing, Localization (India GST), Process, Rules, Common, Tools, Options: list/detail/settings from config, dashboards where listed | No placeholder left in the main flows; the rest are list sessions with seed data |
| **6. Polish** | Column chooser, CSV export, keyboard shortcuts, loading/empty states, responsive checks, accessibility pass | Ready for a client walkthrough |

The backend and the real data model are out of scope until the user starts that phase.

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
- Build **phase by phase**. Show the result and wait for approval before the next phase.
  Status: Phase 0 ✓, Phase 1 ✓, Phase 3 ✓ (Planning Cockpit, MRP Run, Planned Orders with side
  panel and bulk release, Production / Purchase Orders, Data Import for BOM / demand / stock).
  Phase 2 extras done: record detail tabs (`?id=`, General + sub-grid tabs from entity `lines`, `Related ▾`),
  link cells between records, the BOM tree view (`features/mfg/bom.tsx`, `demo/bom.ts`), and the
  dashboard / settings templates (config in `src/dashboards`, `src/settings`; live: Production and
  Procurement dashboards, Planning Parameters, Options › Preferences with a working start session).
  Phase 4 built (awaiting review): Quotations, Sales Orders, Sales Dashboard, Purchase Requisitions,
  Supplier Price Lists, Goods Receipts, Shipments, Transfers, Warehouses, all config-driven. Document lines share one
  `doc_lines` table. Status actions (entity `actions` → `api.send`) follow the rules in `demo/documents.ts` and
  live in the browser until refresh. Purchase Orders = earlier orders from the database + MRP releases (supplier = cheapest price).
- **Client demo mode (`src/modules/demo.ts`, `DEMO_ONLY = true` on `main`):** the app shows only the MRP story:
  Items, Data Import, Bills of Material, Customer Demand, Stock On Hand, MRP Run, Planned Orders, Production Orders,
  Purchase Orders, Purchase Returns, Goods Receipts, Planning Cockpit. Hidden sessions stay in the code (their tabs, links and detail tabs
  are hidden too). Set `DEMO_ONLY = false` to bring back the whole ERP. Branch `full-erp` is the snapshot from before.
  Execution lives in `demo/planning.ts`: *Receive (GRN)* on a purchase order posts a goods receipt and adds stock;
  *Complete* on a production order issues its BOM components and adds the made item; *Close* follows;
  *Return leftover* on a received purchase order opens a purchase return, *Send back* takes it out of stock. A demand is
  *Ready to ship* once every order made for it is completed.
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
