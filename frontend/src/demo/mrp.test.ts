import { describe, expect, it } from 'vitest'
import { runMrp, type BomLine, type Item, type MrpInput, type StockLine } from './mrp'
import { nestLengths, splitArea } from './nesting'

// The client's BOM template (SR130 beam, demand 500). Standard sizes are demo values: 4000 × 1500 plates, 12000 mm tube.
const item = (code: string, item_type: 'Make' | 'Buy', uom = 'EA', std?: [number, number | null, number]): Item =>
  ({ code, description: code, item_type, uom, lead_time_days: 5, std_length: std?.[0], std_width: std?.[1], std_thickness: std?.[2] })
const items = [
  item('SR130', 'Make'),
  ...['a2295', 'a2450', 'pl2938', 'pl2939', 'pl2940', 'pl2941', 'pl2943'].map((c) => item(c, 'Make')),
  item('TSR200x100x4.0', 'Buy', 'mm', [12000, null, 4]),
  item('pl12', 'Buy', 'mm²', [4000, 1500, 12]), item('pl10', 'Buy', 'mm²', [4000, 1500, 10]), item('pl8', 'Buy', 'mm²', [4000, 1500, 8]),
]
const part = (component_code: string, material: string, thickness: number, width: number, length: number, qty_per: number, wastage: number): BomLine =>
  ({ parent_code: 'SR130', component_code, material, thickness, width, length, qty_per, wastage, cut_allowance: 0 })
const bom = [
  part('a2295', 'TSR200x100x4.0', 4, 1, 3825, 1, 0), part('a2450', 'TSR200x100x4.0', 4, 1, 242, 2, 0),
  part('pl2938', 'pl12', 12, 207, 250, 1, 0.1), part('pl2939', 'pl12', 12, 135, 207, 1, 0.1), part('pl2940', 'pl10', 10, 54, 135, 1, 0.1),
  part('pl2941', 'pl12', 12, 120, 207, 1, 0.1), part('pl2943', 'pl8', 8, 207, 250, 2, 0.1),
]
const prices = ['TSR200x100x4.0', 'pl12', 'pl10', 'pl8'].map((c) => ({ supplier_code: 'S-1', supplier_name: 'Test', item_code: c, price: 1, lead_time_days: 10 }))
const base: MrpInput = {
  items, bom, prices, stock: [], released: [], today: '2026-12-17', firstId: 1,
  demand: [{ id: 'DEM-001', customer_name: 'Test', item_code: 'SR130', qty: 500, due_date: '2027-02-15' }],
}
const stock = (item_code: string, on_hand: number): StockLine => ({ item_code, warehouse: 'WH', on_hand })
const buyOf = (input: MrpInput, code: string) => runMrp(input).find((o) => o.kind === 'Purchase' && o.item_code === code)!

describe('production order (client sheet: Planned Production Order)', () => {
  it('one order for 500 with Actual = net qty per FG × 500 per part', () => {
    const [mo, ...rest] = runMrp(base)
    expect(mo).toMatchObject({ kind: 'Production', item_code: 'SR130', qty: 500, level: 0, peg: 'DEM-001' })
    expect(mo.lines!.map((l) => [l.part, l.net_per_fg, l.actual])).toEqual([
      ['a2295', 3825, 1912500], ['a2450', 484, 242000], ['pl2938', 56925, 28462500], ['pl2939', 30739.5, 15369750],
      ['pl2940', 8019, 4009500], ['pl2941', 27324, 13662000], ['pl2943', 113850, 56925000],
    ])
    expect(rest.every((o) => o.kind === 'Purchase')).toBe(true)
  })

  it('finished goods and already-cut parts in stock reduce what is made and cut', () => {
    const [mo] = runMrp({ ...base, stock: [stock('SR130', 20), stock('a2450', 100)] })
    expect(mo).toMatchObject({ gross: 500, from_stock: 20, qty: 480 })
    expect(mo.lines!.find((l) => l.part === 'a2450')).toMatchObject({ pieces: 960, from_stock: 100, actual: 860 * 242 })
  })
})

