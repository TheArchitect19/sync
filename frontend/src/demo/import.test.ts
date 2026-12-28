import { describe, expect, it } from 'vitest'
import { FORMATS, checkBom, checkDemand, checkStock, sheetRows, toIsoDate } from './import'
import type { Item } from './mrp'

const items: Item[] = [
  { code: 'FG-1', description: 'Beam', item_type: 'Make', uom: 'EA', lead_time_days: 5 },
  { code: 'pl12', description: 'pl12', item_type: 'Buy', uom: 'mm²', lead_time_days: 0, std_length: 4000, std_width: 1500, std_thickness: 12 },
]

// Same layout as the client's template: a title row, a blank row, then the header
const HEADER = ['FG', 'FG desc', 'level', 'Item no', 'section/desc', 'parts', 'thickness', 'width', 'length in mm', 'qty', 'landed qty per FG', 'Wastage', 'net qty per FG', 'Std length', 'Std width', 'Std thickness']
const aoa = (...rows: unknown[][]) => [['', 'FG ', 'SR130', 'Demand', '500 Qty'], [], HEADER, ...rows]
const bomRows = (...rows: unknown[][]) => checkBom(sheetRows(aoa(...rows), FORMATS.bom.columns), { items, bom: [] })

describe('sheetRows', () => {
  it('finds the header below title rows and keeps the sheet row number', () => {
    const rows = sheetRows(aoa(['SR130', 'Beam', 0]), FORMATS.bom.columns)
    expect(rows).toEqual([expect.objectContaining({ FG: 'SR130', level: 0, __line: 4 })])
  })
})

describe('checkBom (client layout)', () => {
  it('reads a finished good, a plate part and a tube part, with standard sizes', () => {
    const rows = bomRows(
      ['SR130', 'Beam', 0],
      ['SR130', 'Beam', 1, 'pl2938', 'pl12*207', 'pl12', 12, 207, 250, 1, 51750, '10%', 56925, 4000, 1500, 12],
      ['SR130', 'Beam', 1, 'a2295', 'TSR200x100x4.0', 'TSR200x100x4.0', 4, 1, 3825, 1, 3825, 0, 3825, 12000, '', 4],
    )
    expect(rows.map((r) => r.error)).toEqual([undefined, undefined, undefined])
    expect(rows[1].record.line).toEqual({
      parent_code: 'SR130', component_code: 'pl2938', qty_per: 1, description: 'pl12*207', material: 'pl12',
      thickness: 12, width: 207, length: 250, cut_allowance: 0,
    })
    expect(rows[2].record.items[1]).toMatchObject({ code: 'TSR200x100x4.0', item_type: 'Buy', uom: 'mm', std_length: 12000, std_width: null })
  })

  it('gives uploaded items a default group by the kind of row they come from', () => {
    const rows = bomRows(
      ['FG-9', 'Frame', 0], ['FG-9', 'Frame', 1, 'SA-1', 'Bracket', '', '', '', '', 2],
      ['FG-9', 'Frame', 2, 'p1', 'pl12*100', 'pl12', 12, 100, 100, 4, '', 3000, 1250, 12],
      ['FG-9', 'Frame', 2, 't1', 'T 600', 'T', 4, 1, 600, 1, '', 12000, '', 4],
    )
    const groups = rows.flatMap((r) => r.record.items.map((i) => `${i.code}:${i.item_group}`))
    expect(groups).toEqual(['FG-9:FG', 'SA-1:SA', 'p1:PART', 'pl12:PLATE', 't1:PART', 'T:TUBE'])
  })

  it('nests levels: a level 2 row belongs to the level 1 sub-assembly above it', () => {
    const rows = bomRows(['FG-9', 'Frame', 0], ['FG-9', 'Frame', 1, 'SA-1', 'Bracket', '', '', '', '', 2], ['FG-9', 'Frame', 2, 'p1', 'pl12*100', 'pl12', 12, 100, 100, 4])
    expect(rows.map((r) => r.error)).toEqual([undefined, undefined, undefined])
    expect(rows.map((r) => r.record.line && `${r.record.line.parent_code}>${r.record.line.component_code}`)).toEqual([undefined, 'FG-9>SA-1', 'SA-1>p1'])
  })

  it('flags missing standard sizes, pieces that do not fit and empty sub-assemblies (wastage is ignored)', () => {
    const rows = bomRows(
      ['FG-9', 'Frame', 0],
      ['FG-9', 'Frame', 1, 'p1', 'x', 'pl20', 20, 100, 100, 1],
      ['FG-9', 'Frame', 1, 'p2', 'x', 'TSR', 4, 1, 13000, 1, '', 0, '', 12000],
      ['FG-9', 'Frame', 1, 'p3', 'x', 'pl12', 12, 100, 100, 1, '', '150%'],
      ['FG-9', 'Frame', 1, 'SA-2', 'x', '', '', '', '', 1],
      ['FG-9', 'Frame', 3, 'p4', 'x', 'pl12', 12, 100, 100, 1],
    )
    expect(rows.slice(1).map((r) => r.error)).toEqual([
      'Std length is missing for pl20',
      'A 13000 mm piece does not fit the 12000 mm standard length',
      undefined,
      'Give its raw material (Parts), or add rows one level below it',
      'No level 2 row above this one',
    ])
  })
})

describe('toIsoDate', () => {
  it('reads ISO, day-first and month-name dates', () => {
    expect(toIsoDate('2027-01-15')).toBe('2027-01-15')
    expect(toIsoDate('15/1/2027')).toBe('2027-01-15')
    expect(toIsoDate('15-Jan-2027')).toBe('2027-01-15')
    expect(toIsoDate('15-13-2027')).toBeNull()
  })
})

describe('checkDemand / checkStock', () => {
  it('validates items, quantities, dates and duplicates', () => {
    const d = (id: string, item: string, qty: string, due: string) => ({ 'Demand ID': id, Customer: 'Acme', 'FG Code': item, Quantity: qty, 'Due date': due })
    const rows = checkDemand([d('D1', 'FG-1', '10', '2027-02-01'), d('D1', 'FG-1', '5', '2027-02-01'), d('D2', 'NOPE', '5', '2027-02-01')], { items })
    expect(rows.map((r) => r.error)).toEqual([undefined, 'Demand ID D1 appears twice', 'Unknown item NOPE'])
  })

  it('validates stock lines', () => {
    const rows = checkStock([{ Item: 'pl12', Warehouse: 'WH', 'On hand': '12,000,000' }, { Item: 'pl12', Warehouse: '', 'On hand': '1' }], { items })
    expect(rows.map((r) => r.error)).toEqual([undefined, 'Warehouse is missing'])
    expect(rows[0].record.on_hand).toBe(12000000)
  })
})
