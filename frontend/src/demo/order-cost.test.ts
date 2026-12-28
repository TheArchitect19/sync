import { describe, expect, it } from 'vitest'
import { orderCost } from './order-cost'
import type { Item, PlannedOrder } from './mrp'

const plate: Item = { code: 'PL', description: 'Plate', item_type: 'Buy', uom: 'mm²', lead_time_days: 0, std_length: 1000, std_width: 1000, std_weight_kg: 78.5 }
const cut = {
  kind: 'Production', operation: 'Cutting', status: 'Completed',
  lines: [{ part: 'p1', material: 'PL', width: 100, length: 100, pieces: 20, from_stock: 0, actual: 200000 }],
} as unknown as PlannedOrder
const quoted = { materials: [], material: 50, fabrication: 157, overhead: 20.7, cost: 227.7, missing: [] }
const rates = { fab_rate_per_kg: 10, overhead_pct: 10, margin_pct: 20 }

describe('quoted vs actual cost of a sales order', () => {
  it('actual material = what was cut at the price paid, pro rata; fabrication on the actual weight at the quoted rate', () => {
    const rows = orderCost({ quoted, quotedAmount: 300, rates, cuts: [cut], items: [plate], pricePerPiece: () => 50, invoiced: 300 })
    expect(rows.map((r) => [r.element, r.quoted, r.actual, r.difference])).toEqual([
      ['Material', 50, 10, -40], // quoted a whole sheet; 0.2 of it was used, the rest stays in stock
      ['Fabrication', 157, 157, 0], // 0.2 m² × 78.5 kg = 15.7 kg × 10
      ['Overhead', 20.7, 16.7, -4],
      ['Cost', 227.7, 183.7, -44],
      ['Revenue', 300, 300, 0],
      ['Margin', 72.3, 116.3, 44],
    ])
  })

  it('nothing cut yet or no price: actual stays absent', () => {
    expect(orderCost({ quoted, quotedAmount: 300, rates, cuts: [], items: [plate], pricePerPiece: () => 50 })[0].actual).toBeUndefined()
    expect(orderCost({ quoted, rates, cuts: [cut], items: [plate], pricePerPiece: () => undefined }).find((r) => r.element === 'Cost')!.actual).toBeUndefined()
  })
})
