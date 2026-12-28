// Quotation costing (root CLAUDE.md §5 Sales, §8 step 6). Pure: no state, no UI.
// Material = whole standard pieces the MRP layout / nesting buys for the quoted quantity (from zero stock) × the
// cheapest supplier price; fabrication = finished weight × rate per kg; overhead on material + fabrication;
// margin on cost. A missing price, size or weight leaves the money absent and says why.
import { byLength, runMrp, stdMeasure, type BomLine, type Item, type SupplierPrice } from './mrp'
import { clean } from './nesting'

export interface Rates { fab_rate_per_kg: number; overhead_pct: number; margin_pct: number }
export interface Costing {
  materials: { item_code: string; pieces: number; price?: number; amount?: number }[] // whole standard pieces bought
  material?: number
  weight_kg?: number // finished weight of one unit
  fabrication?: number
  overhead?: number
  cost?: number
  margin?: number
  amount?: number // cost + margin
  price?: number // per unit, 2 decimals
  missing: string[] // why something is absent
}

/** Sum, or undefined when any part is absent (money absent is never 0). */
export const total = (xs: (number | undefined)[]) => (xs.some((x) => x === undefined) ? undefined : clean(xs.reduce((n: number, x) => n + x!, 0)))
const pct = (base: number | undefined, p: number) => (base === undefined ? undefined : clean((base * p) / 100))

export function costQuote(input: { items: Item[]; bom: BomLine[]; prices: SupplierPrice[] }, itemCode: string, qty: number, rates: Rates): Costing {
  if (!input.bom.some((b) => b.parent_code === itemCode)) return { materials: [], missing: [`${itemCode} has no bill of materials`] }
  const orders = runMrp({
    ...input, stock: [], released: [], today: '2000-01-01', firstId: 1,
    demand: [{ id: 'quote', customer_name: '', item_code: itemCode, qty, due_date: '2999-12-31' }],
  })
  const itemOf = new Map(input.items.map((i) => [i.code, i]))
  const missing: string[] = []

  const materials = orders.filter((o) => o.kind === 'Purchase').map((o) => {
    const pieces = (o.buy ?? []).reduce((n, p) => n + p.count, 0)
    if (!pieces || o.price == null) missing.push(`${o.item_code}: ${o.exception || 'no supplier price'}`)
    return { item_code: o.item_code, pieces, price: o.price, amount: pieces && o.price != null ? clean(o.price * pieces) : undefined }
  })

  // Finished weight: the material each part really uses (Actual), at the standard piece's weight per mm² / mm
  const kgs = orders.filter((o) => o.operation === 'Cutting').flatMap((o) => o.lines ?? []).map((l) => {
    const m = itemOf.get(l.material)
    const std = m ? stdMeasure(m, byLength(l)) : 0
    if (!m?.std_weight_kg || !std) {
      if (!missing.some((x) => x.startsWith(`${l.material}:`))) missing.push(`${l.material}: no standard piece weight`)
      return undefined
    }
    return (l.actual * m.std_weight_kg) / std
  })
  const weight = total(kgs)

  const material = total(materials.map((m) => m.amount))
  const fabrication = weight === undefined ? undefined : clean(weight * rates.fab_rate_per_kg)
  const base = total([material, fabrication])
  const overhead = pct(base, rates.overhead_pct)
  const cost = total([base, overhead])
  const margin = pct(cost, rates.margin_pct)
  const amount = total([cost, margin])
  return {
    materials, material, fabrication, overhead, cost, margin, amount, missing,
    weight_kg: weight === undefined ? undefined : Math.round((weight / qty) * 1000) / 1000,
    price: amount === undefined ? undefined : Math.round((amount / qty) * 100) / 100,
  }
}
