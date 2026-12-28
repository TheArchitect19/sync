import { describe, expect, it } from 'vitest'
import { runMrp, type BomLine, type Item, type MrpInput, type StockLine } from './mrp'
import { gridFit, nestLengths, plateLayouts } from './nesting'

// The client's BOM template (SR130 beam, demand 500). Standard sizes: 3000 × 1250 plates, 12000 mm tube.
const item = (code: string, item_type: 'Make' | 'Buy', uom = 'EA', std?: [number, number | null, number]): Item =>
  ({ code, description: code, item_type, uom, lead_time_days: 5, std_length: std?.[0], std_width: std?.[1], std_thickness: std?.[2] })
const items = [
  item('SR130', 'Make'),
  ...['a2295', 'a2450', 'pl2938', 'pl2939', 'pl2940', 'pl2941', 'pl2943'].map((c) => item(c, 'Make')),
  item('TSR200x100x4.0', 'Buy', 'mm', [12000, null, 4]),
  item('pl12', 'Buy', 'mm²', [3000, 1250, 12]), item('pl10', 'Buy', 'mm²', [3000, 1250, 10]), item('pl8', 'Buy', 'mm²', [3000, 1250, 8]),
]
const part = (component_code: string, material: string, thickness: number, width: number, length: number, qty_per: number): BomLine =>
  ({ parent_code: 'SR130', component_code, material, thickness, width, length, qty_per, cut_allowance: 0 })
const bom = [
  part('a2295', 'TSR200x100x4.0', 4, 1, 3825, 1), part('a2450', 'TSR200x100x4.0', 4, 1, 242, 2),
  part('pl2938', 'pl12', 12, 207, 250, 1), part('pl2939', 'pl12', 12, 135, 207, 1), part('pl2940', 'pl10', 10, 54, 135, 1),
  part('pl2941', 'pl12', 12, 120, 207, 1), part('pl2943', 'pl8', 8, 207, 250, 2),
]
const prices = ['TSR200x100x4.0', 'pl12', 'pl10', 'pl8'].map((c) => ({ supplier_code: 'S-1', supplier_name: 'Test', item_code: c, price: 1, lead_time_days: 10 }))
const base: MrpInput = {
  items, bom, prices, stock: [], released: [], today: '2026-12-17', firstId: 1,
  demand: [{ id: 'DEM-001', customer_name: 'Test', item_code: 'SR130', qty: 500, due_date: '2027-02-15' }],
}
const stock = (item_code: string, on_hand: number): StockLine => ({ item_code, warehouse: 'WH', on_hand })
const buyOf = (input: MrpInput, code: string) => runMrp(input).find((o) => o.kind === 'Purchase' && o.item_code === code)!

const production = (input: MrpInput) => runMrp(input).filter((o) => o.kind === 'Production')
const assembly = (input: MrpInput) => production(input).find((o) => o.operation === 'Assembly')!
const cutting = (input: MrpInput) => production(input).filter((o) => o.operation === 'Cutting')

describe('production orders (client sheet: Planned Production Order)', () => {
  it('SR130 × 500 = 1 assembly + 4 cutting orders, cutting first', () => {
    const orders = production(base)
    expect(orders.map((o) => [o.operation, o.item_code])).toEqual([
      ['Cutting', 'TSR200x100x4.0'], ['Cutting', 'pl12'], ['Cutting', 'pl10'], ['Cutting', 'pl8'], ['Assembly', 'SR130'],
    ])
    expect(assembly(base)).toMatchObject({ item_code: 'SR130', qty: 500, level: 0, peg: 'DEM-001' })
  })

  it('cutting order per material: parts, pieces, Actual = net qty per FG × 500, whole sheets / bars; due when assembly starts', () => {
    const mo = assembly(base)
    const cuts = cutting(base)
    expect(cuts.flatMap((c) => c.lines!.map((l) => [c.item_code, l.part, l.net_per_fg, l.actual]))).toEqual([
      ['TSR200x100x4.0', 'a2295', 3825, 1912500], ['TSR200x100x4.0', 'a2450', 484, 242000],
      ['pl12', 'pl2938', 51750, 25875000], ['pl12', 'pl2939', 27945, 13972500], ['pl12', 'pl2941', 24840, 12420000],
      ['pl10', 'pl2940', 7290, 3645000], ['pl8', 'pl2943', 103500, 51750000],
    ])
    expect(cuts.map((c) => [c.qty, c.std_count])).toEqual([[1500, 181], [1500, 15], [500, 1], [1000, 14]])
    expect(cuts.every((c) => c.peg === mo.id && c.due_date === mo.start_date && c.level === 0)).toBe(true)
  })

  it('assembly uses every part in pieces and the sub-assemblies', () => {
    expect(assembly(base).lines!.map((l) => [l.part, l.actual, l.uom])).toEqual([
      ['a2295', 500, 'EA'], ['a2450', 1000, 'EA'], ['pl2938', 500, 'EA'], ['pl2939', 500, 'EA'], ['pl2940', 500, 'EA'], ['pl2941', 500, 'EA'], ['pl2943', 1000, 'EA'],
    ])
  })

  it('finished goods and already-cut parts in stock reduce what is made and cut', () => {
    const input = { ...base, stock: [stock('SR130', 20), stock('a2450', 100)] }
    expect(assembly(input)).toMatchObject({ gross: 500, from_stock: 20, qty: 480 })
    const tube = cutting(input)[0]
    expect(tube.lines!.find((l) => l.part === 'a2450')).toMatchObject({ pieces: 960, from_stock: 100, actual: 860 * 242 })
    expect(tube).toMatchObject({ gross: 1440, from_stock: 100, qty: 1340 })
  })
})

