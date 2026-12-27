// Sales order: quoted vs actual cost (root CLAUDE.md §8 step 10). Pure: no state, no UI.
// Quoted = the quotation's costing (whole standard pieces for the quoted quantity). Actual = the material issued to
// the order's completed cutting orders at the price paid per piece, pro rata (leftover stays in stock), with
// fabrication at the quoted rate on the actual weight (no shop-floor time is recorded yet) and the quoted overhead %.
import { total, type Costing, type Rates } from './costing'
import { byLength, stdMeasure, type Item, type PlannedOrder } from './mrp'
import { clean } from './nesting'

const round2 = (n: number) => Math.round(n * 100) / 100

export interface CostRow { element: string; quoted?: number; actual?: number; difference?: number; note: string }

export function orderCost(input: {
  quoted?: Costing
  quotedAmount?: number // order lines × price
  rates?: Rates
  cuts: PlannedOrder[] // completed cutting orders of the order
  items: Item[]
  pricePerPiece: (material: string) => number | undefined
  invoiced?: number // taxable amount invoiced
}): CostRow[] {
  const { quoted, rates, cuts, items, pricePerPiece } = input
  const itemOf = new Map(items.map((i) => [i.code, i]))
  const used = cuts.flatMap((o) => o.lines ?? []).map((l) => {
    const m = itemOf.get(l.material)
    const std = m ? stdMeasure(m, byLength(l)) : 0
    const price = pricePerPiece(l.material)
    return {
      money: std && price !== undefined ? (l.actual * price) / std : undefined,
      kg: std && m?.std_weight_kg ? (l.actual * m.std_weight_kg) / std : undefined,
    }
  })
  const any = used.length > 0
  const material = any ? total(used.map((u) => u.money)) : undefined
  const weight = any ? total(used.map((u) => u.kg)) : undefined
  const fabrication = weight !== undefined && rates ? clean(weight * rates.fab_rate_per_kg) : undefined
  const base = material !== undefined && fabrication !== undefined ? material + fabrication : undefined
  const overhead = base !== undefined && rates ? clean((base * rates.overhead_pct) / 100) : undefined
  const cost = base !== undefined && overhead !== undefined ? clean(base + overhead) : undefined
  const quotedMargin = input.quotedAmount !== undefined && quoted?.cost !== undefined ? clean(input.quotedAmount - quoted.cost) : undefined
  const margin = input.invoiced !== undefined && cost !== undefined ? clean(input.invoiced - cost) : undefined

  const row = (element: string, q: number | undefined, a: number | undefined, note: string): CostRow => ({
    element, quoted: q === undefined ? q : round2(q), actual: a === undefined ? a : round2(a), difference: q !== undefined && a !== undefined ? round2(a - q) : undefined, note,
  })
  return [
    row('Material', quoted?.material, material, 'Quoted: whole sheets / bars for the quoted quantity. Actual: material issued to completed cutting orders at the price paid; leftover stays in stock.'),
    row('Fabrication', quoted?.fabrication, fabrication, 'Actual weight × the quoted rate per kg (no shop-floor time recorded yet).'),
    row('Overhead', quoted?.overhead, overhead, 'Quoted overhead % on material + fabrication.'),
    row('Cost', quoted?.cost, cost, 'Material + fabrication + overhead.'),
    row('Revenue', input.quotedAmount, input.invoiced, 'Quoted: order lines at the quoted price. Actual: taxable amount invoiced.'),
    row('Margin', quotedMargin, margin, 'Revenue − cost.'),
  ]
}