describe('purchase (client sheet: Planned purchase order)', () => {
  it('plates: totals per material, whole standard sheets plus one sheet cut to the width still needed (rounded up)', () => {
    const sheets = (code: string) => buyOf(base, code).buy!.map((b) => `${b.count} × ${b.width}×${b.length}${b.cut ? ' cut' : ''}`)
    expect(buyOf(base, 'pl12').qty).toBe(57494250)
    expect(sheets('pl12')).toEqual(['9 × 1500×4000', '1 × 874×4000 cut'])
    expect(sheets('pl8')).toEqual(['9 × 1500×4000', '1 × 732×4000 cut'])
    expect(sheets('pl10')).toEqual(['1 × 1003×4000 cut'])
  })

  it('plates: stock (total area) is used first', () => {
    const pl12 = buyOf({ ...base, stock: [stock('pl12', 2 * 6000000)] }, 'pl12')
    expect(pl12).toMatchObject({ from_stock: 12000000, qty: 45494250 })
    expect(pl12.buy!.map((b) => [b.count, b.width])).toEqual([[7, 1500], [1, 874]])
  })

  it('tubes: real pieces nested into standard bars, the last bar cut to what it uses', () => {
    const tsr = buyOf(base, 'TSR200x100x4.0')
    expect(tsr.qty).toBe(2154500)
    expect(tsr.buy!.map((b) => [b.count, b.length, b.cut])).toEqual([[180, 12000, false], [1, 3388, true]])
    expect(tsr.offcut).toBe(8888)
    expect(tsr.patterns![0]).toMatchObject({ count: 166, cuts: [{ length: 3825, count: 3 }, { length: 242, count: 2 }], offcut: 41 })
  })

  it('one planned purchase per material, needed when production starts, with the supplier', () => {
    const orders = runMrp(base)
    const mo = orders[0]
    expect(orders.filter((o) => o.kind === 'Purchase').map((o) => o.item_code)).toEqual(['TSR200x100x4.0', 'pl12', 'pl10', 'pl8'])
    expect(buyOf(base, 'pl8')).toMatchObject({ due_date: mo.start_date, start_date: '2027-01-31', peg: mo.id, supplier_code: 'S-1' })
  })

  it('released orders count as supply on the next run', () => {
    const released = runMrp(base).map((o) => ({ ...o, status: 'Released' as const }))
    expect(runMrp({ ...base, released })).toEqual([])
  })
})

describe('multi-level BOM', () => {
  it('plans the sub-assembly first, due when its parent starts', () => {
    const multi: MrpInput = {
      ...base,
      items: [...items, item('FG-2', 'Make'), item('SA-1', 'Make')],
      bom: [{ parent_code: 'FG-2', component_code: 'SA-1', qty_per: 2 }, { ...bom[2], parent_code: 'SA-1' }],
      demand: [{ id: 'D2', customer_name: 'Test', item_code: 'FG-2', qty: 10, due_date: '2027-02-15' }],
    }
    const [sa, fg, buy] = runMrp(multi)
    expect([sa.item_code, sa.level, sa.qty, sa.peg]).toEqual(['SA-1', 1, 20, fg.id])
    expect([fg.item_code, fg.level]).toEqual(['FG-2', 0])
    expect(sa.due_date).toBe(fg.start_date)
    expect(buy).toMatchObject({ item_code: 'pl12', qty: 20 * 56925, peg: sa.id })
  })
})

describe('nesting helpers', () => {
  it('splitArea: exact multiples have no cut sheet', () => {
    expect(splitArea(12000000, 4000, 1500)).toEqual({ full: 2, cutWidth: 0 })
    expect(splitArea(5999999, 4000, 1500)).toEqual({ full: 1, cutWidth: 0 }) // remainder rounds up to a whole sheet
  })

  it('nestLengths: uses stock bars first and keeps every piece whole', () => {
    const n = nestLengths([5000, 5000, 3000], 6000, [5000])
    expect(n).toMatchObject({ fromStock: 5000, full: 1, cutLength: 3000, offcut: 1000 })
  })
})
