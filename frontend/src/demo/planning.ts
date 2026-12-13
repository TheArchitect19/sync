import { useEffect, useSyncExternalStore } from 'react'
import { fetchRows } from '@/lib/db'
import { runMrp, type BomLine, type Demand, type Item, type PlannedOrder, type StockLine } from './mrp'
import type { BomRecord } from './import'

// The MRP demo's in-browser "backend": inputs load from Supabase once; uploads, MRP runs and releases
// live here (a page refresh starts again from Supabase). Components only read state and call actions.

type Row = Record<string, unknown>
interface SupplierPrice { supplier_code: string; supplier_name: string; item_code: string; price: number }

export interface Run { id: string; at: string; production: number; purchase: number; exceptions: number; demandIds: string[] }

interface State {
  status: 'idle' | 'loading' | 'ready' | 'error'
  error?: string
  items: Item[]
  bom: BomLine[]
  stock: StockLine[]
  demand: Demand[]
  orders: PlannedOrder[]
  purchases: Row[] // earlier purchase orders from the database; MRP releases are added after them
  receipts: Row[] // goods receipts (GRN): earlier ones from the database, then those posted here
  prices: SupplierPrice[] // cheapest first: a released purchase goes to the first supplier of its item
  runs: Run[]
  stale: string | null // why the last run is out of date
  log: { at: string; text: string }[]
}

let state: State = { status: 'idle', items: [], bom: [], stock: [], demand: [], orders: [], purchases: [], receipts: [], prices: [], runs: [], stale: null, log: [] }
const seq = { planned: 0, MO: 0, PO: 0, GR: 0, run: 0 }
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

