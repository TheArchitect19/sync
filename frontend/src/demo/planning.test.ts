import { describe, expect, it, vi } from 'vitest'

// Database replaced by small seed tables (same columns as db/demo.sql): FG-1 = 2 plate parts + 1 tube part
const TABLES: Record<string, unknown[]> = {
  items: [
    { code: 'FG-1', description: 'Frame', item_type: 'Make', uom: 'EA', lead_time_days: 5 },
    { code: 'p1', description: 'pl*100', item_type: 'Make', uom: 'EA', lead_time_days: 0 },
    { code: 't1', description: 'T 600', item_type: 'Make', uom: 'EA', lead_time_days: 0 },
    { code: 'PL', description: 'Plate', item_type: 'Buy', uom: 'mm²', lead_time_days: 0, std_length: 1000, std_width: 1000, std_thickness: 10 },
    { code: 'T', description: 'Tube', item_type: 'Buy', uom: 'mm', lead_time_days: 0, std_length: 1000, std_thickness: 4 },
  ],
  bom_lines: [
    { parent_code: 'FG-1', component_code: 'p1', qty_per: 2, material: 'PL', thickness: 10, width: 100, length: 100, cut_allowance: 0 },
    { parent_code: 'FG-1', component_code: 't1', qty_per: 1, material: 'T', thickness: 4, width: 1, length: 600, cut_allowance: 0 },
  ],
  stock: [{ item_code: 'PL', warehouse: 'WH', on_hand: 0 }],
  v_demand: [{ id: 'D1', customer_name: 'Acme', item_code: 'FG-1', qty: 10, due_date: '2099-01-31' }],
  v_supplier_prices: [
    { supplier_code: 'S-1', supplier_name: 'Supplier One', item_code: 'PL', price: 50, lead_time_days: 10 },
    { supplier_code: 'S-1', supplier_name: 'Supplier One', item_code: 'T', price: 20, lead_time_days: 7 },
  ],
  suppliers: [{ code: 'S-1', name: 'Supplier One' }],
  customers: [{ code: 'C-1', name: 'Acme' }],
}
vi.mock('@/lib/db', () => ({ fetchRows: async (t: string) => TABLES[t] }))

const { loadPlanning, planning, planningRows, planningState } = await import('./planning')
const rows = (source: string) => planningRows(planningState(), source)!
const onHand = (code: string) => planningState().stock.filter((x) => x.item_code === code).reduce((n, x) => n + Number(x.on_hand), 0)

describe('planning store', () => {
  it('runs MRP, releases one purchase order per supplier with its lines and amounts', async () => {
    await loadPlanning()
    const run = planning.runMrp()
    expect(run).toMatchObject({ id: 'RUN-001', production: 1, purchase: 2, exceptions: 0 })

    const planned = planningState().orders
    expect(planned.find((o) => o.item_code === 'PL')!.buy).toEqual([{ thickness: 10, width: 1000, length: 1000, count: 1 }])
    expect(planned.find((o) => o.item_code === 'T')!.buy!.map((b) => [b.count, b.length])).toEqual([[10, 1000]])

    expect(planning.release(planned.map((o) => o.id))).toEqual({ Production: 1, Purchase: 1 })
    const [po] = rows('purchase_orders')
    expect(po).toMatchObject({ order_no: expect.stringMatching(/^PO-\d\d-00001$/), supplier_code: 'S-1', materials: 'PL, T', lines_count: 2, amount: 250 })
    expect(rows('purchase_order_lines').map((l) => [l.item_code, l.size, l.count, l.measure, l.amount])).toEqual([
      ['PL', 'Standard', 1, 1000000, 50], ['T', 'Standard', 10, 10000, 200],
    ])
  })

  it('receives whole pieces, completes production, leftover stays in stock, demand ready to ship', () => {
    const mo = String(rows('production_orders')[0].order_no)
    expect(() => planning.complete(mo)).toThrow(/PL needs 200000, has 0/)

    const po = String(rows('purchase_orders')[0].order_no)
    expect(planning.receive(po)).toMatch(/^GR-\d\d-00001$/)
    expect([onHand('PL'), onHand('T')]).toEqual([1000000, 10000])
    expect(() => planning.receive(po)).toThrow(/cannot be received/)

    planning.complete(mo)
    expect([onHand('PL'), onHand('T'), onHand('FG-1')]).toEqual([800000, 4000, 10]) // leftover stays in stock
    expect(rows('v_demand')).toMatchObject([{ status: 'Ready to ship' }])
    planning.close(mo)
    expect(rows('production_orders')).toMatchObject([{ order_no: mo, status: 'Closed' }])
  })

  it('returns the leftover to the supplier: return order, then send back takes it out of stock', () => {
    const po = String(rows('purchase_orders')[0].order_no)
    expect(planning.returnLeftover(po)).toMatch(/^RT-\d\d-00001$/)
    expect(rows('purchase_returns')).toMatchObject([{ po_no: po, supplier_code: 'S-1', materials: 'PL, T', amount: 40 + 80, status: 'Open' }])
    expect(rows('purchase_return_lines').map((l) => [l.item_code, l.qty, l.std_pieces])).toEqual([['PL', 800000, 0.8], ['T', 4000, 4]])
    expect(() => planning.returnLeftover(po)).toThrow(/Nothing left over/) // already on the open return

    planning.shipReturn(String(rows('purchase_returns')[0].order_no))
    expect([onHand('PL'), onHand('T')]).toEqual([0, 0])
    expect(rows('purchase_returns')).toMatchObject([{ status: 'Shipped' }])
  })

  it('flags uploads as out of date; stock shows standard pieces', () => {
    planning.importStock([{ item_code: 'PL', warehouse: 'WH', on_hand: 2500000 }])
    expect(planningState().stale).toBe('Stock uploaded')
    expect(rows('v_stock').find((r) => r.item_code === 'PL')).toMatchObject({ std_pieces: 2.5 })
  })

  it('serves customers, suppliers, prices and item groups; demand carries the customer code', () => {
    expect(rows('v_demand')[0]).toMatchObject({ customer_name: 'Acme', customer_code: 'C-1' })
    expect(rows('customers').map((c) => c.code)).toEqual(['C-1'])
    expect(rows('v_supplier_prices').map((p) => p.id)).toEqual(['S-1|PL', 'S-1|T'])
    expect(rows('item_groups').find((g) => g.code === 'PLATE')).toMatchObject({ parent: 'RM', level: 2, parent_description: 'Raw material' })
  })
})
