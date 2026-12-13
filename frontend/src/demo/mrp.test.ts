import { describe, expect, it } from 'vitest'
import { runMrp, type BomLine, type Item, type StockLine } from './mrp'

// Seed data from root CLAUDE.md §7 / db/demo.sql
const item = (code: string, item_type: 'Make' | 'Buy', lead_time_days: number): Item => ({ code, description: code, item_type, uom: 'EA', lead_time_days })
const items = [
  item('FG-1001', 'Make', 5), item('FG-1002', 'Make', 4), item('SA-200', 'Make', 4),
  item('RM-301', 'Buy', 10), item('RM-302', 'Buy', 7), item('RM-303', 'Buy', 3), item('RM-304', 'Buy', 21),
  item('RM-401', 'Buy', 14), item('RM-402', 'Buy', 30), item('RM-403', 'Buy', 5),
]
const onHand: Record<string, number> = { 'FG-1001': 10, 'SA-200': 5, 'RM-301': 12, 'RM-302': 30, 'RM-303': 500, 'RM-402': 20, 'RM-403': 40 }
const stock: StockLine[] = Object.entries(onHand).map(([item_code, on_hand]) => ({ item_code, warehouse: 'WH-MAIN', on_hand }))
const line = (parent_code: string, component_code: string, qty_per: number): BomLine => ({ parent_code, component_code, qty_per })
const bom = [
  line('FG-1001', 'SA-200', 1), line('FG-1001', 'RM-301', 1), line('FG-1001', 'RM-302', 2), line('FG-1001', 'RM-303', 8), line('FG-1001', 'RM-304', 1),
  line('SA-200', 'RM-401', 1), line('SA-200', 'RM-402', 1), line('SA-200', 'RM-403', 1),
  line('FG-1002', 'SA-200', 1), line('FG-1002', 'RM-301', 1), line('FG-1002', 'RM-302', 1), line('FG-1002', 'RM-303', 6),
]
const demand = [
  { id: 'DEM-001', customer_name: 'Apex Controls', item_code: 'FG-1001', qty: 50, due_date: '2027-01-15' },
  { id: 'DEM-002', customer_name: 'Northline Systems', item_code: 'FG-1002', qty: 20, due_date: '2027-01-25' },
]
const base = { items, bom, stock, demand, released: [], today: '2026-12-13', firstId: 1 }

describe('runMrp', () => {
  it('plans the demo data: 14 orders, 4 production, 10 purchase, 1 exception', () => {
    const orders = runMrp(base)
    expect(orders).toHaveLength(14)
    expect(orders.filter((o) => o.kind === 'Production')).toHaveLength(4)
    expect(orders.filter((o) => o.kind === 'Purchase')).toHaveLength(10)
    expect(orders.filter((o) => o.exception).map((o) => [o.item_code, o.start_date, o.qty])).toEqual([['RM-402', '2026-12-07', 15]])
  })

  it('nets stock, offsets lead time and pegs to the parent order', () => {
    const [fg, sa] = runMrp(base)
    expect(fg).toMatchObject({ item_code: 'FG-1001', gross: 50, from_stock: 10, qty: 40, start_date: '2027-01-10', peg: 'DEM-001' })
    expect(sa).toMatchObject({ item_code: 'SA-200', gross: 40, from_stock: 5, qty: 35, due_date: '2027-01-10', peg: fg.id })
  })

  it('counts released orders as supply on the next run', () => {
    const first = runMrp(base)
    const released = first.filter((o) => o.peg === 'DEM-001' || o.item_code === 'FG-1001').slice(0, 1).map((o) => ({ ...o, status: 'Released' as const }))
    const again = runMrp({ ...base, released, firstId: 100 })
    expect(again.some((o) => o.item_code === 'FG-1001' && o.peg === 'DEM-001')).toBe(false)
  })
})
