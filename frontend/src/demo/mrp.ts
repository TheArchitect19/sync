// MRP engine for the demo (root CLAUDE.md §6.4). Pure: no state, no UI. Sizes in mm.
// Demand -> assembly orders level by level (sub-assemblies first), each with one cutting order per raw material
// -> raw material totals -> purchases.
import { clean, nestLengths, plateLayouts, type Pattern, type PlatePart, type SheetLayout } from './nesting'

export interface Item {
  code: string
  description: string
  item_type: 'Make' | 'Buy'
  item_group?: string | null
  uom: string
  lead_time_days: number
  std_length?: number | null // raw material: standard sheet / bar size, from the BOM upload
  std_width?: number | null
  std_thickness?: number | null
  std_weight_kg?: number | null // weight of one standard piece; empty until the client gives it
  hsn?: string | null // invoices
  tax_code?: string | null // GST tax code (invoices)
}
/** One BOM row. A row with `material` is a part cut from that raw material; without it, a sub-assembly. */
export interface BomLine {
  parent_code: string
  component_code: string
  qty_per: number
  description?: string | null // section / description
  material?: string | null
  thickness?: number | null
  width?: number | null // empty or 1 = cut by length (tube, section); otherwise cut by area (plate)
  length?: number | null
  cut_allowance?: number | null // mm lost per cut (saw blade)
}
export interface StockLine { item_code: string; warehouse: string; on_hand: number; status?: 'Available' | 'In inspection' | 'Rejected' } // raw material: mm² or mm
export interface Demand { id: string; customer_name: string; item_code: string; qty: number; due_date: string; sales_order_no?: string; customer_ref?: string }
export interface SupplierPrice { supplier_code: string; supplier_name: string; item_code: string; price: number; lead_time_days: number }

/** A production order line: one BOM row of the order's item. */
export interface OrderLine {
  part: string
  description: string
  material: string // '' for a sub-assembly
  thickness: number | null
  width: number | null
  length: number | null
  qty_per: number
  cut_allowance: number
  pieces: number // needed for the order
  from_stock: number // pieces already cut, taken from stock
  net_per_fg: number // length × qty × width (+ cut allowance); no wastage is added
  actual: number // raw material for the pieces still to cut (mm² / mm), or sub-assemblies (EA)
  uom: string
}
/** A purchase line: whole standard pieces. */
export interface BuyPiece { thickness: number | null; width: number | null; length: number; count: number }

export interface PlannedOrder {
  id: string
  kind: 'Production' | 'Purchase'
  operation?: 'Assembly' | 'Cutting' // production: assembly of one BOM level, or cutting one raw material's parts for it
  item_code: string
  description: string
  uom: string
  level: number // production: BOM level (0 = finished good); purchase: -1
  lead_time_days: number
  gross: number // required
  from_stock: number
  qty: number // net = gross - from_stock
  start_date: string // order / start by
  due_date: string // needed by
  peg: string // demand id, parent planned order id (cutting: its assembly), or (purchase) the cutting orders it serves
  exception: string
  status: 'Planned' | 'Awaiting approval' | 'Released' | 'Received' | 'Completed' | 'Closed' // Awaiting approval / Received: purchase; Completed / Closed: production
  order_no?: string
  lines?: OrderLine[] // assembly: parts (pieces) and sub-assemblies; cutting: the parts cut from its material
  std_count?: number // cutting: whole standard sheets / bars its parts are cut from (layout / nesting)
  buy?: BuyPiece[] // purchase: what goes to the supplier
  patterns?: Pattern[] // purchase by length: how the new bars are cut
  offcut?: number // purchase by length: mm left in the new bars (goes to stock)
  layouts?: SheetLayout[] // purchase by sheet: how each part is laid out on the sheet (no gap)
  sheets?: number // purchase by sheet: sheets needed after stock, before rounding up
  supplier_code?: string
  supplier_name?: string
  price?: number // per standard piece
}

export interface MrpInput {
  items: Item[]
  bom: BomLine[]
  stock: StockLine[]
  demand: Demand[]
  prices: SupplierPrice[] // cheapest first
  released: PlannedOrder[] // released, not yet received / completed: count as supply (and what they use as demand)
  today: string
  firstId: number
}

export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Empty or 1 wide = a tube / section, bought by length. */
export const byLength = (l: Pick<BomLine, 'width'>) => !l.width || Number(l.width) === 1

/** Material one piece takes, cut allowance included: mm (section) or mm² (plate). */
export function footprint(l: BomLine) {
  const ca = Number(l.cut_allowance ?? 0)
  const length = Number(l.length ?? 0) + ca
  return byLength(l) ? length : length * (Number(l.width) + ca)
}

/** Client formula: length × qty × width (+ cut allowance). No wastage on top: leftover material goes to stock. */
export const netPerFg = (l: BomLine) => clean(footprint(l) * Number(l.qty_per))

