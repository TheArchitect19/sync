import { useEffect, useSyncExternalStore } from 'react'
import { fetchRows } from '@/lib/db'
import { fmtMoney } from '@/lib/format'
import { byLength, footprint, netPerFg, pieceMeasure, runMrp, stdMeasure, wholePieces, type BomLine, type Demand, type Item, type PlannedOrder, type StockLine, type SupplierPrice } from './mrp'
import { clean } from './nesting'
import { FORMATS, checkBom, checkDemand, sheetRows, type BomRecord } from './import'
import { printPurchaseOrder } from './po-document'
import { SAMPLE_ACCOUNTS, SAMPLE_BOM, SAMPLE_COMPANY, SAMPLE_CUSTOMERS, SAMPLE_DEMAND, SAMPLE_ITEM_TAX, SAMPLE_PRICES, SAMPLE_ROLES, SAMPLE_RULES, SAMPLE_SUPPLIERS, SAMPLE_USERS, SAMPLE_TAX_CODES, SAMPLE_TERMS, SAMPLE_WEIGHTS } from './sample'
import { groupRows } from './item-groups'
import { onHandOf, statusOf, stockChange, type Movement, type StockStatus } from './stock'
import { SEED_WAREHOUSES, mergeWarehouses, warehouseFor, type Warehouse } from './warehouses'
import { costQuote, total, type Costing, type Rates } from './costing'
import { orderCost } from './order-cost'
import { ruleFor, type ApprovalRequest, type ApprovalRule, type Role, type User } from './approvals'
import { ageing, journal, settled, trialBalance, type Account, type Settlement } from './ledger'
import { dueOf, invoiceLine, invoiceTotals, matchNote, supplyOf, type Company, type Invoice, type PaymentTerm, type TaxCode } from './invoices'

// The MRP demo's in-browser "backend": inputs load from the demo database once; uploads, MRP runs, releases,
// receipts and completions live here (a page refresh starts again). Components only read state and call actions.

type Row = Record<string, unknown>
export interface Supplier { code: string; name: string; city?: string; state?: string; payment_terms?: string }
export type Customer = Supplier // same columns
export interface Run { id: string; at: string; production: number; purchase: number; exceptions: number; demandIds: string[] }
/** Leftover material sent back to the supplier it was bought from (only whole pieces are bought, see mrp.ts). */
export interface PurchaseReturn {
  order_no: string // RT-26-00001
  po_no: string
  supplier_code?: string
  supplier_name?: string
  return_date: string
  status: 'Open' | 'Shipped' // Shipped: taken out of stock
  reason: 'Leftover' | 'Rejected in inspection'
  lines: { item_code: string; qty: number; uom: string; price?: number; status?: StockStatus }[] // qty in mm² (plate) / mm (tube); status: stock it leaves
}
/** A costed offer to a customer (root CLAUDE.md §5); Accept makes a sales order. */
export interface Quotation {
  no: string // QT-26-00036
  customer_code?: string
  customer_name: string
  quote_date: string
  valid_until?: string
  due_date?: string // when the customer needs it
  fab_rate_per_kg?: number
  overhead_pct?: number
  margin_pct?: number
  status: 'Draft' | 'Sent' | 'Accepted' | 'Lost'
  lines: { item_code: string; qty: number; price?: number; costing?: Costing }[] // price per unit as quoted
}
/** What a customer ordered. A Confirmed order is open demand for MRP. */
export interface SalesOrder {
  no: string // SO-26-00014
  customer_code?: string
  customer_name: string
  quotation_no?: string
  customer_ref?: string // the customer's order / demand reference (Demand ID of an upload)
  order_date: string
  due_date: string
  status: 'Confirmed' | 'Shipped' | 'Closed'
  lines: { item_code: string; qty: number; price?: number }[]
}
/** Stock moved between warehouses; posted at once. */
export interface Transfer {
  no: string // TR-26-00001
  from_warehouse: string
  to_warehouse: string
  transfer_date: string
  status: 'Done'
  mo_no?: string // made for this production order
  lines: { item_code: string; qty: number; uom: string; pieces?: number }[] // pieces: whole standard pieces moved
}
/** Incoming inspection of one material of a goods receipt, counted in standard pieces (sheets / bars). */
export interface Inspection {
  no: string // IN-26-00001
  grn_no: string
  po_no: string
  item_code: string
  supplier_code?: string
  supplier_name?: string
  date: string
  warehouse?: string // where the goods receipt put it
  pieces: number // standard pieces received
  piece_qty: number // mm² / mm in one piece
  uom: string
  status: 'Pending' | 'Accepted' | 'Partly accepted' | 'Rejected'
  accepted?: number
  rejected?: number
  remark?: string
  return_no?: string
}

interface State {
  status: 'idle' | 'loading' | 'ready' | 'error'
  source?: 'database' | 'sample' // sample: the demo database was not reachable
  error?: string
  items: Item[]
  bom: BomLine[]
  stock: StockLine[]
  demand: Demand[] // the open sales order lines (always set together with salesOrders)
  quotations: Quotation[]
  salesOrders: SalesOrder[]
  invoices: Invoice[] // sales and purchase invoices posted here
  settlements: Settlement[] // receipts and payments against invoices
  accounts: Account[]
  roles: Role[]
  users: User[]
  rules: ApprovalRule[]
  approvals: ApprovalRequest[]
  company?: Company
  taxCodes: TaxCode[]
  terms: PaymentTerm[]
  orders: PlannedOrder[]
  receipts: Row[] // goods receipts (GRN) posted here
  inspections: Inspection[]
  movements: Movement[]
  transfers: Transfer[]
  warehouses: Warehouse[]
  returns: PurchaseReturn[]
  prices: SupplierPrice[] // cheapest first: a material is bought from the first supplier of its item
  suppliers: Supplier[]
  customers: Customer[]
  runs: Run[]
  stale: string | null // why the last run is out of date
  log: { at: string; text: string }[]
}

const EMPTY: State = { status: 'idle', items: [], bom: [], stock: [], demand: [], quotations: [], salesOrders: [], invoices: [], settlements: [], accounts: [], roles: [], users: [], rules: [], approvals: [], taxCodes: [], terms: [], orders: [], receipts: [], inspections: [], movements: [], transfers: [], warehouses: [], returns: [], prices: [], suppliers: [], customers: [], runs: [], stale: null, log: [] }
let state: State = EMPTY
const seq = { planned: 0, MO: 0, PO: 0, GR: 0, IN: 0, RT: 0, TR: 0, run: 0 }
const listeners = new Set<() => void>()

const pad = (n: number, w = 2) => String(n).padStart(w, '0')
export function today() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const clock = () => new Date().toTimeString().slice(0, 5)

function set(next: Partial<State>, logText?: string) {
  state = { ...state, ...next }
  if (logText) state.log = [{ at: clock(), text: logText }, ...state.log].slice(0, 20)
  listeners.forEach((l) => l())
}

let loading: Promise<void> | null = null

/** Loads the inputs from the demo database once (later calls reuse the first load). */
export function loadPlanning() {
  if (loading) return loading
  set({ status: 'loading' })
  loading = Promise.all([
    fetchRows<Item>('items', 'code'),
    fetchRows<BomLine>('bom_lines', 'id'),
    fetchRows<StockLine>('stock', 'item_code'),
    fetchRows<SupplierPrice>('v_supplier_prices', 'price'),
    fetchRows<Supplier>('suppliers', 'code'),
    fetchRows<Customer>('customers', 'code'),
    fetchRows<Warehouse>('warehouses', 'code'),
    fetchRows<Quotation>('v_quotations', 'no'),
    fetchRows<SalesOrder>('v_sales_orders', 'no'),
    fetchRows<Row>('v_doc_lines', 'id'),
    fetchRows<Company>('company', 'name'),
    fetchRows<TaxCode>('tax_codes', 'code'),
    fetchRows<PaymentTerm>('payment_terms', 'days'),
    fetchRows<Account>('accounts', 'code'),
    fetchRows<Role>('roles', 'code'),
    fetchRows<User>('users', 'code'),
    fetchRows<ApprovalRule>('approval_rules', 'code'),
  ]).then(
    ([items, bom, stock, prices, suppliers, customers, warehouses, quotes, orders, docLines, [company], taxCodes, terms, accounts, roles, users, rules]) => {
      const linesOf = (no: string) => docLines.filter((l) => l.doc_no === no)
        .map((l) => ({ item_code: String(l.item_code), qty: Number(l.qty), price: l.price == null ? undefined : Number(l.price) }))
      // A quotation's costing is worked out once, as at loading (what it cost when it was quoted)
      const quotations = quotes.map((q) => {
        const r = ratesOf(q)
        return { ...q, lines: linesOf(q.no).map((l) => ({ ...l, costing: r && costQuote({ items, bom, prices }, l.item_code, l.qty, r) })) }
      })
      const salesOrders = orders.map((o) => ({ ...o, lines: linesOf(o.no) }))
      set(
        {
          status: 'ready', source: 'database', items, bom, stock, prices, suppliers, customers, warehouses: mergeWarehouses(warehouses), quotations, salesOrders,
          demand: demandOf(salesOrders), company, taxCodes, terms, accounts, roles, users, rules,
        },
        `Loaded ${items.length} items, ${bom.length} BOM lines, ${quotations.length} quotations and ${salesOrders.length} sales orders`,
      )
    },
    (e: Error) => {
      // No demo database (e.g. no .env.local): start from the built-in sample so the MRP can still be shown
      set({ status: 'ready', source: 'sample' }, `Demo database not reachable (${e.message})`)
      planning.loadSample()
    },
  )
  return loading
}

/** Current state outside React (tests). */
export const planningState = () => state

