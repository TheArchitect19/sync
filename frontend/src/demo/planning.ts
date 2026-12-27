import { useEffect, useSyncExternalStore } from 'react'
import { fetchRows } from '@/lib/db'
import { byLength, footprint, netPerFg, pieceMeasure, runMrp, stdMeasure, type BomLine, type Demand, type Item, type PlannedOrder, type StockLine, type SupplierPrice } from './mrp'
import { clean } from './nesting'
import { FORMATS, checkBom, checkDemand, sheetRows, type BomRecord } from './import'
import { printPurchaseOrder } from './po-document'
import { SAMPLE_BOM, SAMPLE_CUSTOMERS, SAMPLE_DEMAND, SAMPLE_PRICES, SAMPLE_SUPPLIERS } from './sample'
import { groupRows } from './item-groups'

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
  lines: { item_code: string; qty: number; uom: string; price?: number }[] // qty in mm² (plate) / mm (tube)
}

interface State {
  status: 'idle' | 'loading' | 'ready' | 'error'
  error?: string
  items: Item[]
  bom: BomLine[]
  stock: StockLine[]
  demand: Demand[]
  orders: PlannedOrder[]
  receipts: Row[] // goods receipts (GRN) posted here
  returns: PurchaseReturn[]
  prices: SupplierPrice[] // cheapest first: a material is bought from the first supplier of its item
  suppliers: Supplier[]
  customers: Customer[]
  runs: Run[]
  stale: string | null // why the last run is out of date
  log: { at: string; text: string }[]
}

