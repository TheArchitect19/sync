import { describe, expect, it } from 'vitest'
import { checkBom, checkDemand, checkStock, toIsoDate } from './import'
import type { Item } from './mrp'

const items: Item[] = [
  { code: 'FG-1', description: 'Panel', item_type: 'Make', uom: 'EA', lead_time_days: 5 },
  { code: 'RM-1', description: 'Screw', item_type: 'Buy', uom: 'EA', lead_time_days: 3 },
]

describe('toIsoDate', () => {
  it('reads ISO, day-first and month-name dates', () => {
    expect(toIsoDate('2027-01-15')).toBe('2027-01-15')
    expect(toIsoDate('15-01-2027')).toBe('2027-01-15')
    expect(toIsoDate('15/1/2027')).toBe('2027-01-15')
    expect(toIsoDate('15-Jan-2027')).toBe('2027-01-15')
    expect(toIsoDate('soon')).toBeNull()
    expect(toIsoDate('15-13-2027')).toBeNull()
  })
})

describe('checkBom', () => {
  const row = (Parent: string, Component: string, qty: string, type = 'Buy') =>
    ({ Parent, Component, Description: Component, 'Qty per': qty, UoM: 'EA', 'Make/Buy': type, 'Lead time (days)': '2' })

  it('accepts a finished-good row plus its lines, with loose headers', () => {
    const rows = checkBom([row('', 'FG-9', '', 'Make'), { parent: 'FG-9', COMPONENT: 'RM-1', 'qty_per': '4', 'make/buy': 'Buy' }], { items, bom: [] })
    expect(rows.map((r) => r.error)).toEqual([undefined, undefined])
    expect(rows[1].record.line).toEqual({ parent_code: 'FG-9', component_code: 'RM-1', qty_per: 4 })
  })

  it('flags unknown parents, bad quantities, bad types and loops', () => {
    const rows = checkBom(
      [row('XX', 'RM-1', '1'), row('FG-1', 'RM-1', '0'), row('FG-1', 'RM-1', '1', 'Maybe'), row('RM-1', 'FG-1', '1', 'Make')],
      { items, bom: [{ parent_code: 'FG-1', component_code: 'RM-1', qty_per: 1 }] },
    )
    expect(rows.map((r) => r.error)).toEqual(['Unknown parent XX', 'Qty per must be more than 0', 'Make/Buy must be "Make" or "Buy"', 'Creates a loop in the BOM'])
  })
})

describe('checkDemand / checkStock', () => {
  it('validates items, quantities, dates and duplicates', () => {
    const d = (id: string, item: string, qty: string, due: string) => ({ 'Demand ID': id, Customer: 'Acme', 'FG Code': item, Quantity: qty, 'Due date': due })
    const rows = checkDemand([d('D1', 'FG-1', '10', '2027-02-01'), d('D1', 'FG-1', '5', '2027-02-01'), d('D2', 'NOPE', '5', '2027-02-01'), d('D3', 'FG-1', '1,000', 'x')], { items })
    expect(rows.map((r) => r.error)).toEqual([undefined, 'Demand ID D1 appears twice', 'Unknown item NOPE', 'Due date must be a date (yyyy-mm-dd or dd-mm-yyyy)'])
    expect(rows[0].record).toEqual({ id: 'D1', customer_name: 'Acme', item_code: 'FG-1', qty: 10, due_date: '2027-02-01' })
  })

  it('validates stock lines', () => {
    const rows = checkStock([{ Item: 'RM-1', Warehouse: 'WH', 'On hand': '12' }, { Item: 'RM-1', Warehouse: '', 'On hand': '1' }], { items })
    expect(rows.map((r) => r.error)).toEqual([undefined, 'Warehouse is missing'])
  })
})