/** Planning state. `enabled` false reads without triggering the first load. */
export function usePlanning(enabled = true) {
  useEffect(() => {
    if (enabled) loadPlanning()
  }, [enabled])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

const outOfDate = (why: string) => (state.runs.length ? why : null)

/** Next document number of this year: SO-26-00014 after SO-26-00013. */
function nextNo(prefix: string, nos: string[]) {
  const head = `${prefix}-${today().slice(2, 4)}-`
  return `${head}${pad(Math.max(0, ...nos.filter((n) => n.startsWith(head)).map((n) => Number(n.slice(head.length)))) + 1, 5)}`
}

const ratesOf = (q: Partial<Rates>): Rates | undefined =>
  q.fab_rate_per_kg != null && q.overhead_pct != null && q.margin_pct != null
    ? { fab_rate_per_kg: Number(q.fab_rate_per_kg), overhead_pct: Number(q.overhead_pct), margin_pct: Number(q.margin_pct) }
    : undefined

/** Demand MRP plans: every line of a Confirmed sales order, due on the order's due date. */
function demandOf(orders: SalesOrder[]): Demand[] {
  return orders.filter((o) => o.status === 'Confirmed').flatMap((o) =>
    o.lines.map((l, i) => ({
      id: o.lines.length > 1 ? `${o.no}/${i + 1}` : o.no, customer_name: o.customer_name, item_code: l.item_code, qty: l.qty,
      due_date: o.due_date, sales_order_no: o.no, customer_ref: o.customer_ref,
    })),
  )
}

/** New sales orders, with the demand they make; changed demand puts the last MRP run out of date. */
const withOrders = (salesOrders: SalesOrder[], why: string) => ({ salesOrders, demand: demandOf(salesOrders), stale: outOfDate(why) })

const onHand = (code: string, status?: StockStatus, warehouse?: string) => onHandOf(state.stock, code, status, warehouse)
const whOf = (use: Warehouse['use'] & string) => warehouseFor(state.warehouses, use)
const whName = (code?: string) => state.warehouses.find((w) => w.code === code)?.name ?? code ?? 'any warehouse'

const isCutting = (o: PlannedOrder) => o.operation === 'Cutting'

/** What a production order uses up: cutting, its raw material (Actual); assembly, every part and sub-assembly. */
function materialNeed(mo: PlannedOrder) {
  const need = new Map<string, number>()
  const add = (code: string, qty: number) => qty > 0 && need.set(code, clean((need.get(code) ?? 0) + qty))
  for (const l of mo.lines ?? []) {
    if (isCutting(mo)) add(l.material, l.actual)
    else add(l.part, l.pieces)
  }
  return need
}

/** A batch of stock changes; save it with `saved()` in the same `set` as the documents it belongs to. */
const change = () => {
  const c = stockChange(state.stock, today(), state.movements.length + 1)
  return Object.assign(c, { saved: () => ({ stock: c.stock, movements: [...state.movements, ...c.moves] }) })
}

const purchasesOf = (poNo: string) => state.orders.filter((o) => o.kind === 'Purchase' && o.order_no === poNo)

/** Raw material still needed by released cutting orders that are not completed yet. */
const reserved = (code: string) =>
  clean(state.orders.filter((o) => isCutting(o) && o.status === 'Released')
    .flatMap((o) => o.lines ?? []).filter((l) => l.material === code).reduce((n, l) => n + l.actual, 0))

/** Returned against one purchase order (any reason), or on open leftover returns (still in available stock). */
const returned = (code: string, poNo?: string) =>
  clean(state.returns.filter((r) => (poNo ? r.po_no === poNo : r.status === 'Open' && r.reason === 'Leftover')).flatMap((r) => r.lines)
    .filter((l) => l.item_code === code).reduce((n, l) => n + l.qty, 0))

export const planning = {
  runMrp(): Run {
    const kept = state.orders.filter((o) => o.status !== 'Planned') // released, received, completed, closed
    const released = kept.filter((o) => o.status === 'Released' || o.status === 'Awaiting approval') // not arrived yet: counts as supply
    const stock = state.stock.filter((s) => statusOf(s) !== 'Rejected') // in inspection counts as incoming supply
    const planned = runMrp({ ...state, stock, released, today: today(), firstId: seq.planned + 1 })
    seq.planned += planned.length
    const run: Run = {
      id: `RUN-${pad(++seq.run, 3)}`,
      at: `${today()} ${clock()}`,
      production: planned.filter((o) => o.kind === 'Production').length,
      purchase: planned.filter((o) => o.kind === 'Purchase').length,
      exceptions: planned.filter((o) => o.exception).length,
      demandIds: state.demand.map((d) => d.id),
    }
    set({ orders: [...kept, ...planned], runs: [run, ...state.runs], stale: null }, `${run.id}: ${run.production} production and ${run.purchase} purchase orders planned`)
    return run
  },

  /**
   * Planned -> released. One production order (MO-) per planned production; an assembly takes its cutting orders
   * with it. One purchase order (PO-) per supplier; a PO above an approval rule's amount waits for approval instead.
   */
  release(ids: string[]) {
    const year = today().slice(2, 4)
    ids = [...ids, ...state.orders.filter((o) => isCutting(o) && ids.includes(o.peg)).map((o) => o.id)]
    const count = { Production: 0, Purchase: 0 }
    const poOf = new Map<string, string>() // supplier -> PO number in this release
    const orders = state.orders.map((o) => {
      if (!ids.includes(o.id) || o.status !== 'Planned') return o
      let no: string
      if (o.kind === 'Production') {
        no = `MO-${year}-${pad(++seq.MO, 5)}`
        count.Production++
      } else {
        const key = o.supplier_code ?? ''
        if (!poOf.has(key)) {
          poOf.set(key, `PO-${year}-${pad(++seq.PO, 5)}`)
          count.Purchase++
        }
        no = poOf.get(key)!
      }
      return { ...o, status: 'Released' as const, order_no: no }
    })
    // New purchase orders above an approval rule's amount wait for that role
    const approvals = [...state.approvals]
    const waiting = new Set<string>()
    for (const po of planningRows({ ...state, orders }, 'purchase_orders')!.filter((r) => [...poOf.values()].includes(String(r.order_no)))) {
      const rule = ruleFor(state.rules, 'Purchase order', po.amount as number | undefined)
      if (!rule) continue
      waiting.add(String(po.order_no))
      approvals.push({
        no: nextNo('AR', approvals.map((a) => a.no)), doc_type: 'Purchase order', doc_no: String(po.order_no), party_name: String(po.supplier_name),
        amount: po.amount as number | undefined, rule: rule.code, role: rule.role, requested_on: today(), status: 'Pending',
      })
    }
    set(
      { orders: orders.map((o) => (o.kind === 'Purchase' && waiting.has(o.order_no ?? '') ? { ...o, status: 'Awaiting approval' as const } : o)), approvals },
      `Released ${count.Production} production and ${count.Purchase} purchase order(s)${waiting.size ? `, ${waiting.size} waiting for approval` : ''}`,
    )
    return { ...count, Waiting: waiting.size }
  },

  /**
   * Approval decision by a user with the rule's role (chosen, as there is no sign-in yet). Approved: the purchase order
   * is released. Rejected: its lines go back to Planned (no number), to be changed or released again.
   */
  decide(arNo: string, approve: boolean, v: Record<string, string> = {}) {
    const ar = state.approvals.find((a) => a.no === arNo)
    if (!ar || ar.status !== 'Pending') throw new Error(`Approval request ${arNo} is already ${ar?.status ?? 'unknown'}`)
    const user = state.users.find((u) => u.code === v.user)
    if (!user) throw new Error('Choose who decides')
    if (user.role !== ar.role) throw new Error(`${user.name} cannot decide: it needs the role ${roleName(ar.role)}`)
    const orders = state.orders.map((o) =>
      o.kind !== 'Purchase' || o.order_no !== ar.doc_no ? o : approve ? { ...o, status: 'Released' as const } : { ...o, status: 'Planned' as const, order_no: undefined },
    )
    const status = approve ? 'Approved' : 'Rejected'
    set(
      { orders, approvals: state.approvals.map((a) => (a === ar ? { ...a, status, decided_by: user.code, decided_on: today(), remark: v.remark || undefined } : a)) },
      `${arNo}: ${ar.doc_no} ${status.toLowerCase()} by ${user.name}`,
    )
  },

  /**
   * Goods receipt (GRN) for a whole purchase order. With inspection, the material goes into stock as In inspection
   * and an inspection is opened per material; without, it is Available at once. Returns the GRN number.
   */
  receive(poNo: string, inspect = false) {
    const lines = purchasesOf(poNo)
    if (!lines.length || lines.some((o) => o.status !== 'Released'))
      throw new Error(`Purchase order ${poNo} cannot be received while it is ${lines[0]?.status ?? 'unknown'}`)
    const year = today().slice(2, 4)
    const no = `GR-${year}-${pad(++seq.GR, 5)}`
    const c = change()
    const inspections: Inspection[] = []
    const wh = whOf('Receiving')
    for (const o of lines) {
      const qty = clean((o.buy ?? []).reduce((n, p) => n + pieceMeasure(p), 0))
      c.add(o.item_code, qty, inspect ? 'In inspection' : 'Available', { type: 'Goods receipt', doc: no }, wh)
      const pieces = (o.buy ?? []).reduce((n, p) => n + p.count, 0)
      if (inspect && pieces)
        inspections.push({
          no: `IN-${year}-${pad(++seq.IN, 5)}`, grn_no: no, po_no: poNo, item_code: o.item_code, supplier_code: o.supplier_code,
          supplier_name: o.supplier_name, date: today(), warehouse: c.stock.find((s) => s.item_code === o.item_code && statusOf(s) === 'In inspection')?.warehouse,
          pieces, piece_qty: clean(qty / pieces), uom: o.uom, status: 'Pending',
        })
    }
    const grn: Row = {
      no, po_no: poNo, supplier_code: lines[0].supplier_code, supplier_name: lines[0].supplier_name, receipt_date: today(),
      warehouse: wh ?? c.stock.find((s) => s.item_code === lines[0].item_code)?.warehouse, materials: lines.map((o) => o.item_code).join(', '),
      inspection: inspect ? 'Required' : 'Not required', status: inspect ? 'In inspection' : 'Posted',
    }
    set(
      {
        ...c.saved(), receipts: [...state.receipts, grn], inspections: [...state.inspections, ...inspections],
        orders: state.orders.map((o) => (lines.includes(o) ? { ...o, status: 'Received' as const } : o)),
      },
      `${no}: received ${lines.map((o) => o.item_code).join(', ')} against ${poNo}${inspect ? `, ${inspections.length} inspection(s) opened` : ''}`,
    )
    return no
  },

  /**
   * Inspection result in standard pieces: accepted pieces become Available, rejected ones Rejected, and a purchase
   * return to the supplier is opened for them. The GRN is Posted once all its inspections are done.
   */
  inspect(inNo: string, accepted: number, remark = '') {
    const ins = state.inspections.find((x) => x.no === inNo)
    if (!ins || ins.status !== 'Pending') throw new Error(`Inspection ${inNo} is already ${ins?.status ?? 'unknown'}`)
    if (!(Number.isInteger(accepted) && accepted >= 0 && accepted <= ins.pieces)) throw new Error(`Accepted must be a whole number from 0 to ${ins.pieces}`)
    const rejected = ins.pieces - accepted
    const c = change()
    const why = { type: 'Inspection', doc: inNo }
    c.take(ins.item_code, ins.pieces * ins.piece_qty, 'In inspection', why)
    c.add(ins.item_code, accepted * ins.piece_qty, 'Available', why, ins.warehouse)
    c.add(ins.item_code, rejected * ins.piece_qty, 'Rejected', why, ins.warehouse)
    let rt: PurchaseReturn | undefined
    if (rejected) {
      const price = purchasesOf(ins.po_no).find((o) => o.item_code === ins.item_code)?.price
      rt = {
        order_no: `RT-${today().slice(2, 4)}-${pad(++seq.RT, 5)}`, po_no: ins.po_no, supplier_code: ins.supplier_code, supplier_name: ins.supplier_name,
        return_date: today(), status: 'Open', reason: 'Rejected in inspection',
        lines: [{ item_code: ins.item_code, qty: clean(rejected * ins.piece_qty), uom: ins.uom, price, status: 'Rejected' }],
      }
    }
    const status: Inspection['status'] = !rejected ? 'Accepted' : accepted ? 'Partly accepted' : 'Rejected'
    const inspections = state.inspections.map((x) => (x === ins ? { ...x, status, accepted, rejected, remark, return_no: rt?.order_no } : x))
    const open = inspections.some((x) => x.grn_no === ins.grn_no && x.status === 'Pending')
    set(
      {
        ...c.saved(), inspections, returns: rt ? [...state.returns, rt] : state.returns,
        receipts: state.receipts.map((g) => (g.no === ins.grn_no && !open ? { ...g, status: 'Posted' } : g)),
      },
      `${inNo}: ${accepted} of ${ins.pieces} ${ins.item_code} accepted${rt ? `, ${rejected} rejected (return ${rt.order_no})` : ''}`,
    )
    return rt?.order_no
  },

  /**
   * Production order done. Cutting: issues its raw material (Actual) and adds the cut parts. Assembly: issues the parts
   * and sub-assemblies and adds the made item. All on the shop floor; a finished good goes to the FG store.
   */
  complete(moNo: string) {
    const mo = state.orders.find((o) => o.kind === 'Production' && o.order_no === moNo)
    if (!mo || mo.status !== 'Released') throw new Error(`Production order ${moNo} cannot be completed while it is ${mo?.status ?? 'unknown'}`)
    const need = materialNeed(mo)
    const shop = whOf('Production')
    const short = [...need].filter(([code, qty]) => onHand(code, 'Available', shop) < qty)
    if (short.length)
      throw new Error(
        `Not enough available stock in ${whName(shop)} to complete ${moNo}: ${short.map(([code, qty]) => `${code} needs ${qty}, has ${onHand(code, 'Available', shop)}`).join('; ')}. ` +
          (shop ? 'Use Transfer material to bring it from the store (receive and inspect it first).' : 'Receive (and inspect) or make these first.'),
      )
    const c = change()
    need.forEach((qty, code) => c.take(code, qty, 'Available', { type: 'Issue to production', doc: moNo }, shop))
    const made = { type: 'Production receipt', doc: moNo }
    if (isCutting(mo)) (mo.lines ?? []).forEach((l) => c.add(l.part, clean(l.pieces - l.from_stock), 'Available', made, shop))
    else {
      // A finished good goes to the finished goods store; something used in another BOM stays on the shop floor
      const usedLater = state.bom.some((b) => b.component_code === mo.item_code)
      c.add(mo.item_code, mo.qty, 'Available', made, usedLater ? shop : whOf('Finished goods') ?? shop)
    }
    const text = isCutting(mo) ? `${mo.qty} parts cut from ${mo.item_code}` : `${mo.qty} ${mo.item_code} made, parts issued`
    set({ ...c.saved(), orders: state.orders.map((o) => (o === mo ? { ...o, status: 'Completed' as const } : o)) }, `${moNo}: ${text}`)
  },

  /**
   * Return order for what is left over from a received purchase order: per material, the stock that no open
   * production order needs, at most what this order delivered. Returns the return number.
   */
  returnLeftover(poNo: string) {
    const lines = purchasesOf(poNo)
    if (!lines.length || lines.some((o) => o.status !== 'Received')) throw new Error(`Purchase order ${poNo} must be received before anything is returned`)
    const back = lines.flatMap((o) => {
      const delivered = clean((o.buy ?? []).reduce((n, p) => n + pieceMeasure(p), 0))
      const free = clean(onHand(o.item_code) - reserved(o.item_code) - returned(o.item_code))
      const qty = clean(Math.min(free, delivered - returned(o.item_code, poNo)))
      return qty > 0 ? [{ item_code: o.item_code, qty, uom: o.uom, price: o.price }] : []
    })
    if (!back.length) throw new Error(`Nothing left over from ${poNo}: its material is used, already returned, or still needed by open production orders`)
    const no = `RT-${today().slice(2, 4)}-${pad(++seq.RT, 5)}`
    const rt: PurchaseReturn = { order_no: no, po_no: poNo, supplier_code: lines[0].supplier_code, supplier_name: lines[0].supplier_name, return_date: today(), status: 'Open', reason: 'Leftover', lines: back }
    set({ returns: [...state.returns, rt] }, `${no}: return of ${back.map((l) => `${l.qty} ${l.uom} ${l.item_code}`).join(', ')} to ${rt.supplier_name ?? 'supplier'}`)
    return no
  },

  /** Open return -> Shipped: the material leaves stock. */
  shipReturn(rtNo: string) {
    const rt = state.returns.find((r) => r.order_no === rtNo)
    if (!rt || rt.status !== 'Open') throw new Error(`Return ${rtNo} cannot be sent while it is ${rt?.status ?? 'unknown'}`)
    const c = change()
    try {
      rt.lines.forEach((l) => c.take(l.item_code, l.qty, l.status ?? 'Available', { type: 'Purchase return', doc: rtNo }))
    } catch (e) {
      throw new Error(`Not enough stock to send ${rtNo}: ${(e as Error).message}`)
    }
    set({ ...c.saved(), returns: state.returns.map((r) => (r === rt ? { ...r, status: 'Shipped' as const } : r)) }, `${rtNo} sent back to ${rt.supplier_name ?? 'supplier'}`)
  },

  /** Moves available stock between warehouses at once. Lines in each item's unit (mm² / mm for raw material). */
  transfer(from: string, to: string, lines: Transfer['lines'], moNo?: string) {
    if (!from || !to || from === to) throw new Error('Choose two different warehouses')
    if (!lines.length) throw new Error('Nothing to move')
    const no = `TR-${today().slice(2, 4)}-${pad(++seq.TR, 5)}`
    const c = change()
    try {
      for (const l of lines) {
        c.take(l.item_code, l.qty, 'Available', { type: 'Transfer out', doc: no }, from)
        c.add(l.item_code, l.qty, 'Available', { type: 'Transfer in', doc: no }, to)
      }
    } catch (e) {
      seq.TR--
      throw new Error(`Not enough available stock in ${whName(from)}: ${(e as Error).message}`)
    }
    const tr: Transfer = { no, from_warehouse: from, to_warehouse: to, transfer_date: today(), status: 'Done', mo_no: moNo, lines }
    set({ ...c.saved(), transfers: [...state.transfers, tr] }, `${no}: ${lines.map((l) => l.item_code).join(', ')} moved from ${whName(from)} to ${whName(to)}`)
    return no
  },

  /**
   * Material for a production order, from the store to the shop floor: what the order uses minus what is already
   * there. Plates and tubes move as whole standard pieces (sheet layout / nesting, as in MRP).
   */
  transferFor(moNo: string) {
    const mo = state.orders.find((o) => o.kind === 'Production' && o.order_no === moNo)
    if (!mo || mo.status !== 'Released') throw new Error(`Production order ${moNo} is not released`)
    const shop = whOf('Production')
    const store = whOf('Receiving')
    if (!shop || !store) throw new Error('Set a Receiving and a Production warehouse first (Warehouses)')
    const itemOf = new Map(state.items.map((i) => [i.code, i]))
    const lines: Transfer['lines'] = []
    materialNeed(mo).forEach((qty, code) => {
      const item = itemOf.get(code)
      const std = stdOf(item)
      const there = onHand(code, 'Available', shop)
      if (std && item) {
        const pieces = Math.max(0, wholePieces((mo.lines ?? []).filter((l) => l.material === code), item) - Math.floor(clean(there / std)))
        if (pieces) lines.push({ item_code: code, qty: clean(pieces * std), uom: item.uom, pieces })
      } else if (qty > there) lines.push({ item_code: code, qty: clean(qty - there), uom: item?.uom ?? 'EA' })
    })
    if (!lines.length) throw new Error(`${whName(shop)} already has what ${moNo} needs`)
    return planning.transfer(store, shop, lines, moNo)
  },

  /** Completed production order -> Closed. */
  close(moNo: string) {
    const mo = state.orders.find((o) => o.kind === 'Production' && o.order_no === moNo)
    if (!mo || mo.status !== 'Completed') throw new Error(`Production order ${moNo} can be closed only after it is completed`)
    set({ orders: state.orders.map((o) => (o === mo ? { ...o, status: 'Closed' as const } : o)) }, `${moNo} closed`)
  },

  /** Purchase order as a printable document (the browser's print dialog saves it as PDF). */
  print(poNo: string) {
    const lines = purchasesOf(poNo)
    if (!lines.length) throw new Error(`Purchase order ${poNo} was not found`)
    const header = planningRows(state, 'purchase_orders')!.find((r) => r.order_no === poNo)!
    const supplier = state.suppliers.find((s) => s.code === header.supplier_code)
    printPurchaseOrder(header, planningRows(state, 'purchase_order_lines')!.filter((r) => r.order_no === poNo), supplier)
  },

  /** The client's sample (SR130 BOM + demand, test suppliers if none are loaded), through the normal upload checks. */
  loadSample() {
    const bom = checkBom(sheetRows(SAMPLE_BOM, FORMATS.bom.columns), state)
    const bad = bom.find((r) => r.error)
    if (bad) throw new Error(`Sample BOM row ${bad.line}: ${bad.error}`)
    planning.importBom(bom.map((r) => r.record))
    if (!state.customers.length) set({ customers: SAMPLE_CUSTOMERS })
    planning.importDemand(checkDemand(sheetRows(SAMPLE_DEMAND, FORMATS.demand.columns), state).map((r) => r.record))
    if (!state.prices.length) set({ prices: SAMPLE_PRICES, suppliers: SAMPLE_SUPPLIERS })
    if (!state.warehouses.length) set({ warehouses: SEED_WAREHOUSES })
    if (!state.company) set({ company: SAMPLE_COMPANY })
    if (!state.taxCodes.length) set({ taxCodes: SAMPLE_TAX_CODES, terms: SAMPLE_TERMS })
    if (!state.accounts.length) set({ accounts: SAMPLE_ACCOUNTS })
    if (!state.roles.length) set({ roles: SAMPLE_ROLES, users: SAMPLE_USERS, rules: SAMPLE_RULES })
    // Weights, HSN and GST tax codes are not in the BOM file: test values (as in db/demo.sql) for costing and invoices
    const tax = (code: string) => SAMPLE_ITEM_TAX[code] ?? {}
    set({ items: state.items.map((i) => ({ ...i, std_weight_kg: i.std_weight_kg ?? SAMPLE_WEIGHTS[i.code], hsn: i.hsn ?? tax(i.code).hsn, tax_code: i.tax_code ?? tax(i.code).tax_code })) }, 'Sample data loaded: SR130 Beam BOM (7 parts) and demand DEM-001 for 500')
  },

  /** A costed Draft quotation for one finished good. Returns its number. */
  createQuote(v: Record<string, string>) {
    const customer = state.customers.find((c) => c.code === v.customer_code)
    const qty = Number(v.qty)
    const rateText = [v.fab_rate_per_kg, v.overhead_pct, v.margin_pct]
    const error =
      !customer ? 'Choose a customer'
      : !finishedGoods(state.bom).includes(v.item_code) ? `${v.item_code || 'The item'} has no bill of materials`
      : !(qty > 0) ? 'Quantity must be more than 0'
      : rateText.some((x) => !x?.trim() || !(Number(x) >= 0)) ? 'Fabrication rate, overhead and margin must be numbers of 0 or more'
      : undefined
    if (error) throw new Error(error)
    const rates = ratesOf(v as unknown as Partial<Rates>)!
    const costing = costQuote(state, v.item_code, qty, rates)
    if (costing.price === undefined) throw new Error(`${v.item_code} cannot be costed: ${costing.missing.join('; ')}`)
    const q: Quotation = {
      no: nextNo('QT', state.quotations.map((x) => x.no)), customer_code: customer!.code, customer_name: customer!.name, quote_date: today(),
      valid_until: v.valid_until || undefined, due_date: v.due_date || undefined, ...rates, status: 'Draft',
      lines: [{ item_code: v.item_code, qty, price: costing.price, costing }],
    }
    set({ quotations: [...state.quotations, q] }, `${q.no}: ${qty} ${v.item_code} quoted to ${customer!.name} at ${fmtMoney(costing.price)} each`)
    return q.no
  },

  setQuoteStatus(no: string, status: 'Sent' | 'Lost') {
    set({ quotations: state.quotations.map((q) => (q.no === no ? { ...q, status } : q)) }, `${no} ${status.toLowerCase()}`)
  },

  /** Accepted quotation -> a Confirmed sales order with its lines and prices. Returns the order number. */
  acceptQuote(no: string, v: Record<string, string> = {}) {
    const q = state.quotations.find((x) => x.no === no)
    if (!q || !['Draft', 'Sent'].includes(q.status)) throw new Error(`Quotation ${no} cannot be accepted while it is ${q?.status ?? 'unknown'}`)
    const due = v.due_date || q.due_date
    if (!due) throw new Error('Give the date the customer needs it by')
    const so: SalesOrder = {
      no: nextNo('SO', state.salesOrders.map((o) => o.no)), customer_code: q.customer_code, customer_name: q.customer_name, quotation_no: q.no,
      customer_ref: v.customer_ref || undefined, order_date: today(), due_date: due, status: 'Confirmed',
      lines: q.lines.map(({ item_code, qty, price }) => ({ item_code, qty, price })),
    }
    set(
      { quotations: state.quotations.map((x) => (x === q ? { ...x, status: 'Accepted' as const } : x)), ...withOrders([...state.salesOrders, so], 'Sales order added') },
      `${no} accepted: sales order ${so.no}`,
    )
    return so.no
  },

  /** A sales order without a quotation (e.g. a repeat order). Returns its number. */
  createSalesOrder(v: Record<string, string>) {
    const customer = state.customers.find((c) => c.code === v.customer_code)
    const qty = Number(v.qty)
    const error =
      !customer ? 'Choose a customer'
      : !finishedGoods(state.bom).includes(v.item_code) ? `${v.item_code || 'The item'} has no bill of materials`
      : !(qty > 0) ? 'Quantity must be more than 0'
      : !/^\d{4}-\d{2}-\d{2}$/.test(v.due_date ?? '') ? 'Give the due date'
      : undefined
    if (error) throw new Error(error)
    const so: SalesOrder = {
      no: nextNo('SO', state.salesOrders.map((o) => o.no)), customer_code: customer!.code, customer_name: customer!.name,
      customer_ref: v.customer_ref || undefined, order_date: today(), due_date: v.due_date, status: 'Confirmed', lines: [{ item_code: v.item_code, qty }],
    }
    set(withOrders([...state.salesOrders, so], 'Sales order added'), `${so.no}: ${qty} ${v.item_code} for ${customer!.name}`)
    return so.no
  },

  /**
   * Sales invoice for a whole Confirmed sales order: the goods leave the FG store with it (the invoice goes with the
   * delivery) and the order is Shipped. GST by the customer's state. Returns the invoice number.
   */
  invoiceSale(soNo: string, v: Record<string, string> = {}) {
    const so = state.salesOrders.find((o) => o.no === soNo)
    if (!so || so.status !== 'Confirmed') throw new Error(`Sales order ${soNo} cannot be invoiced while it is ${so?.status ?? 'unknown'}`)
    const customer = state.customers.find((c) => c.code === so.customer_code)
    const supply = supplyOf(state.company, so.customer_name, customer?.state)
    const itemOf = new Map(state.items.map((i) => [i.code, i]))
    const lines = so.lines.map((l, i) => {
      const price = given(v[`price_${i}`]) ?? l.price
      if (price === undefined) throw new Error(`Give the price of ${l.item_code}`)
      return invoiceLine(itemOf.get(l.item_code), state.taxCodes, l.qty, price, supply)
    })
    const no = nextNo('SI', state.invoices.map((x) => x.no))
    const fg = whOf('Finished goods')
    const c = change()
    try {
      lines.forEach((l) => c.take(l.item_code, l.qty, 'Available', { type: 'Sales invoice', doc: no }, fg))
    } catch (e) {
      throw new Error(`Not enough available stock in ${whName(fg)} to invoice ${soNo}: ${(e as Error).message}. Complete its production first.`)
    }
    const date = v.date || today()
    const inv: Invoice = {
      no, kind: 'Sales', party_code: customer?.code, party_name: so.customer_name, party_state: customer!.state!, supply, date,
      terms: customer?.payment_terms, due_date: dueOf(date, customer?.payment_terms, state.terms), order_no: soNo, status: 'Open', lines,
    }
    // The order keeps the price it was invoiced at (an order entered without a price gets one)
    const salesOrders = state.salesOrders.map((o) => (o === so ? { ...o, status: 'Shipped' as const, lines: o.lines.map((l, i) => ({ ...l, price: lines[i].price })) } : o))
    set({ ...c.saved(), invoices: [...state.invoices, inv], salesOrders, demand: demandOf(salesOrders) }, `${no}: ${soNo} invoiced to ${so.customer_name} (${supply}), goods shipped`)
    return no
  },

  /**
   * Supplier invoice for a received purchase order, checked against the PO price and the pieces accepted at the
   * goods receipt (three-way match). A difference blocks it until it is released. Returns the invoice number.
   */
  invoicePurchase(poNo: string, v: Record<string, string> = {}) {
    const pos = purchasesOf(poNo)
    if (!pos.length || pos.some((o) => o.status !== 'Received')) throw new Error(`Purchase order ${poNo} must be received before its invoice is entered`)
    if (state.invoices.some((x) => x.kind === 'Purchase' && x.order_no === poNo)) throw new Error(`${poNo} already has an invoice`)
    if (!v.supplier_invoice_no?.trim()) throw new Error('Give the supplier invoice number')
    const supplier = state.suppliers.find((x) => x.code === pos[0].supplier_code)
    const supply = supplyOf(state.company, pos[0].supplier_name ?? 'The supplier', supplier?.state)
    const itemOf = new Map(state.items.map((i) => [i.code, i]))
    const lines = pos.map((o) => {
      const received = acceptedPieces(poNo, o)
      const price = given(v[`price_${o.item_code}`]) ?? o.price
      if (price === undefined) throw new Error(`Give the price of ${o.item_code}`)
      const item = itemOf.get(o.item_code)
      const line = { ...invoiceLine(item, state.taxCodes, given(v[`qty_${o.item_code}`]) ?? received, price, supply), uom: pieceUnit(item), ordered_price: o.price, received }
      return { ...line, note: matchNote(line) }
    })
    const date = v.date || today()
    const inv: Invoice = {
      no: nextNo('PI', state.invoices.map((x) => x.no)), kind: 'Purchase', party_code: supplier?.code, party_name: pos[0].supplier_name ?? '',
      party_state: supplier!.state!, supply, date, terms: supplier?.payment_terms, due_date: dueOf(date, supplier?.payment_terms, state.terms),
      order_no: poNo, supplier_invoice_no: v.supplier_invoice_no.trim(), status: lines.some((l) => l.note) ? 'Blocked' : 'Open', lines,
    }
    set({ invoices: [...state.invoices, inv] }, `${inv.no}: supplier invoice ${inv.supplier_invoice_no} for ${poNo}${inv.status === 'Blocked' ? ', blocked: does not match' : ', matched'}`)
    return inv.no
  },

  /**
   * Receipt from the customer (sales invoice) or payment to the supplier (purchase invoice), at most what is still
   * open; a blocked purchase invoice cannot be paid. Returns the receipt / payment number.
   */
  settle(invoiceNo: string, v: Record<string, string> = {}) {
    const x = state.invoices.find((i) => i.no === invoiceNo)
    if (!x) throw new Error(`Invoice ${invoiceNo} was not found`)
    if (x.status === 'Blocked') throw new Error(`${invoiceNo} is blocked: release it before paying`)
    const { outstanding } = settled(x, state.settlements)
    const amount = given(v.amount) ?? outstanding
    if (!(amount > 0) || amount > outstanding) throw new Error(`Amount must be more than 0 and at most ${outstanding}`)
    const date = v.date || today()
    if (date < x.date) throw new Error(`The date cannot be before the invoice date (${x.date})`)
    const kind = x.kind === 'Sales' ? 'Receipt' : 'Payment'
    const s: Settlement = {
      no: nextNo(kind === 'Receipt' ? 'RC' : 'PY', state.settlements.map((y) => y.no)), kind, invoice_no: x.no, party_code: x.party_code,
      party_name: x.party_name, date, amount, reference: v.reference || undefined,
    }
    set({ settlements: [...state.settlements, s] }, `${s.no}: ${fmtMoney(amount)} ${kind === 'Receipt' ? 'received from' : 'paid to'} ${x.party_name} against ${x.no}`)
    return s.no
  },

  /** Blocked purchase invoice -> Open: the difference is accepted. */
  releaseInvoice(no: string) {
    set({ invoices: state.invoices.map((x) => (x.no === no && x.status === 'Blocked' ? { ...x, status: 'Open' as const } : x)) }, `${no} released for payment`)
  },

  /** Shipped sales order -> Closed. */
  closeSalesOrder(no: string) {
    set({ salesOrders: state.salesOrders.map((o) => (o.no === no ? { ...o, status: 'Closed' as const } : o)) }, `${no} closed`)
  },

  importBom(records: BomRecord[]) {
    const byCode = new Map(state.items.map((i) => [i.code, i]))
    // The BOM file has no weight, HSN or tax code: an item keeps the ones it had
    records.flatMap((r) => r.items).forEach((i) => {
      const old = byCode.get(i.code)
      byCode.set(i.code, { ...i, std_weight_kg: i.std_weight_kg ?? old?.std_weight_kg, hsn: i.hsn ?? old?.hsn, tax_code: i.tax_code ?? old?.tax_code })
    })
    const lines = records.flatMap((r) => r.line ?? [])
    const parents = new Set(lines.map((l) => l.parent_code))
    set(
      { items: [...byCode.values()], bom: [...state.bom.filter((b) => !parents.has(b.parent_code)), ...lines], stale: outOfDate('BOM uploaded') },
      `BOM uploaded: ${records.length} rows`,
    )
  },

  /** Demand upload: each Demand ID becomes a Confirmed sales order; an open order with that customer reference is updated. */
  importDemand(demand: Demand[]) {
    const orders = [...state.salesOrders]
    let added = 0
    for (const d of demand) {
      const i = orders.findIndex((o) => o.status === 'Confirmed' && o.customer_ref === d.id)
      const old = orders[i]
      const so: SalesOrder = {
        ...(old ?? { no: nextNo('SO', orders.map((o) => o.no)), order_date: today(), status: 'Confirmed' }),
        customer_code: state.customers.find((c) => c.name === d.customer_name)?.code, customer_name: d.customer_name, customer_ref: d.id, due_date: d.due_date,
        lines: [{ item_code: d.item_code, qty: d.qty, price: old?.lines.find((l) => l.item_code === d.item_code)?.price }],
      }
      if (old) orders[i] = so
      else (orders.push(so), added++)
    }
    set(withOrders(orders, 'Demand uploaded'), `Demand uploaded: ${added} new and ${demand.length - added} updated sales orders`)
  },

  importStock(lines: StockLine[]) {
    // An upload sets available stock per item and warehouse; the difference is logged as a movement
    const keyOf = (s: StockLine) => `${s.item_code}@${s.warehouse}`
    const incoming = new Set(lines.map(keyOf))
    const kept = state.stock.filter((s) => !(incoming.has(keyOf(s)) && statusOf(s) === 'Available'))
    const moves: Movement[] = lines.flatMap((l, i) => {
      const old = state.stock.find((s) => keyOf(s) === keyOf(l) && statusOf(s) === 'Available')
      const qty = clean(Number(l.on_hand) - Number(old?.on_hand ?? 0))
      return qty ? [{ id: state.movements.length + i + 1, date: today(), item_code: l.item_code, warehouse: l.warehouse, status: 'Available' as const, qty, type: 'Stock upload', doc_no: 'Upload' }] : []
    })
    set({ stock: [...kept, ...lines], movements: [...state.movements, ...moves], stale: outOfDate('Stock uploaded') }, `Stock uploaded: ${lines.length} lines`)
  },
}

/** Items that are a parent in the BOM but not a component of anything. */
const finishedGoods = (bom: BomLine[]) => {
  const used = new Set(bom.map((b) => b.component_code))
  return [...new Set(bom.map((b) => b.parent_code))].filter((p) => !used.has(p)).sort()
}

export interface FormField {
  key: string; label: string; type: 'text' | 'number' | 'date' | 'select' | 'checkbox'
  value?: string // checkbox: 'yes' = ticked
  options?: { value: string; label: string }[]; suggest?: string[]; hint?: string
}
/** A form the store can save: a new record, or the input of an action. `create` returns the toast text's key; `done` the toast. */
export interface CreateForm { title: string; save: string; intro?: string; fields: FormField[]; create: (values: Record<string, string>) => string; done?: (key: string) => string }

/** New-record forms the planning store supports, by source (the real API will describe these the same way). */
export function planningForm(s: State, source: string): CreateForm | undefined {
  if (source === 'transfers') return transferForm(s)
  if (source !== 'v_quotations' && source !== 'v_sales_orders') return undefined
  const itemOf = new Map(s.items.map((i) => [i.code, i]))
  const head: FormField[] = [
    { key: 'customer_code', label: 'Customer', type: 'select', options: s.customers.map((c) => ({ value: c.code, label: `${c.code} · ${c.name}` })) },
    { key: 'item_code', label: 'Finished good', type: 'select', options: finishedGoods(s.bom).map((c) => ({ value: c, label: `${c} · ${itemOf.get(c)?.description ?? ''}` })) },
    { key: 'qty', label: 'Quantity', type: 'number' },
  ]
  if (source === 'v_sales_orders')
    return {
      title: 'New sales order',
      save: 'Confirm sales order',
      intro: 'An order without a quotation, for example a repeat order. Confirmed orders are the demand MRP plans.',
      fields: [...head, { key: 'due_date', label: 'Due date', type: 'date' }, { key: 'customer_ref', label: 'Customer reference', type: 'text' }],
      create: (v) => planning.createSalesOrder(v),
      done: (no) => `${no} confirmed. Run MRP to plan it.`,
    }
  const last = [...s.quotations].reverse().find((q) => ratesOf(q)) // rates of the latest costed quotation
  const rate = (key: keyof Rates, label: string, hint: string): FormField => ({ key, label, type: 'number', value: last?.[key] != null ? String(last[key]) : undefined, hint })
  return {
    title: 'New quotation',
    save: 'Cost and save',
    intro: 'Material is costed from the sheet layout / tube nesting for this quantity (whole standard pieces at the cheapest supplier price), fabrication per kg of finished weight, then overhead and margin.',
    fields: [
      ...head,
      { key: 'due_date', label: 'Needed by', type: 'date', hint: 'Becomes the sales order due date when accepted.' },
      { key: 'valid_until', label: 'Valid until', type: 'date' },
      rate('fab_rate_per_kg', 'Fabrication per kg', 'Per kg of finished weight.'),
      rate('overhead_pct', 'Overhead %', 'On material + fabrication.'),
      rate('margin_pct', 'Margin %', 'On cost.'),
    ],
    create: (v) => planning.createQuote(v),
    done: (no) => `${no} saved as Draft. Open it to see the costing; Accept makes the sales order.`,
  }
}

/** The sales order a planned order is for: follow its pegs up to the demand (id = sales order no, or no/line). */
function salesOrderOf(s: State, peg: string) {
  let id = peg
  for (let o = s.orders.find((x) => x.id === id); o; o = s.orders.find((x) => x.id === id)) id = o.peg
  const no = id.split('/')[0]
  return s.salesOrders.some((so) => so.no === no) ? no : undefined
}

const roleName = (code: string) => state.roles.find((r) => r.code === code)?.name ?? code

/** A typed form value as a number, or undefined when left empty. */
const given = (x?: string) => (x?.trim() ? Number(x) : undefined)

/** Unit of whole standard pieces: bars for a tube / section, sheets for a plate. */
const pieceUnit = (item?: Item) => (item?.uom === 'mm' ? 'bars' : 'sheets')

/** Standard pieces of one material of a purchase order that were accepted (received minus rejected in inspection). */
function acceptedPieces(poNo: string, o: PlannedOrder) {
  const rejected = state.inspections.filter((x) => x.po_no === poNo && x.item_code === o.item_code).reduce((n, x) => n + (x.rejected ?? 0), 0)
  return (o.buy ?? []).reduce((n, p) => n + p.count, 0) - rejected
}

/** Size of one standard piece of a raw material (mm² or mm), or undefined for anything else. */
function stdOf(item?: Item) {
  if (!item?.std_length) return undefined
  return stdMeasure(item, item.uom === 'mm')
}

/** Rows for list sessions whose source lives here (same columns as the database views). */
export function planningRows(s: State, source: string): Row[] | undefined {
  const itemOf = new Map(s.items.map((i) => [i.code, i]))
  const released = (kind: PlannedOrder['kind']) => s.orders.filter((o) => o.status !== 'Planned' && o.kind === kind)
  switch (source) {
    case 'items':
      return s.items as unknown as Row[]
    case 'v_stock':
      // An emptied In inspection / Rejected line is not shown; available lines stay (also at 0)
      return s.stock.filter((x) => Number(x.on_hand) !== 0 || statusOf(x) === 'Available').map((x) => {
        const item = itemOf.get(x.item_code)
        const std = stdOf(item)
        return { ...item, ...x, status: statusOf(x), id: `${x.item_code}@${x.warehouse}@${statusOf(x)}`, std_pieces: std ? Math.round((x.on_hand / std) * 100) / 100 : undefined }
      })
    case 'v_bom_lines':
      return s.bom.map((b, i) => {
        const p = itemOf.get(b.parent_code)
        const c = itemOf.get(b.component_code)
        const m = b.material ? itemOf.get(b.material) : undefined
        return {
          id: i, ...b, parent_description: p?.description, component_description: b.description || c?.description,
          uom: b.material ? (byLength(b) ? 'mm' : 'mm²') : c?.uom, component_type: b.material ? 'Part' : 'Sub-assembly',
          lead_time_days: c?.lead_time_days, landed_per_fg: b.material ? clean(footprint(b) * b.qty_per) : undefined,
          net_per_fg: b.material ? netPerFg(b) : undefined, std_length: m?.std_length, std_width: m?.std_width, std_thickness: m?.std_thickness,
        }
      })
    case 'v_demand': {
      const planned = new Set(s.runs[0]?.demandIds)
      // Ready to ship once every order made directly for it is completed (the rest came from stock)
      const ready = (id: string) => s.orders.filter((o) => o.peg === id).every((o) => o.status === 'Completed' || o.status === 'Closed')
      const status = (id: string) => (!planned.has(id) || s.stale ? 'Open' : ready(id) ? 'Ready to ship' : 'Planned')
      const customerOf = new Map(s.customers.map((c) => [c.name, c.code]))
      return s.demand.map((d) => ({
        customer_code: s.salesOrders.find((o) => o.no === d.sales_order_no)?.customer_code ?? customerOf.get(d.customer_name), ...d,
        item_description: itemOf.get(d.item_code)?.description, uom: itemOf.get(d.item_code)?.uom, status: status(d.id),
      }))
    }
    case 'v_quotations':
      return s.quotations.map(({ lines, ...q }) => {
        const sum = (k: 'material' | 'fabrication' | 'overhead' | 'cost') => total(lines.map((l) => l.costing?.[k]))
        return {
          ...q, items: lines.map((l) => l.item_code).join(', '), material: sum('material'), fabrication: sum('fabrication'), overhead: sum('overhead'),
          cost: sum('cost'), amount: total(lines.map((l) => (l.price == null ? undefined : l.qty * l.price))),
          sales_order_no: s.salesOrders.find((o) => o.quotation_no === q.no)?.no,
        }
      })
    case 'quotation_lines':
      return s.quotations.flatMap((q) =>
        q.lines.map((l, i) => {
          const c = l.costing
          const amount = l.price == null ? undefined : clean(l.qty * l.price)
          return {
            id: `${q.no}-${i + 1}`, quotation_no: q.no, line: i + 1, item_code: l.item_code, description: itemOf.get(l.item_code)?.description,
            qty: l.qty, uom: itemOf.get(l.item_code)?.uom, materials: c?.materials.map((m) => `${m.pieces} × ${m.item_code}`).join(', '),
            weight_kg: c?.weight_kg, material: c?.material, fabrication: c?.fabrication, overhead: c?.overhead, cost: c?.cost, margin: c?.margin,
            costed_price: c?.price, price: l.price, amount, profit: amount !== undefined && c?.cost !== undefined ? clean(amount - c.cost) : undefined,
            missing: c?.missing.join('; ') || undefined,
          }
        }),
      )
    case 'v_sales_orders':
      return s.salesOrders.map(({ lines, ...o }) => ({
        ...o, items: lines.map((l) => l.item_code).join(', '), amount: total(lines.map((l) => (l.price == null ? undefined : l.qty * l.price))),
        invoice_no: s.invoices.find((x) => x.kind === 'Sales' && x.order_no === o.no)?.no,
      }))
    case 'sales_order_costs': {
      // Price paid per standard piece: the last supplier invoice, else the purchase order, else the cheapest price
      const lastOf = <T,>(xs: T[]) => xs[xs.length - 1]
      const paid = (code: string) =>
        lastOf(s.invoices.filter((x) => x.kind === 'Purchase').flatMap((x) => x.lines).filter((l) => l.item_code === code))?.price ??
        lastOf(s.orders.filter((o) => o.kind === 'Purchase' && o.status !== 'Planned' && o.item_code === code))?.price ??
        s.prices.find((p) => p.item_code === code)?.price
      return s.salesOrders.flatMap((so) => {
        const quote = s.quotations.find((q) => q.no === so.quotation_no)
        const cuts = s.orders.filter((o) => o.operation === 'Cutting' && ['Completed', 'Closed'].includes(o.status) && salesOrderOf(s, o.peg) === so.no)
        const invoices = s.invoices.filter((x) => x.kind === 'Sales' && x.order_no === so.no)
        return orderCost({
          quoted: quote?.lines.length === 1 ? quote.lines[0].costing : undefined, rates: quote && ratesOf(quote), cuts, items: s.items, pricePerPiece: paid,
          quotedAmount: total(so.lines.map((l) => (l.price == null ? undefined : l.qty * l.price))),
          invoiced: invoices.length ? invoiceTotals(invoices.flatMap((x) => x.lines)).taxable : undefined,
        }).map((r) => ({ ...r, id: `${so.no}-${r.element}`, sales_order_no: so.no }))
      })
    }
    case 'sales_invoices':
    case 'purchase_invoices':
      return s.invoices.filter((x) => x.kind === (source === 'sales_invoices' ? 'Sales' : 'Purchase')).map((x) => {
        const { paid, outstanding } = settled(x, s.settlements)
        return {
          ...x, lines: undefined, ...invoiceTotals(x.lines), items: x.lines.map((l) => l.item_code).join(', '), paid, outstanding,
          match: x.lines.map((l) => l.note).filter(Boolean).join('; ') || undefined,
          status: x.status === 'Blocked' ? 'Blocked' : outstanding <= 0 ? 'Paid' : paid > 0 ? 'Part paid' : 'Open',
        }
      })
    case 'sales_invoice_lines':
    case 'purchase_invoice_lines':
      return s.invoices.filter((x) => x.kind === (source === 'sales_invoice_lines' ? 'Sales' : 'Purchase')).flatMap((x) =>
        x.lines.map((l, i) => ({ ...l, id: `${x.no}-${i + 1}`, invoice_no: x.no, line: i + 1, description: itemOf.get(l.item_code)?.description })),
      )
    case 'receipts':
    case 'payments':
      return s.settlements.filter((x) => x.kind === (source === 'receipts' ? 'Receipt' : 'Payment')) as unknown as Row[]
    case 'journal_entries':
      return journal(s.invoices, s.settlements, s.accounts).map(({ lines, ...e }) => ({
        ...e, debit: total(lines.map((l) => l.debit)), credit: total(lines.map((l) => l.credit)), lines_count: lines.length,
      }))
    case 'journal_lines': {
      const name = new Map(s.accounts.map((a) => [a.code, a.name]))
      return journal(s.invoices, s.settlements, s.accounts).flatMap((e) =>
        e.lines.map((l, i) => ({ ...l, id: `${e.no}-${i + 1}`, entry_no: e.no, line: i + 1, date: e.date, doc_no: e.doc_no, party_name: e.party_name, account_name: name.get(l.account) })),
      )
    }
    case 'trial_balance':
      return trialBalance(journal(s.invoices, s.settlements, s.accounts), s.accounts)
    case 'accounts': {
      const tb = trialBalance(journal(s.invoices, s.settlements, s.accounts), s.accounts)
      return s.accounts.map((a) => {
        const r = tb.find((t) => t.code === a.code)
        return { ...a, balance: r ? r.balance_dr - r.balance_cr : 0 } // + debit, − credit
      })
    }
    case 'customer_ledger':
    case 'supplier_ledger': {
      const kind = source === 'customer_ledger' ? 'Sales' : 'Purchase'
      const parties = source === 'customer_ledger' ? s.customers : s.suppliers
      return parties.map((p) => {
        const mine = s.invoices.filter((x) => x.kind === kind && x.party_code === p.code)
        const sums = mine.map((x) => settled(x, s.settlements))
        return {
          party_code: p.code, party_name: p.name, state: p.state, payment_terms: p.payment_terms, invoices: mine.length,
          invoiced: total(mine.flatMap((x) => x.lines.map((l) => l.total))), settled: total(sums.map((x) => x.paid)),
          balance: total(sums.map((x) => x.outstanding)), ...ageing(mine, s.settlements, today()),
        }
      })
    }
    case 'ledger_entries': {
      // Per party, oldest first: invoices and receipts / payments with the running balance (what the party owes / is owed)
      const docs = [
        ...s.invoices.map((x) => ({ party_code: x.party_code, party_name: x.party_name, date: x.date, doc_type: `${x.kind} invoice`, doc_no: x.no, amount: total(x.lines.map((l) => l.total))!, due_date: x.due_date })),
        ...s.settlements.map((x) => ({ party_code: x.party_code, party_name: x.party_name, date: x.date, doc_type: x.kind, doc_no: x.no, amount: -x.amount, due_date: undefined })),
      ].sort((a, b) => a.date.localeCompare(b.date) || a.doc_no.localeCompare(b.doc_no))
      const run = new Map<string, number>()
      return docs.map((d) => {
        const balance = clean((run.get(d.party_code ?? '') ?? 0) + d.amount)
        run.set(d.party_code ?? '', balance)
        return { ...d, id: d.doc_no, invoice: d.amount > 0 ? d.amount : undefined, settled: d.amount < 0 ? -d.amount : undefined, balance }
      })
    }
    case 'roles':
      return s.roles.map((r) => ({ ...r, users: s.users.filter((u) => u.role === r.code).length }))
    case 'users':
      return s.users.map((u) => ({ ...u, role_name: s.roles.find((r) => r.code === u.role)?.name }))
    case 'approval_rules':
      return s.rules.map((r) => ({ ...r, role_name: s.roles.find((x) => x.code === r.role)?.name }))
    case 'approval_requests':
      return s.approvals.map((a) => ({
        ...a, role_name: s.roles.find((x) => x.code === a.role)?.name, decided_by_name: s.users.find((u) => u.code === a.decided_by)?.name,
      }))
    case 'tax_codes':
      return s.taxCodes as unknown as Row[]
    case 'payment_terms':
      return s.terms as unknown as Row[]
    case 'sales_order_lines':
      return s.salesOrders.flatMap((o) =>
        o.lines.map((l, i) => ({
          id: `${o.no}-${i + 1}`, sales_order_no: o.no, line: i + 1, item_code: l.item_code, description: itemOf.get(l.item_code)?.description,
          qty: l.qty, uom: itemOf.get(l.item_code)?.uom, price: l.price, amount: l.price == null ? undefined : clean(l.qty * l.price),
        })),
      )
    case 'planned_orders':
      return s.orders as unknown as Row[]
    case 'production_orders':
      return released('Production').map((o) => ({
        ...o, planned_order: o.id, lines_count: o.lines?.length ?? 0, std_uom: isCutting(o) ? pieceUnit(itemOf.get(o.item_code)) : undefined,
        for_order: s.orders.find((p) => p.id === o.peg)?.order_no, sales_order_no: salesOrderOf(s, o.peg),
      }))
    case 'production_order_lines':
      return released('Production').flatMap((o) =>
        (o.lines ?? []).map((l, i) => ({ ...l, id: `${o.order_no}-${i + 1}`, order_no: o.order_no, line: i + 1, estimate: null, scrap: null })),
      )
    case 'purchase_orders': {
      const byNo = new Map<string, PlannedOrder[]>()
      released('Purchase').forEach((o) => byNo.set(o.order_no!, [...(byNo.get(o.order_no!) ?? []), o]))
      const lines = planningRows(s, 'purchase_order_lines')!
      return [...byNo].map(([no, os]) => {
        const amounts = lines.filter((l) => l.order_no === no).map((l) => l.amount as number | undefined)
        return {
          order_no: no, supplier_code: os[0].supplier_code, supplier_name: os[0].supplier_name ?? 'No supplier',
          materials: os.map((o) => o.item_code).join(', '), lines_count: amounts.length,
          amount: amounts.every((a) => a !== undefined) ? clean(amounts.reduce((n, a) => n + a!, 0)) : undefined,
          start_date: os.map((o) => o.start_date).sort()[0], due_date: os.map((o) => o.due_date).sort()[0],
          planned_order: os.map((o) => o.id).join(', '), status: os[0].status,
          invoice_no: s.invoices.find((x) => x.kind === 'Purchase' && x.order_no === no)?.no,
        }
      })
    }
    case 'purchase_order_lines': {
      const n = new Map<string, number>()
      return released('Purchase').flatMap((o) => {
        const m = itemOf.get(o.item_code)
        const std = stdOf(m)
        return (o.buy ?? []).map((p) => {
          const line = (n.get(o.order_no!) ?? 0) + 1
          n.set(o.order_no!, line)
          const measure = pieceMeasure(p)
          const share = std ? measure / std : undefined // how many standard pieces this line is worth
          return {
            id: `${o.order_no}-${line}`, order_no: o.order_no, line, item_code: o.item_code, description: m?.description ?? o.item_code,
            size: 'Standard', thickness: p.thickness, width: p.width, length: p.length, count: p.count, measure, uom: o.uom,
            price: o.price, amount: o.price != null && share !== undefined ? clean(o.price * share) : undefined,
            weight_kg: m?.std_weight_kg && share !== undefined ? clean(m.std_weight_kg * share) : undefined,
            due_date: o.due_date, planned_order: o.id,
          }
        })
      })
    }
    case 'v_goods_receipts':
      return s.receipts
    case 'inspections':
      return s.inspections.map((x) => ({
        ...x, description: itemOf.get(x.item_code)?.description, qty: clean(x.pieces * x.piece_qty),
        size: (s.orders.find((o) => o.order_no === x.po_no && o.item_code === x.item_code)?.buy ?? []).map((p) => [p.length, p.width].filter(Boolean).join('×')).join(', '),
      }))
    case 'stock_movements':
      return [...s.movements].reverse().map((m) => ({ ...m, description: itemOf.get(m.item_code)?.description, uom: itemOf.get(m.item_code)?.uom })) as unknown as Row[]
    case 'warehouses':
      return s.warehouses as unknown as Row[]
    case 'transfers':
      return s.transfers.map(({ lines, ...t }) => ({ ...t, materials: lines.map((l) => l.item_code).join(', '), lines_count: lines.length }))
    case 'transfer_lines':
      return s.transfers.flatMap((t) =>
        t.lines.map((l, i) => ({ ...l, id: `${t.no}-${i + 1}`, no: t.no, line: i + 1, description: itemOf.get(l.item_code)?.description })),
      )
    case 'suppliers':
      return s.suppliers as unknown as Row[]
    case 'customers':
      return s.customers as unknown as Row[]
    case 'item_groups':
      return groupRows(s.items)
    case 'v_supplier_prices':
      return s.prices.map((p) => {
        const item = itemOf.get(p.item_code)
        return { id: `${p.supplier_code}|${p.item_code}`, description: item?.description, uom: stdOf(item) ? 'std piece' : item?.uom, ...p }
      })
    case 'purchase_returns':
      return s.returns.map(({ lines, ...r }) => {
        const amounts = lines.map((l) => lineAmount(itemOf.get(l.item_code), l))
        return {
          ...r, materials: lines.map((l) => l.item_code).join(', '), lines_count: lines.length,
          amount: amounts.every((a) => a !== undefined) ? clean(amounts.reduce((n, a) => n + a!, 0)) : undefined,
        }
      })
    case 'purchase_return_lines':
      return s.returns.flatMap((r) =>
        r.lines.map((l, i) => {
          const m = itemOf.get(l.item_code)
          const std = stdOf(m)
          return {
            ...l, id: `${r.order_no}-${i + 1}`, order_no: r.order_no, line: i + 1, description: m?.description ?? l.item_code,
            std_pieces: std ? Math.round((l.qty / std) * 100) / 100 : undefined, amount: lineAmount(m, l),
          }
        }),
      )
  }
  return undefined
}

/** Value of returned material: the standard-piece price, pro rata. */
function lineAmount(item: Item | undefined, l: PurchaseReturn['lines'][number]) {
  const std = stdOf(item)
  return l.price != null && std ? clean((l.price * l.qty) / std) : undefined
}

export const PLANNING_SOURCES = new Set([
  'items', 'v_stock', 'v_bom_lines', 'v_demand', 'planned_orders', 'production_orders', 'production_order_lines',
  'purchase_orders', 'purchase_order_lines', 'v_goods_receipts', 'purchase_returns', 'purchase_return_lines',
  'suppliers', 'customers', 'v_supplier_prices', 'item_groups', 'inspections', 'stock_movements',
  'warehouses', 'transfers', 'transfer_lines', 'v_quotations', 'quotation_lines', 'v_sales_orders', 'sales_order_lines',
  'sales_invoices', 'sales_invoice_lines', 'purchase_invoices', 'purchase_invoice_lines', 'tax_codes', 'payment_terms',
  'roles', 'users', 'approval_rules', 'approval_requests', 'sales_order_costs',
  'receipts', 'payments', 'journal_entries', 'journal_lines', 'trial_balance', 'accounts', 'customer_ledger', 'supplier_ledger', 'ledger_entries',
])

// Status actions on the planning documents (entity `actions`, called through lib/api send)
type Action = {
  from: string[]
  run: (row: Row, values?: Record<string, string>) => void
  note: string
  form?: (row: Row) => Pick<CreateForm, 'title' | 'save' | 'intro' | 'fields'> // asks for input first
}
const ACTIONS: Record<string, Record<string, Action>> = {
  v_quotations: {
    send: { from: ['Draft'], run: (r) => planning.setQuoteStatus(String(r.no), 'Sent'), note: 'Accept it when the customer orders.' },
    accept: {
      from: ['Draft', 'Sent'],
      run: (r, v) => planning.acceptQuote(String(r.no), v),
      note: 'A confirmed sales order was made. See Sales Orders; run MRP to plan it.',
      form: (r) => ({
        title: `Accept ${String(r.no)}`,
        save: 'Make sales order',
        intro: `${String(r.customer_name)} orders ${String(r.items)} as quoted. The sales order is the demand MRP plans.`,
        fields: [
          { key: 'due_date', label: 'Due date', type: 'date', value: r.due_date ? String(r.due_date) : undefined },
          { key: 'customer_ref', label: 'Customer reference', type: 'text', hint: 'For example the customer purchase order number.' },
        ],
      }),
    },
    lose: { from: ['Draft', 'Sent'], run: (r) => planning.setQuoteStatus(String(r.no), 'Lost'), note: '' },
  },
  v_sales_orders: {
    invoice: {
      from: ['Confirmed'],
      run: (r, v) => planning.invoiceSale(String(r.no), v),
      note: 'The goods left the FG store. See Sales Invoices.',
      form: (r) => ({
        title: `Sales invoice for ${String(r.no)}`,
        save: 'Post invoice',
        intro: `${String(r.customer_name)}: the whole order is invoiced and shipped from the FG store. GST by the customer's state (same state as the company: CGST + SGST, otherwise IGST).`,
        fields: [
          { key: 'date', label: 'Invoice date', type: 'date', value: today() },
          ...state.salesOrders.find((o) => o.no === r.no)!.lines.map((l, i): FormField => ({
            key: `price_${i}`, label: `Price per unit · ${l.item_code} × ${l.qty}`, type: 'number', value: l.price != null ? String(l.price) : undefined,
          })),
        ],
      }),
    },
    close: { from: ['Shipped'], run: (r) => planning.closeSalesOrder(String(r.no)), note: '' },
  },
  purchase_invoices: {
    release: { from: ['Blocked'], run: (r) => planning.releaseInvoice(String(r.no)), note: 'The difference is accepted; the invoice can be paid.' },
    pay: settleAction('Payment'),
  },
  sales_invoices: {
    receive: settleAction('Receipt'),
  },
  approval_requests: {
    approve: decideAction(true),
    reject: decideAction(false),
  },
  purchase_orders: {
    receive: {
      from: ['Released'],
      run: (r, v) => planning.receive(String(r.order_no), v?.inspection === 'yes'),
      note: 'See Goods Receipts, Inspections and Stock On Hand.',
      form: (r) => ({
        title: `Goods receipt for ${String(r.order_no)}`,
        save: 'Post goods receipt',
        intro: `${String(r.supplier_name ?? '')} delivers ${String(r.materials ?? '')}. The whole order is received.`,
        fields: [{ key: 'inspection', label: 'Inspection required', type: 'checkbox', value: 'yes', hint: 'Ticked: the material waits in inspection and cannot be used until it is accepted.' }],
      }),
    },
    return: { from: ['Received'], run: (r) => planning.returnLeftover(String(r.order_no)), note: 'See Purchase Returns.' },
    pdf: { from: ['Released', 'Received'], run: (r) => planning.print(String(r.order_no)), note: 'Choose "Save as PDF" in the print dialog.' },
    invoice: {
      from: ['Received'],
      run: (r, v) => planning.invoicePurchase(String(r.order_no), v),
      note: 'See Purchase Invoices. A blocked invoice shows what does not match.',
      form: (r) => ({
        title: `Supplier invoice for ${String(r.order_no)}`,
        save: 'Post invoice',
        intro: `${String(r.supplier_name)}. Checked against the PO price and the pieces accepted at the goods receipt; a difference blocks the invoice.`,
        fields: [
          { key: 'supplier_invoice_no', label: 'Supplier invoice no', type: 'text' },
          { key: 'date', label: 'Invoice date', type: 'date', value: today() },
          ...purchasesOf(String(r.order_no)).flatMap((o): FormField[] => {
            const unit = pieceUnit(state.items.find((i) => i.code === o.item_code))
            return [
              { key: `qty_${o.item_code}`, label: `${o.item_code}: ${unit} invoiced`, type: 'number', value: String(acceptedPieces(String(r.order_no), o)) },
              { key: `price_${o.item_code}`, label: `${o.item_code}: price per piece`, type: 'number', value: o.price != null ? String(o.price) : undefined },
            ]
          }),
        ],
      }),
    },
  },
  purchase_returns: {
    ship: { from: ['Open'], run: (r) => planning.shipReturn(String(r.order_no)), note: 'The material was taken out of Stock On Hand.' },
  },
  inspections: {
    inspect: {
      from: ['Pending'],
      run: (r, v) => planning.inspect(String(r.no), Number(v?.accepted), v?.remark ?? ''),
      note: 'Accepted pieces are now available in Stock On Hand; rejected pieces go back on a purchase return.',
      form: (r) => ({
        title: `Inspection ${String(r.no)}`,
        save: 'Record result',
        intro: `${String(r.pieces)} × ${String(r.size)} ${String(r.item_code)} from ${String(r.supplier_name ?? 'the supplier')} (${String(r.grn_no)}).`,
        fields: [
          { key: 'accepted', label: 'Accepted pieces', type: 'number', value: String(r.pieces), hint: `Out of ${String(r.pieces)}. The rest is rejected.` },
          { key: 'remark', label: 'Remark', type: 'text' },
        ],
      }),
    },
  },
  production_orders: {
    transfer: { from: ['Released'], run: (r) => planning.transferFor(String(r.order_no)), note: 'See Transfers and Stock On Hand.' },
    complete: { from: ['Released'], run: (r) => planning.complete(String(r.order_no)), note: 'Material was issued and the made quantity added to Stock On Hand.' },
    close: { from: ['Completed'], run: (r) => planning.close(String(r.order_no)), note: '' },
  },
}

/** Approve / reject: the decider is one of the users with the rule's role (no sign-in yet). */
function decideAction(approve: boolean): Action {
  return {
    from: ['Pending'],
    run: (r, v) => planning.decide(String(r.no), approve, v),
    note: approve ? 'The purchase order is released. See Purchase Orders.' : 'Its lines are back in Planned Orders.',
    form: (r) => ({
      title: `${approve ? 'Approve' : 'Reject'} ${String(r.doc_no)}`,
      save: approve ? 'Approve' : 'Reject',
      intro: `${String(r.doc_type)} ${String(r.doc_no)} to ${String(r.party_name ?? '')} for ${String(r.amount ?? 'an unknown amount')} needs the role ${String(r.role_name ?? r.role)} (rule ${String(r.rule)}).`,
      fields: [
        { key: 'user', label: 'Decided by', type: 'select', options: state.users.filter((u) => u.role === r.role).map((u) => ({ value: u.code, label: u.name })) },
        { key: 'remark', label: 'Remark', type: 'text' },
      ],
    }),
  }
}

/** Record a receipt (sales invoice) or payment (purchase invoice); the amount defaults to what is still open. */
function settleAction(kind: Settlement['kind']): Action {
  return {
    from: ['Open', 'Part paid'],
    run: (r, v) => planning.settle(String(r.no), v),
    note: `See ${kind === 'Receipt' ? 'Receipts and the Customer Ledger' : 'Payments and the Supplier Ledger'}; the journal entry posts itself.`,
    form: (r) => ({
      title: `${kind} for ${String(r.no)}`,
      save: kind === 'Receipt' ? 'Record receipt' : 'Record payment',
      intro: `${String(r.party_name)}: ${String(r.outstanding)} still open. Bank ${kind === 'Receipt' ? 'debit, receivables credit' : 'credit, payables debit'}.`,
      fields: [
        { key: 'date', label: 'Date', type: 'date', value: today() },
        { key: 'amount', label: 'Amount', type: 'number', value: String(r.outstanding) },
        { key: 'reference', label: 'Bank reference', type: 'text' },
      ],
    }),
  }
}

export const canAct = (source: string, row: Row, action: string) => !!ACTIONS[source]?.[action]?.from.includes(String(row.status))

/** Runs a status action; returns the row's new status and where to see the effect. */
export function act(source: string, row: Row, action: string, values?: Record<string, string>) {
  const a = ACTIONS[source]?.[action]
  if (!a || !canAct(source, row, action)) throw new Error(`${action} is not possible while the status is ${String(row.status)}`)
  a.run(row, values)
  const key = (r: Row) => r.order_no ?? r.no
  const now = planningRows(state, source)?.find((r) => key(r) === key(row))
  return { status: String(now?.status ?? ''), note: a.note }
}

/** The input an action asks for before it runs (undefined: it runs at once). */
export function actionForm(source: string, row: Row, action: string) {
  return ACTIONS[source]?.[action]?.form?.(row)
}

/** New transfer: one item, in standard pieces for raw material (whole sheets / bars), else in its unit. */
function transferForm(s: State): CreateForm {
  const itemOf = new Map(s.items.map((i) => [i.code, i]))
  const inStock = [...new Set(s.stock.filter((x) => statusOf(x) === 'Available' && Number(x.on_hand) > 0).map((x) => x.item_code))]
  const whs = s.warehouses.map((w) => ({ value: w.code, label: `${w.code} · ${w.name}` }))
  return {
    title: 'New transfer',
    save: 'Move stock',
    intro: 'Moves available stock between warehouses at once. Plates and tubes move as whole standard pieces.',
    fields: [
      { key: 'item_code', label: 'Item', type: 'select', options: inStock.map((c) => ({ value: c, label: `${c} · ${itemOf.get(c)?.description ?? ''}` })) },
      { key: 'qty', label: 'Quantity', type: 'number', hint: 'Sheets / bars for raw material; otherwise in the item unit.' },
      { key: 'from', label: 'From', type: 'select', options: whs, value: warehouseFor(s.warehouses, 'Receiving') },
      { key: 'to', label: 'To', type: 'select', options: whs, value: warehouseFor(s.warehouses, 'Production') },
    ],
    create: (v) => {
      const item = itemOf.get(v.item_code)
      if (!item) throw new Error('Choose an item')
      const n = Number(v.qty)
      const std = stdOf(item)
      if (!(n > 0) || (std && !Number.isInteger(n))) throw new Error(std ? 'Quantity must be a whole number of pieces' : 'Quantity must be more than 0')
      return planning.transfer(v.from, v.to, [{ item_code: item.code, qty: std ? clean(n * std) : n, uom: item.uom, ...(std ? { pieces: n } : {}) }])
    },
    done: (no) => `${no} posted: stock moved. See Stock On Hand.`,
  }
}
