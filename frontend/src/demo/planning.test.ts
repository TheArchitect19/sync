import { describe, expect, it, vi } from 'vitest'

// Database replaced by small seed tables (same columns as db/demo.sql)
const item = (code: string, item_type: string, lead_time_days: number) => ({ code, description: code, item_type, uom: 'EA', lead_time_days })
const TABLES: Record<string, unknown[]> = {
  items: [item('FG-1', 'Make', 5), item('RM-1', 'Buy', 10)],
  bom_lines: [{ parent_code: 'FG-1', component_code: 'RM-1', qty_per: 2 }],
  stock: [{ item_code: 'RM-1', warehouse: 'WH', on_hand: 5 }],
  v_demand: [{ id: 'D1', customer_name: 'Acme', item_code: 'FG-1', qty: 10, due_date: '2099-01-31' }],
  v_purchase_orders: [{ order_no: 'PO-26-00007', item_code: 'RM-1', qty: 3, status: 'Received' }],
  v_supplier_prices: [{ supplier_code: 'S-1', supplier_name: 'Supplier One', item_code: 'RM-1', price: 2 }],
  v_goods_receipts: [],
}
vi.mock('@/lib/db', () => ({ fetchRows: async (t: string) => TABLES[t] }))

const { loadPlanning, planning, planningRows, planningState } = await import('./planning')

describe('planning store', () => {
  it('loads, runs MRP, releases, and flags uploads as out of date', async () => {
    await loadPlanning()
    expect(planningState().status).toBe('ready')

    const run = planning.runMrp()
    expect(run).toMatchObject({ id: 'RUN-001', production: 1, purchase: 1, exceptions: 0 })
    const rm = planningState().orders.find((o) => o.item_code === 'RM-1')!
    expect(rm).toMatchObject({ gross: 20, from_stock: 5, qty: 15 })

    expect(planning.release([rm.id])).toEqual({ Production: 0, Purchase: 1 })
    // earlier orders first; numbering continues after them; supplier and amount from the cheapest price
    expect(planningRows(planningState(), 'purchase_orders')).toMatchObject([
      { order_no: 'PO-26-00007' },
      { order_no: expect.stringMatching(/^PO-\d\d-00008$/), planned_order: rm.id, supplier_code: 'S-1', amount: 30 },
    ])

    planning.importStock([{ item_code: 'RM-1', warehouse: 'WH', on_hand: 50 }])
    expect(planningState().stale).toBe('Stock uploaded')
    expect(planningRows(planningState(), 'v_demand')).toMatchObject([{ id: 'D1', status: 'Open' }])

    planning.runMrp() // released PO and new stock cover RM-1: no new purchase
    expect(planningState().stale).toBeNull()
    expect(planningState().orders.filter((o) => o.item_code === 'RM-1' && o.status === 'Planned')).toHaveLength(0)
  })

  it('receives a purchase (GRN adds stock), completes and closes production, then the demand is ready to ship', () => {
    const onHand = (code: string) => planningState().stock.filter((x) => x.item_code === code).reduce((n, x) => n + Number(x.on_hand), 0)
    const po = planningState().orders.find((o) => o.item_code === 'RM-1' && o.status === 'Released')!
    const fg = planningState().orders.find((o) => o.item_code === 'FG-1' && o.status === 'Planned')!
    planning.release([fg.id])
    const mo = planningState().orders.find((o) => o.id === fg.id)!.order_no!

    planning.importStock([{ item_code: 'RM-1', warehouse: 'WH', on_hand: 5 }]) // back to too little for 10 x 2
    expect(() => planning.complete(mo)).toThrow(/RM-1 needs 20, has 5/)

    const grn = planning.receive(po.order_no!)
    expect(grn).toMatch(/^GR-\d\d-00001$/)
    expect(onHand('RM-1')).toBe(20)
    expect(planningRows(planningState(), 'v_goods_receipts')).toMatchObject([{ no: grn, po_no: po.order_no, item_code: 'RM-1', qty: 15, status: 'Posted' }])
    expect(() => planning.receive(po.order_no!)).toThrow(/cannot be received/)

    planning.runMrp() // received and released orders are kept; nothing new is needed
    expect(planningState().orders.filter((o) => o.status === 'Planned')).toHaveLength(0)
    expect(planningRows(planningState(), 'v_demand')).toMatchObject([{ status: 'Planned' }])

    planning.complete(mo)
    expect(onHand('RM-1')).toBe(0)
    expect(onHand('FG-1')).toBe(10)
    expect(planningRows(planningState(), 'v_demand')).toMatchObject([{ status: 'Ready to ship' }])
    planning.close(mo)
    expect(planningRows(planningState(), 'production_orders')).toMatchObject([{ order_no: mo, status: 'Closed' }])
  })
})