/** Size of one standard piece: mm² for a plate, mm for a bar. */
export const stdMeasure = (m: Pick<Item, 'std_length' | 'std_width'>, length: boolean) =>
  Number(m.std_length ?? 0) * (length ? 1 : Number(m.std_width ?? 0))

/** Adds pieces of one plate part (merged when the part is on several orders). */
function addPart(parts: PlatePart[], l: BomLine, pieces: number) {
  const p = parts.find((x) => x.part === l.component_code)
  if (p) p.pieces = clean(p.pieces + pieces)
  else {
    const ca = Number(l.cut_allowance ?? 0)
    parts.push({ part: l.component_code, length: Number(l.length) + ca, width: Number(l.width) + ca, pieces })
  }
}

/**
 * Whole standard pieces (sheets / bars) the cut parts of some order lines of one material need: plates by sheet
 * layout (no gap), tubes nested into bars. Parts already cut (from stock) are left out.
 */
export function wholePieces(lines: OrderLine[], m: Pick<Item, 'std_length' | 'std_width'>) {
  const toCut = lines.map((l) => ({ l, n: clean(l.pieces - l.from_stock) })).filter((x) => x.n > 0)
  if (!toCut.length || !(Number(m.std_length) > 0)) return 0
  if (byLength(toCut[0].l))
    return nestLengths(toCut.flatMap(({ l, n }) => Array<number>(Math.ceil(n)).fill(Number(l.length) + l.cut_allowance)), Number(m.std_length)).full
  const parts = toCut.map(({ l, n }) => ({ part: l.part, length: Number(l.length) + l.cut_allowance, width: Number(l.width) + l.cut_allowance, pieces: n }))
  return Math.ceil(plateLayouts(parts, Number(m.std_length), Number(m.std_width)).sheets)
}

/** mm² / mm a purchase line delivers. */
export const pieceMeasure = (p: BuyPiece) => clean(p.count * p.length * (p.width ?? 1))