describe('purchase (client sheet: Planned purchase order)', () => {
  it('plates: each part laid out on the sheet with no gap, sheets added up per material, total rounded up', () => {
    const sheets = (code: string) => buyOf(base, code).buy!.map((b) => `${b.count} × ${b.width}×${b.length}`)
    const pl12 = buyOf(base, 'pl12')
    expect(pl12.qty).toBe(52267500) // net area, unchanged
    expect(pl12.layouts!.map((l) => [l.part, l.across, l.down, l.perSheet])).toEqual([
      ['pl2938', 12, 6, 72], ['pl2939', 22, 6, 132], ['pl2941', 25, 6, 150],
    ])
    expect(pl12.sheets).toBeCloseTo(500 / 72 + 500 / 132 + 500 / 150, 6) // 14.07
    expect(sheets('pl12')).toEqual(['15 × 1250×3000'])
    expect(sheets('pl8')).toEqual(['14 × 1250×3000']) // 1000 ÷ 72 = 13.89
    expect(sheets('pl10')).toEqual(['1 × 1250×3000']) // 500 ÷ 506 = 0.99
  })

  it('plates: stock (total area) counts as part sheets', () => {
    const pl12 = buyOf({ ...base, stock: [stock('pl12', 2 * 3750000)] }, 'pl12')
    expect(pl12).toMatchObject({ from_stock: 7500000, qty: 44767500 })
    expect(pl12.sheets).toBeCloseTo(14.0657 - 2, 3)
    expect(pl12.buy!.map((b) => [b.count, b.width])).toEqual([[13, 1250]])
  })

  it('tubes: real pieces nested into whole standard bars, offcut shown', () => {
    const tsr = buyOf(base, 'TSR200x100x4.0')
    expect(tsr.qty).toBe(2154500)
    expect(tsr.buy!.map((b) => [b.count, b.length])).toEqual([[181, 12000]])
    expect(tsr.offcut).toBe(181 * 12000 - 2154500)
    expect(tsr.patterns![0]).toMatchObject({ count: 166, cuts: [{ length: 3825, count: 3 }, { length: 242, count: 2 }], offcut: 41 })
  })

  it('one planned purchase per material, needed when its cutting order starts, with the supplier', () => {
    const orders = runMrp(base)
    const cut = cutting(base).find((o) => o.item_code === 'pl8')!
    expect(orders.filter((o) => o.kind === 'Purchase').map((o) => o.item_code)).toEqual(['TSR200x100x4.0', 'pl12', 'pl10', 'pl8'])
    expect(buyOf(base, 'pl8')).toMatchObject({ due_date: cut.start_date, start_date: '2027-01-31', peg: cut.id, supplier_code: 'S-1' })
  })

  it('released orders count as supply on the next run', () => {
    const released = runMrp(base).map((o) => ({ ...o, status: 'Released' as const }))
    expect(runMrp({ ...base, released })).toEqual([])
  })

  it('parts of a released cutting order are kept for its assembly, not reused by new demand', () => {
    const released = runMrp(base).map((o) => ({ ...o, status: 'Released' as const }))
    const more = { ...base, released, demand: [...base.demand, { ...base.demand[0], id: 'DEM-002', qty: 10 }] }
    expect(assembly(more)).toMatchObject({ qty: 10 })
    expect(cutting(more).map((c) => c.qty)).toEqual([30, 30, 10, 20]) // everything cut again for the 10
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
    const [cut, sa, fg, buy] = runMrp(multi)
    expect([sa.item_code, sa.level, sa.qty, sa.peg]).toEqual(['SA-1', 1, 20, fg.id])
    expect([fg.item_code, fg.level]).toEqual(['FG-2', 0])
    expect(sa.due_date).toBe(fg.start_date)
    expect([cut.operation, cut.item_code, cut.peg]).toEqual(['Cutting', 'pl12', sa.id])
    expect(buy).toMatchObject({ item_code: 'pl12', qty: 20 * 51750, peg: cut.id })
  })
})

describe('nesting helpers', () => {
  it('gridFit: whole pieces, no gap, the better way round', () => {
    expect(gridFit(250, 207, 3000, 1250)).toEqual({ across: 12, down: 6 }) // 72, not 14 × 5 = 70
    expect(gridFit(135, 54, 3000, 1250)).toEqual({ across: 22, down: 23 }) // 506, not 55 × 9 = 495
    expect(gridFit(3000, 1250, 3000, 1250)).toEqual({ across: 1, down: 1 }) // exact fit, no gap
  })

  it('plateLayouts: sheets per part are added, not rounded per part', () => {
    const { sheets } = plateLayouts([{ part: 'A', length: 1500, width: 1250, pieces: 1 }, { part: 'B', length: 1500, width: 1250, pieces: 1 }], 3000, 1250)
    expect(sheets).toBe(1) // two half sheets share one sheet
  })

  it('nestLengths: uses stock bars first and keeps every piece whole', () => {
    const n = nestLengths([5000, 5000, 3000], 6000, [5000])
    expect(n).toMatchObject({ fromStock: 5000, full: 2, offcut: 1000 + 3000 })
  })
})