const EMPTY: State = { status: 'idle', items: [], bom: [], stock: [], demand: [], orders: [], receipts: [], returns: [], prices: [], suppliers: [], customers: [], runs: [], stale: null, log: [] }
let state: State = EMPTY
const seq = { planned: 0, MO: 0, PO: 0, GR: 0, RT: 0, run: 0 }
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
    fetchRows<Demand>('v_demand', 'id'),
    fetchRows<SupplierPrice>('v_supplier_prices', 'price'),
    fetchRows<Supplier>('suppliers', 'code'),
    fetchRows<Customer>('customers', 'code'),
  ]).then(
    ([items, bom, stock, demand, prices, suppliers, customers]) =>
      set({ status: 'ready', items, bom, stock, demand, prices, suppliers, customers }, `Loaded ${items.length} items, ${bom.length} BOM lines and ${demand.length} demand lines`),
    (e: Error) => {
      // No demo database (e.g. no .env.local): start from the built-in sample so the MRP can still be shown
      set({ status: 'ready' }, `Demo database not reachable (${e.message})`)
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

const onHand = (code: string) => state.stock.filter((s) => s.item_code === code).reduce((n, s) => n + Number(s.on_hand), 0)

/** Adds to the item's stock line in that warehouse (or its first line, or a new line in WH-MAIN). */
function addStock(stock: StockLine[], code: string, qty: number, warehouse?: string): StockLine[] {
  const i = stock.findIndex((s) => s.item_code === code && (!warehouse || s.warehouse === warehouse))
  if (i < 0) return [...stock, { item_code: code, warehouse: warehouse ?? 'WH-MAIN', on_hand: qty }]
  return stock.map((s, j) => (j === i ? { ...s, on_hand: clean(Number(s.on_hand) + qty) } : s))
}

/** Takes from the item's stock lines in order (the caller checks there is enough). */
function takeStock(stock: StockLine[], code: string, qty: number): StockLine[] {
  let left = qty
  return stock.map((s) => {
    if (s.item_code !== code || left <= 0) return s
    const take = Math.min(left, Number(s.on_hand))
    left = clean(left - take)
    return { ...s, on_hand: clean(Number(s.on_hand) - take) }
  })
}

const purchasesOf = (poNo: string) => state.orders.filter((o) => o.kind === 'Purchase' && o.order_no === poNo)

/** Raw material still needed by released production orders that are not completed yet. */
const reserved = (code: string) =>
  clean(state.orders.filter((o) => o.kind === 'Production' && o.status === 'Released')
    .flatMap((o) => o.lines ?? []).filter((l) => l.material === code).reduce((n, l) => n + l.actual, 0))

/** Already returned (or on an open return) for a material: in total, or against one purchase order. */
const returned = (code: string, poNo?: string) =>
  clean(state.returns.filter((r) => !poNo || r.po_no === poNo).flatMap((r) => (r.status === 'Open' || poNo ? r.lines : []))
    .filter((l) => l.item_code === code).reduce((n, l) => n + l.qty, 0))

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

  /** Planned -> released. One production order (MO-) per planned production; one purchase order (PO-) per supplier. */
  release(ids: string[]) {
    const year = today().slice(2, 4)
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
    set({ orders }, `Released ${count.Production} production and ${count.Purchase} purchase order(s)`)
    return count
  },

  /** Goods receipt (GRN) for a whole purchase order: every line's material goes into stock. Returns the GRN number. */
  receive(poNo: string) {
    const lines = purchasesOf(poNo)
    if (!lines.length || lines.some((o) => o.status !== 'Released'))
      throw new Error(`Purchase order ${poNo} cannot be received while it is ${lines[0]?.status ?? 'unknown'}`)
    const no = `GR-${today().slice(2, 4)}-${pad(++seq.GR, 5)}`
    let stock = state.stock
    for (const o of lines) {
      const warehouse = stock.find((s) => s.item_code === o.item_code)?.warehouse
      stock = addStock(stock, o.item_code, clean((o.buy ?? []).reduce((n, p) => n + pieceMeasure(p), 0)), warehouse)
    }
    const grn: Row = {
      no, po_no: poNo, supplier_code: lines[0].supplier_code, supplier_name: lines[0].supplier_name, receipt_date: today(),
      warehouse: stock.find((s) => s.item_code === lines[0].item_code)?.warehouse, materials: lines.map((o) => o.item_code).join(', '), status: 'Posted',
    }
    set(
      { receipts: [...state.receipts, grn], stock, orders: state.orders.map((o) => (lines.includes(o) ? { ...o, status: 'Received' as const } : o)) },
      `${no}: received ${lines.map((o) => o.item_code).join(', ')} against ${poNo}`,
    )
    return no
  },

  /** Production order done: issues cut parts and raw material (Actual) or sub-assemblies, and adds the made quantity. */
  complete(moNo: string) {
    const mo = state.orders.find((o) => o.kind === 'Production' && o.order_no === moNo)
    if (!mo || mo.status !== 'Released') throw new Error(`Production order ${moNo} cannot be completed while it is ${mo?.status ?? 'unknown'}`)
    const need = new Map<string, number>()
    const add = (code: string, qty: number) => qty > 0 && need.set(code, clean((need.get(code) ?? 0) + qty))
    for (const l of mo.lines ?? []) {
      if (l.material) {
        add(l.part, l.from_stock)
        add(l.material, l.actual)
      } else add(l.part, l.pieces)
    }
    const short = [...need].filter(([code, qty]) => onHand(code) < qty)
    if (short.length)
      throw new Error(`Not enough stock to complete ${moNo}: ${short.map(([code, qty]) => `${code} needs ${qty}, has ${onHand(code)}`).join('; ')}. Receive or make these first.`)
    const stock = addStock([...need].reduce((st, [code, qty]) => takeStock(st, code, qty), state.stock), mo.item_code, mo.qty)
    set({ stock, orders: state.orders.map((o) => (o === mo ? { ...o, status: 'Completed' as const } : o)) }, `${moNo}: ${mo.qty} ${mo.item_code} made, material issued`)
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
    const rt: PurchaseReturn = { order_no: no, po_no: poNo, supplier_code: lines[0].supplier_code, supplier_name: lines[0].supplier_name, return_date: today(), status: 'Open', lines: back }
    set({ returns: [...state.returns, rt] }, `${no}: return of ${back.map((l) => `${l.qty} ${l.uom} ${l.item_code}`).join(', ')} to ${rt.supplier_name ?? 'supplier'}`)
    return no
  },

  /** Open return -> Shipped: the material leaves stock. */
  shipReturn(rtNo: string) {
    const rt = state.returns.find((r) => r.order_no === rtNo)
    if (!rt || rt.status !== 'Open') throw new Error(`Return ${rtNo} cannot be sent while it is ${rt?.status ?? 'unknown'}`)
    const short = rt.lines.filter((l) => onHand(l.item_code) < l.qty)
    if (short.length) throw new Error(`Not enough stock to send ${rtNo}: ${short.map((l) => `${l.item_code} needs ${l.qty}, has ${onHand(l.item_code)}`).join('; ')}`)
    const stock = rt.lines.reduce((st, l) => takeStock(st, l.item_code, l.qty), state.stock)
    set({ stock, returns: state.returns.map((r) => (r === rt ? { ...r, status: 'Shipped' as const } : r)) }, `${rtNo} sent back to ${rt.supplier_name ?? 'supplier'}`)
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
    planning.importDemand(checkDemand(sheetRows(SAMPLE_DEMAND, FORMATS.demand.columns), state).map((r) => r.record))
    if (!state.prices.length) set({ prices: SAMPLE_PRICES, suppliers: SAMPLE_SUPPLIERS })
    if (!state.customers.length) set({ customers: SAMPLE_CUSTOMERS })
    set({}, 'Sample data loaded: SR130 Beam BOM (7 parts) and demand DEM-001 for 500')
  },

  importBom(records: BomRecord[]) {
    const byCode = new Map(state.items.map((i) => [i.code, i]))
    records.flatMap((r) => r.items).forEach((i) => byCode.set(i.code, i))
    const lines = records.flatMap((r) => r.line ?? [])
    const parents = new Set(lines.map((l) => l.parent_code))
    set(
      { items: [...byCode.values()], bom: [...state.bom.filter((b) => !parents.has(b.parent_code)), ...lines], stale: outOfDate('BOM uploaded') },
      `BOM uploaded: ${records.length} rows`,
    )
  },

  /** One new demand line for a finished good that has a BOM. Same checks as the upload. */
  addDemand(values: Record<string, string>) {
    const [row] = checkDemand([{ 'Demand ID': values.id, Customer: values.customer_name, 'FG Code': values.item_code, Quantity: values.qty, 'Due date': values.due_date }], state)
    const error =
      row.error ??
      (state.demand.some((d) => d.id === row.record.id) ? `Demand ID ${row.record.id} already exists`
      : !finishedGoods(state.bom).includes(row.record.item_code) ? `${row.record.item_code} has no bill of materials`
      : undefined)
    if (error) throw new Error(error)
    set({ demand: [...state.demand, row.record], stale: outOfDate('Demand added') }, `Demand ${row.record.id} added: ${row.record.item_code} × ${row.record.qty}`)
    return row.record.id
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

/** Items that are a parent in the BOM but not a component of anything. */
const finishedGoods = (bom: BomLine[]) => {
  const used = new Set(bom.map((b) => b.component_code))
  return [...new Set(bom.map((b) => b.parent_code))].filter((p) => !used.has(p)).sort()
}

export interface FormField { key: string; label: string; type: 'text' | 'number' | 'date' | 'select'; value?: string; options?: { value: string; label: string }[]; suggest?: string[] }
export interface CreateForm { title: string; save: string; fields: FormField[]; create: (values: Record<string, string>) => string }

/** New-record forms the planning store supports, by source (the real API will describe these the same way). */
export function planningForm(s: State, source: string): CreateForm | undefined {
  if (source !== 'v_demand') return undefined
  const itemOf = new Map(s.items.map((i) => [i.code, i]))
  const last = Math.max(0, ...s.demand.map((d) => Number(d.id.match(/(\d+)$/)?.[1] ?? 0)))
  return {
    title: 'New demand line',
    save: 'Add demand line',
    fields: [
      { key: 'id', label: 'Demand ID', type: 'text', value: `DEM-${String(last + 1).padStart(3, '0')}` },
      { key: 'customer_name', label: 'Customer', type: 'text', suggest: [...new Set(s.demand.map((d) => d.customer_name))] },
      { key: 'item_code', label: 'Finished good', type: 'select', options: finishedGoods(s.bom).map((c) => ({ value: c, label: `${c} · ${itemOf.get(c)?.description ?? ''}` })) },
      { key: 'qty', label: 'Quantity', type: 'number' },
      { key: 'due_date', label: 'Due date', type: 'date' },
    ],
    create: (values) => planning.addDemand(values),
  }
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
      return s.stock.map((x) => {
        const item = itemOf.get(x.item_code)
        const std = stdOf(item)
        return { ...item, ...x, id: `${x.item_code}@${x.warehouse}`, std_pieces: std ? Math.round((x.on_hand / std) * 100) / 100 : undefined }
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
        customer_code: customerOf.get(d.customer_name), ...d,
        item_description: itemOf.get(d.item_code)?.description, uom: itemOf.get(d.item_code)?.uom, status: status(d.id),
      }))
    }
    case 'planned_orders':
      return s.orders as unknown as Row[]
    case 'production_orders':
      return released('Production').map((o) => ({ ...o, planned_order: o.id, lines_count: o.lines?.length ?? 0 }))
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
  'suppliers', 'customers', 'v_supplier_prices', 'item_groups',
])

