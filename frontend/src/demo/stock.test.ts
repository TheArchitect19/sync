import { describe, expect, it } from 'vitest'
import { onHandOf, stockChange } from './stock'

describe('stock changes', () => {
  it('adds and takes per status, logs every change, and refuses to go below zero', () => {
    const c = stockChange([{ item_code: 'PL', warehouse: 'WH-1', on_hand: 100 }], '2026-12-27', 1)
    c.add('PL', 50, 'In inspection', { type: 'Goods receipt', doc: 'GR-1' })
    c.take('PL', 30, 'Available', { type: 'Issue to production', doc: 'MO-1' })
    expect([onHandOf(c.stock, 'PL'), onHandOf(c.stock, 'PL', 'In inspection')]).toEqual([70, 50])
    expect(c.stock[1]).toMatchObject({ warehouse: 'WH-1', status: 'In inspection' }) // same warehouse as the item
    expect(c.moves.map((m) => [m.id, m.status, m.qty, m.doc_no])).toEqual([[1, 'In inspection', 50, 'GR-1'], [2, 'Available', -30, 'MO-1']])
    expect(() => c.take('PL', 60, 'In inspection', { type: 'x', doc: 'y' })).toThrow(/PL needs 60 in inspection, has 50/)
  })
})