/** Loads the inputs from Supabase once (later calls reuse the first load). */
export function loadPlanning() {
  if (loading) return loading
  set({ status: 'loading' })
  loading = Promise.all([
    fetchRows<Item>('items', 'code'),
    fetchRows<BomLine>('bom_lines', 'id'),
    fetchRows<StockLine>('stock', 'item_code'),
    fetchRows<Demand>('v_demand', 'id'),
    fetchRows<Row>('v_purchase_orders', 'order_no'),
    fetchRows<SupplierPrice>('v_supplier_prices', 'price'),
    fetchRows<Row>('v_goods_receipts', 'no'),
  ]).then(
    ([items, bom, stock, demand, purchases, prices, receipts]) => {
      const last = (rows: Row[], key: string) => Math.max(0, ...rows.map((r) => Number(String(r[key]).slice(-5)) || 0))
      seq.PO = last(purchases, 'order_no')
      seq.GR = last(receipts, 'no')
      set({ status: 'ready', items, bom, stock, demand, purchases, receipts, prices }, `Loaded ${items.length} items, ${bom.length} BOM lines and ${demand.length} demand lines`)
    },
    (e: Error) => set({ status: 'error', error: e.message }),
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

const onHand = (code: string) => state.stock.filter((s) => s.item_code === code).reduce((n, s) => n + Number(s.on_hand), 0)

/** Adds to the item's stock line in that warehouse (or its first line, or a new line in WH-MAIN). */
function addStock(stock: StockLine[], code: string, qty: number, warehouse?: string): StockLine[] {
  const i = stock.findIndex((s) => s.item_code === code && (!warehouse || s.warehouse === warehouse))
  if (i < 0) return [...stock, { item_code: code, warehouse: warehouse ?? 'WH-MAIN', on_hand: qty }]
  return stock.map((s, j) => (j === i ? { ...s, on_hand: Number(s.on_hand) + qty } : s))
}

/** Takes from the item's stock lines in order (the caller checks there is enough). */
function takeStock(stock: StockLine[], code: string, qty: number): StockLine[] {
  let left = qty
  return stock.map((s) => {
    if (s.item_code !== code || left <= 0) return s
    const take = Math.min(left, Number(s.on_hand))
    left -= take
    return { ...s, on_hand: Number(s.on_hand) - take }
  })
}

const supplierOf = (code: string) => {
  const p = state.prices.find((x) => x.item_code === code)
  return { supplier_code: p?.supplier_code, supplier_name: p?.supplier_name }
}

export const planning = {
  runMrp(): Run {
    const kept = state.orders.filter((o) => o.status !== 'Planned') // released, received, completed, closed
    const released = kept.filter((o) => o.status === 'Released') // not arrived yet: counts as supply
    const planned = runMrp({ ...state, released, today: today(), firstId: seq.planned + 1 })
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

  /** Planned -> released production (MO-) or purchase (PO-) order. Returns how many of each. */
  release(ids: string[]) {
    const year = today().slice(2, 4)
    const count = { Production: 0, Purchase: 0 }
    const orders = state.orders.map((o) => {
      if (!ids.includes(o.id) || o.status !== 'Planned') return o
      count[o.kind]++
      const no = o.kind === 'Production' ? `MO-${year}-${pad(++seq.MO, 5)}` : `PO-${year}-${pad(++seq.PO, 5)}`
      return { ...o, status: 'Released' as const, order_no: no }
    })
    set({ orders }, `Released ${count.Production} production and ${count.Purchase} purchase order(s)`)
    return count
  },

  /** Goods receipt (GRN) for a purchase order: posts its draft receipt or a new one and adds the stock. Returns the GRN number. */
  receive(poNo: string) {
    const mrp = state.orders.find((o) => o.kind === 'Purchase' && o.order_no === poNo)
    const earlier = state.purchases.find((p) => p.order_no === poNo)
    const po = (mrp as unknown as Row | undefined) ?? earlier
    if (!po || !['Open', 'Released'].includes(String(po.status)))
      throw new Error(`Purchase order ${poNo} cannot be received while it is ${String(po?.status ?? 'unknown')}`)
    const code = String(po.item_code)
    const qty = Number(po.qty)
    const draft = state.receipts.find((r) => r.po_no === poNo && r.status === 'Draft')
    const warehouse = String(draft?.warehouse ?? state.stock.find((s) => s.item_code === code)?.warehouse ?? 'WH-MAIN')
    const supplier = mrp ? supplierOf(code) : { supplier_code: earlier?.supplier_code, supplier_name: earlier?.supplier_name }
    const no = String(draft?.no ?? `GR-${today().slice(2, 4)}-${pad(++seq.GR, 5)}`)
    const grn: Row = { ...supplier, ...draft, no, po_no: poNo, receipt_date: today(), warehouse, status: 'Posted' }
    set(
      {
        receipts: draft ? state.receipts.map((r) => (r === draft ? grn : r)) : [...state.receipts, grn],
        stock: addStock(state.stock, code, qty, warehouse),
        orders: state.orders.map((o) => (o === mrp ? { ...o, status: 'Received' as const } : o)),
        purchases: state.purchases.map((p) => (p === earlier ? { ...p, status: 'Received' } : p)),
      },
      `${no}: received ${qty} ${code} against ${poNo}`,
    )
    return no
  },

  /** Production order done: issues its BOM components from stock and adds the made quantity. */
  complete(moNo: string) {
    const mo = state.orders.find((o) => o.kind === 'Production' && o.order_no === moNo)
    if (!mo || mo.status !== 'Released') throw new Error(`Production order ${moNo} cannot be completed while it is ${mo?.status ?? 'unknown'}`)
    const need = state.bom.filter((b) => b.parent_code === mo.item_code).map((b) => ({ code: b.component_code, qty: Number(b.qty_per) * mo.qty }))
    const short = need.filter((n) => onHand(n.code) < n.qty)
    if (short.length)
      throw new Error(`Not enough stock to complete ${moNo}: ${short.map((n) => `${n.code} needs ${n.qty}, has ${onHand(n.code)}`).join('; ')}. Receive or make these first.`)
    const stock = addStock(need.reduce((st, n) => takeStock(st, n.code, n.qty), state.stock), mo.item_code, mo.qty)
    set({ stock, orders: state.orders.map((o) => (o === mo ? { ...o, status: 'Completed' as const } : o)) }, `${moNo}: ${mo.qty} ${mo.item_code} made, components issued`)
  },

  /** Completed production order -> Closed. */
  close(moNo: string) {
    const mo = state.orders.find((o) => o.kind === 'Production' && o.order_no === moNo)
    if (!mo || mo.status !== 'Completed') throw new Error(`Production order ${moNo} can be closed only after it is completed`)
    set({ orders: state.orders.map((o) => (o === mo ? { ...o, status: 'Closed' as const } : o)) }, `${moNo} closed`)
  },

  importBom(records: BomRecord[]) {
    const byCode = new Map(state.items.map((i) => [i.code, i]))
    records.forEach((r) => byCode.set(r.item.code, r.item))
    const lines = records.flatMap((r) => r.line ?? [])
    const parents = new Set(lines.map((l) => l.parent_code))
    set(
      { items: [...byCode.values()], bom: [...state.bom.filter((b) => !parents.has(b.parent_code)), ...lines], stale: outOfDate('BOM uploaded') },
      `BOM uploaded: ${records.length} rows`,
    )
  },

  importDemand(demand: Demand[]) {
    set({ demand, stale: outOfDate('Demand uploaded') }, `Demand uploaded: ${demand.length} lines`)
  },

  importStock(lines: StockLine[]) {
    const keyOf = (s: StockLine) => `${s.item_code}@${s.warehouse}`
    const incoming = new Set(lines.map(keyOf))
    set({ stock: [...state.stock.filter((s) => !incoming.has(keyOf(s))), ...lines], stale: outOfDate('Stock uploaded') }, `Stock uploaded: ${lines.length} lines`)
  },
}

/** Rows for list sessions whose source lives here (same columns as the Supabase views). */
export function planningRows(s: State, source: string): Record<string, unknown>[] | undefined {
  const itemOf = new Map(s.items.map((i) => [i.code, i]))
  const released = (kind: PlannedOrder['kind']) =>
    s.orders.filter((o) => o.status !== 'Planned' && o.kind === kind).map((o) => ({ ...o, planned_order: o.id }))
  switch (source) {
    case 'items':
      return s.items as unknown as Record<string, unknown>[]
    case 'v_stock':
      return s.stock.map((x) => ({ ...itemOf.get(x.item_code), ...x, id: `${x.item_code}@${x.warehouse}` }))
    case 'v_bom_lines':
      return s.bom.map((b, i) => {
        const p = itemOf.get(b.parent_code)
        const c = itemOf.get(b.component_code)
        return { id: i, ...b, parent_description: p?.description, component_description: c?.description, uom: c?.uom, component_type: c?.item_type, lead_time_days: c?.lead_time_days }
      })
    case 'v_demand': {
      const planned = new Set(s.runs[0]?.demandIds)
      // Ready to ship once every order made directly for it is completed (the rest came from stock)
      const ready = (id: string) => s.orders.filter((o) => o.peg === id).every((o) => o.status === 'Completed' || o.status === 'Closed')
      const status = (id: string) => (!planned.has(id) || s.stale ? 'Open' : ready(id) ? 'Ready to ship' : 'Planned')
      return s.demand.map((d) => ({ ...d, item_description: itemOf.get(d.item_code)?.description, uom: itemOf.get(d.item_code)?.uom, status: status(d.id) }))
    }
    case 'planned_orders':
      return s.orders as unknown as Record<string, unknown>[]
    case 'production_orders':
      return released('Production')
    case 'purchase_orders':
      return [
        ...s.purchases,
        ...released('Purchase').map((o) => {
          const p = s.prices.find((x) => x.item_code === o.item_code)
          return { ...o, supplier_code: p?.supplier_code, supplier_name: p?.supplier_name, price: p?.price, amount: p ? p.price * o.qty : undefined }
        }),
      ]
    case 'v_goods_receipts': {
      // one purchase order = one item, so a receipt shows its order's item and quantity
      const po = new Map<unknown, Row>([...s.purchases.map((p) => [p.order_no, p] as const), ...s.orders.map((o) => [o.order_no, o as unknown as Row] as const)])
      return s.receipts.map((r) => {
        const o = po.get(r.po_no)
        const item = itemOf.get(String(o?.item_code))
        return { ...r, item_code: o?.item_code, description: item?.description, qty: o?.qty, uom: item?.uom }
      })
    }
  }
  return undefined
}

export const PLANNING_SOURCES = new Set(['items', 'v_stock', 'v_bom_lines', 'v_demand', 'planned_orders', 'production_orders', 'purchase_orders', 'v_goods_receipts'])

// Status actions on the planning documents (entity `actions`, called through lib/api send)
type Action = { from: string[]; run: (row: Row) => void; note: string }
const ACTIONS: Record<string, Record<string, Action>> = {
  purchase_orders: { receive: { from: ['Open', 'Released'], run: (r) => planning.receive(String(r.order_no)), note: 'See Goods Receipts and Stock On Hand.' } },
  v_goods_receipts: { post: { from: ['Draft'], run: (r) => planning.receive(String(r.po_no)), note: 'See Stock On Hand.' } },
  production_orders: {
    complete: { from: ['Released'], run: (r) => planning.complete(String(r.order_no)), note: 'Components were issued and the made quantity added to Stock On Hand.' },
    close: { from: ['Completed'], run: (r) => planning.close(String(r.order_no)), note: '' },
  },
}

export const canAct = (source: string, row: Row, action: string) => !!ACTIONS[source]?.[action]?.from.includes(String(row.status))

/** Runs a status action; returns the row's new status and where to see the effect. */
export function act(source: string, row: Row, action: string) {
  const a = ACTIONS[source]?.[action]
  if (!a || !canAct(source, row, action)) throw new Error(`${action} is not possible while the status is ${String(row.status)}`)
  a.run(row)
  const key = source === 'v_goods_receipts' ? 'no' : 'order_no'
  const now = planningRows(state, source)?.find((r) => r[key] === row[key])
  return { status: String(now?.status ?? ''), note: a.note }
}