// Status actions on the planning documents (entity `actions`, called through lib/api send)
type Action = { from: string[]; run: (row: Row) => void; note: string }
const ACTIONS: Record<string, Record<string, Action>> = {
  purchase_orders: {
    receive: { from: ['Released'], run: (r) => planning.receive(String(r.order_no)), note: 'See Goods Receipts and Stock On Hand.' },
    return: { from: ['Received'], run: (r) => planning.returnLeftover(String(r.order_no)), note: 'See Purchase Returns.' },
    pdf: { from: ['Released', 'Received'], run: (r) => planning.print(String(r.order_no)), note: 'Choose "Save as PDF" in the print dialog.' },
  },
  purchase_returns: {
    ship: { from: ['Open'], run: (r) => planning.shipReturn(String(r.order_no)), note: 'The material was taken out of Stock On Hand.' },
  },
  production_orders: {
    complete: { from: ['Released'], run: (r) => planning.complete(String(r.order_no)), note: 'Material was issued and the made quantity added to Stock On Hand.' },
    close: { from: ['Completed'], run: (r) => planning.close(String(r.order_no)), note: '' },
  },
}

export const canAct = (source: string, row: Row, action: string) => !!ACTIONS[source]?.[action]?.from.includes(String(row.status))

/** Runs a status action; returns the row's new status and where to see the effect. */
export function act(source: string, row: Row, action: string) {
  const a = ACTIONS[source]?.[action]
  if (!a || !canAct(source, row, action)) throw new Error(`${action} is not possible while the status is ${String(row.status)}`)
  a.run(row)
  const now = planningRows(state, source)?.find((r) => r.order_no === row.order_no)
  return { status: String(now?.status ?? ''), note: a.note }
}