export function runMrp({ items, bom, stock, demand, prices, released, today, firstId }: MrpInput): PlannedOrder[] {
  const itemOf = new Map(items.map((i) => [i.code, i]))
  const available = new Map<string, number>()
  const add = (code: string, qty: number) => available.set(code, clean((available.get(code) ?? 0) + qty))
  const take = (code: string, wanted: number) => {
    const n = Math.max(0, Math.min(available.get(code) ?? 0, wanted))
    add(code, -n)
    return n
  }
  stock.forEach((s) => add(s.item_code, Number(s.on_hand)))
  // Released orders: a purchase supplies material; cutting supplies parts and uses material; assembly supplies its
  // item and uses parts and sub-assemblies
  for (const o of released) {
    if (o.kind === 'Purchase') (o.buy ?? []).forEach((p) => add(o.item_code, pieceMeasure(p)))
    else if (o.operation === 'Cutting') (o.lines ?? []).forEach((l) => (add(l.part, clean(l.pieces - l.from_stock)), add(l.material, -l.actual)))
    else (add(o.item_code, o.qty), (o.lines ?? []).forEach((l) => add(l.part, -l.pieces)))
  }

  const orders: PlannedOrder[] = []
  let seq = firstId
  const nextId = () => `PL-${String(seq++).padStart(4, '0')}`
  // Raw material needed, per material: total, the pieces (for nesting), earliest date and the orders it serves
  const needs = new Map<string, { gross: number; pieces: number[]; parts: PlatePart[]; due: string; pegs: string[]; length: boolean; thickness: number | null }>()

  const plan = (code: string, gross: number, due: string, peg: string, level: number) => {
    const item = itemOf.get(code)!
    const fromStock = take(code, gross)
    const qty = clean(gross - fromStock)
    if (qty <= 0) return
    const start = addDays(due, -item.lead_time_days)
    const exception = start < today ? 'Start date is before today' : ''
    const order: PlannedOrder = {
      id: nextId(), kind: 'Production', operation: 'Assembly', item_code: code, description: item.description, uom: item.uom, level,
      lead_time_days: item.lead_time_days, gross, from_stock: fromStock, qty, start_date: start, due_date: due, peg,
      exception, status: 'Planned', lines: [],
    }
    orders.push(order)
    const cuts = new Map<string, PlannedOrder>() // one cutting order per raw material, due when the assembly starts

    for (const l of bom.filter((b) => b.parent_code === code)) {
      const pieces = clean(qty * Number(l.qty_per))
      const part = itemOf.get(l.component_code)
      const base = {
        part: l.component_code, description: l.description || part?.description || l.component_code,
        material: l.material ?? '', thickness: l.thickness ?? null, width: l.width ?? null, length: l.length ?? null,
        qty_per: Number(l.qty_per), cut_allowance: Number(l.cut_allowance ?? 0), pieces,
      }
      if (!l.material) {
        // sub-assembly: its own production order, one level down, finished before this one starts
        order.lines!.push({ ...base, from_stock: 0, net_per_fg: Number(l.qty_per), actual: pieces, uom: part?.uom ?? 'EA' })
        plan(l.component_code, pieces, start, order.id, level + 1)
        continue
      }
      const fromParts = take(l.component_code, pieces) // parts already cut
      const toCut = clean(pieces - fromParts)
      const actual = clean(toCut * footprint(l))
      order.lines!.push({ ...base, from_stock: fromParts, net_per_fg: Number(l.qty_per), actual: pieces, uom: part?.uom ?? 'EA' })
      if (toCut <= 0) continue
      let cut = cuts.get(l.material)
      if (!cut) {
        cut = {
          id: nextId(), kind: 'Production', operation: 'Cutting', item_code: l.material, description: `Cut parts for ${code} ${item.description}`,
          uom: 'pcs', level, lead_time_days: 0, gross: 0, from_stock: 0, qty: 0, start_date: start, due_date: start, peg: order.id,
          exception, status: 'Planned', lines: [],
        }
        cuts.set(l.material, cut)
      }
      cut.lines!.push({ ...base, from_stock: fromParts, net_per_fg: netPerFg(l), actual, uom: byLength(l) ? 'mm' : 'mm²' })
      cut.gross = clean(cut.gross + pieces)
      cut.from_stock = clean(cut.from_stock + fromParts)
      cut.qty = clean(cut.qty + toCut)
      const need = needs.get(l.material) ?? { gross: 0, pieces: [], parts: [], due: start, pegs: [], length: byLength(l), thickness: l.thickness ?? null }
      need.gross = clean(need.gross + actual)
      if (need.length) for (let i = 0; i < toCut; i++) need.pieces.push(footprint(l))
      else addPart(need.parts, l, toCut)
      if (start < need.due) need.due = start
      if (!need.pegs.includes(cut.id)) need.pegs.push(cut.id)
      needs.set(l.material, need)
    }
    cuts.forEach((c) => (c.std_count = wholePieces(c.lines!, itemOf.get(c.item_code) ?? {})))
    orders.splice(orders.indexOf(order), 0, ...cuts.values()) // cut before assembling
  }

  ;[...demand].sort((a, b) => a.due_date.localeCompare(b.due_date)).forEach((d) => plan(d.item_code, Number(d.qty), d.due_date, d.id, 0))

  const purchases: PlannedOrder[] = []
  for (const [code, need] of needs) {
    const m = itemOf.get(code)!
    const price = prices.find((p) => p.item_code === code)
    const lead = price?.lead_time_days ?? m.lead_time_days
    const start = addDays(need.due, -lead)
    const thickness = m.std_thickness ?? need.thickness
    const onHand = Math.max(0, available.get(code) ?? 0)
    const std = stdMeasure(m, need.length)
    let order: Pick<PlannedOrder, 'gross' | 'from_stock' | 'qty' | 'buy' | 'patterns' | 'offcut' | 'layouts' | 'sheets'>

    if (!(std > 0)) {
      order = { gross: need.gross, from_stock: 0, qty: need.gross, buy: [] } // shown with an exception below
    } else if (need.length) {
      // stock is a total length: whole standard bars plus one remnant
      const whole = Math.floor(clean(onHand / std))
      const stockBars = [...Array<number>(whole).fill(std), clean(onHand - whole * std)]
      const n = nestLengths(need.pieces, std, stockBars)
      take(code, n.fromStock)
      const gross = clean(need.pieces.reduce((s, p) => s + p, 0))
      const buy: BuyPiece[] = n.full ? [{ thickness, width: null, length: std, count: n.full }] : []
      order = { gross, from_stock: n.fromStock, qty: clean(gross - n.fromStock), buy, patterns: n.patterns, offcut: n.offcut }
    } else {
      // sheets by layout (no gap); stock (total mm²) counts as part sheets
      const { layouts, sheets: needed } = plateLayouts(need.parts, Number(m.std_length), Number(m.std_width))
      const fromStock = take(code, need.gross)
      const sheets = Math.max(0, clean(needed - fromStock / std))
      const count = Math.ceil(sheets)
      const buy: BuyPiece[] = count ? [{ thickness, width: Number(m.std_width), length: Number(m.std_length), count }] : []
      order = { gross: need.gross, from_stock: fromStock, qty: clean(need.gross - fromStock), buy, layouts, sheets }
    }
    if (order.qty <= 0 && !order.buy?.length) continue

    purchases.push({
      id: '', kind: 'Purchase', item_code: code, description: m.description, uom: m.uom, level: -1, lead_time_days: lead,
      ...order, start_date: start, due_date: need.due, peg: need.pegs.join(', '),
      exception: !(std > 0) ? 'No standard size for this material' : !price ? 'No supplier for this material' : start < today ? 'Order date is before today' : '',
      status: 'Planned', supplier_code: price?.supplier_code, supplier_name: price?.supplier_name, price: price?.price,
    })
  }

  // Deepest level first (sub-assemblies are made before what uses them; cutting before its assembly), then the purchases
  const production = [...orders].sort((a, b) => b.level - a.level)
  return [...production, ...purchases.map((p) => ({ ...p, id: nextId() }))]
}
