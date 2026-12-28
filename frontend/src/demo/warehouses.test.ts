import { describe, expect, it } from 'vitest'
import { mergeWarehouses, warehouseFor } from './warehouses'

describe('warehouses', () => {
  it('the seed adds missing stores and a use; a use already set is kept', () => {
    const ws = mergeWarehouses([{ code: 'WH-MAIN', name: 'Main', city: 'Pune' }, { code: 'WH-FG', name: 'Dispatch', use: 'Production' }])
    expect(ws.map((w) => [w.code, w.name, w.use])).toEqual([['WH-MAIN', 'Main', 'Receiving'], ['WH-FG', 'Dispatch', 'Production'], ['WH-SHOP', 'Shop Floor', 'Production']])
    expect(warehouseFor(ws, 'Production')).toBe('WH-FG') // first one with the use
    expect(warehouseFor([], 'Receiving')).toBeUndefined()
  })
})
