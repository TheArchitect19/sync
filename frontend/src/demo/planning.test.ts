import { describe, expect, it, vi } from 'vitest'

// Database replaced by small seed tables (same columns as db/demo.sql): FG-1 = 2 plate parts + 1 tube part
const TABLES: Record<string, unknown[]> = {
  items: [
    { code: 'FG-1', description: 'Frame', item_type: 'Make', uom: 'EA', lead_time_days: 5, hsn: '7308', tax_code: 'GST18' },
    { code: 'p1', description: 'pl*100', item_type: 'Make', uom: 'EA', lead_time_days: 0 },
    { code: 't1', description: 'T 600', item_type: 'Make', uom: 'EA', lead_time_days: 0 },
    { code: 'PL', description: 'Plate', item_type: 'Buy', uom: 'mm²', lead_time_days: 0, std_length: 1000, std_width: 1000, std_thickness: 10, std_weight_kg: 78.5, hsn: '7208', tax_code: 'GST18' },
    { code: 'T', description: 'Tube', item_type: 'Buy', uom: 'mm', lead_time_days: 0, std_length: 1000, std_thickness: 4, std_weight_kg: 4, hsn: '7306', tax_code: 'GST18' },
  ],
  bom_lines: [
    { parent_code: 'FG-1', component_code: 'p1', qty_per: 2, material: 'PL', thickness: 10, width: 100, length: 100, cut_allowance: 0 },
    { parent_code: 'FG-1', component_code: 't1', qty_per: 1, material: 'T', thickness: 4, width: 1, length: 600, cut_allowance: 0 },
  ],
  stock: [{ item_code: 'PL', warehouse: 'WH', on_hand: 0 }],
  // Open sales orders are the demand MRP plans
  v_quotations: [],
  v_sales_orders: [{ no: 'SO-26-00001', customer_code: 'C-1', customer_name: 'Acme', customer_ref: 'D1', order_date: '2026-12-01', due_date: '2099-01-31', status: 'Confirmed' }],
  v_doc_lines: [{ doc_no: 'SO-26-00001', line: 1, item_code: 'FG-1', qty: 10, price: 100 }],
  v_supplier_prices: [
    { supplier_code: 'S-1', supplier_name: 'Supplier One', item_code: 'PL', price: 50, lead_time_days: 10 },
    { supplier_code: 'S-1', supplier_name: 'Supplier One', item_code: 'T', price: 20, lead_time_days: 7 },
  ],
  suppliers: [{ code: 'S-1', name: 'Supplier One', state: 'Maharashtra', payment_terms: 'Net 45' }],
  customers: [{ code: 'C-1', name: 'Acme', state: 'Karnataka', payment_terms: 'Net 30' }],
  company: [{ name: 'Demo Co', state: 'Karnataka' }],
  tax_codes: [{ code: 'GST18', description: 'GST 18%', rate: 18 }],
  payment_terms: [{ code: 'Net 30', days: 30 }, { code: 'Net 45', days: 45 }],
  accounts: [
    ['1100', 'Bank', 'Asset', 'bank'], ['1200', 'Trade receivables', 'Asset', 'receivables'], ['1410', 'Input CGST', 'Asset', 'cgst_input'],
    ['1420', 'Input SGST', 'Asset', 'sgst_input'], ['1430', 'Input IGST', 'Asset', 'igst_input'], ['2100', 'Trade payables', 'Liability', 'payables'],
    ['2210', 'Output CGST', 'Liability', 'cgst_output'], ['2220', 'Output SGST', 'Liability', 'sgst_output'], ['2230', 'Output IGST', 'Liability', 'igst_output'],
    ['4000', 'Sales', 'Income', 'sales'], ['5000', 'Purchases', 'Expense', 'purchases'],
  ].map(([code, name, type, role]) => ({ code, name, type, role })),
  roles: [{ code: 'PURCHASE', name: 'Purchase manager' }, { code: 'PLANNER', name: 'Planner' }],
  users: [{ code: 'U-1', name: 'Vikram', role: 'PURCHASE' }, { code: 'U-2', name: 'Neha', role: 'PLANNER' }],
  approval_rules: [{ code: 'AP-1', doc_type: 'Purchase order', min_amount: 1000, role: 'PURCHASE', status: 'Active' }], // the small POs above stay below
  warehouses: [{ code: 'WH', name: 'Old store' }], // the seed adds Main Store (receiving), Shop Floor and FG Store
}
vi.mock('@/lib/db', () => ({ fetchRows: async (t: string) => TABLES[t] }))

const { loadPlanning, planning, planningRows, planningState } = await import('./planning')
const { onHandOf } = await import('./stock')
const rows = (source: string) => planningRows(planningState(), source)!
const last = (source: string) => rows(source)[rows(source).length - 1]
const onHand = (code: string) => planningState().stock.filter((x) => x.item_code === code).reduce((n, x) => n + Number(x.on_hand), 0)

describe('planning store', () => {
  it('runs MRP, releases one purchase order per supplier with its lines and amounts', async () => {
    await loadPlanning()
    const run = planning.runMrp()
    expect(run).toMatchObject({ id: 'RUN-001', production: 3, purchase: 2, exceptions: 0 }) // cut PL, cut T, assemble FG-1

    const planned = planningState().orders
    const buy = (code: string) => planned.find((o) => o.kind === 'Purchase' && o.item_code === code)!
    expect(buy('PL').buy).toEqual([{ thickness: 10, width: 1000, length: 1000, count: 1 }])
    expect(buy('T').buy!.map((b) => [b.count, b.length])).toEqual([[10, 1000]])

    const assembly = planned.find((o) => o.operation === 'Assembly')!
    expect(planning.release([assembly.id, ...planned.filter((o) => o.kind === 'Purchase').map((o) => o.id)])).toEqual({ Production: 3, Purchase: 1, Waiting: 0 }) // cutting goes with its assembly; 250 is below the approval limit
    const mo = planningState().orders.find((o) => o.id === assembly.id)!.order_no
    expect(rows('production_orders').map((o) => [o.operation, o.item_code, o.qty, o.std_count, o.std_uom, o.for_order])).toEqual([
      ['Cutting', 'PL', 20, 1, 'sheets', mo], ['Cutting', 'T', 10, 10, 'bars', mo], ['Assembly', 'FG-1', 10, undefined, undefined, undefined],
    ])
    const [po] = rows('purchase_orders')
    expect(po).toMatchObject({ order_no: expect.stringMatching(/^PO-\d\d-00001$/), supplier_code: 'S-1', materials: 'PL, T', lines_count: 2, amount: 250 })
    expect(rows('purchase_order_lines').map((l) => [l.item_code, l.size, l.count, l.measure, l.amount])).toEqual([
      ['PL', 'Standard', 1, 1000000, 50], ['T', 'Standard', 10, 10000, 200],
    ])
  })

  it('receives whole pieces, cuts, assembles, leftover stays in stock, demand ready to ship', () => {
    const [cutPl, cutT, mo] = rows('production_orders').map((o) => String(o.order_no))
    expect(() => planning.complete(cutPl)).toThrow(/PL needs 200000, has 0/)

    const po = String(rows('purchase_orders')[0].order_no)
    expect(planning.receive(po)).toMatch(/^GR-\d\d-00001$/)
    expect([onHand('PL'), onHand('T')]).toEqual([1000000, 10000])
    expect(planningState().stock.filter((x) => x.item_code === 'PL').map((x) => [x.warehouse, x.on_hand])).toEqual([['WH', 0], ['WH-MAIN', 1000000]])
    expect(() => planning.receive(po)).toThrow(/cannot be received/)

    // Production takes material only from the shop floor: move it there first, as whole pieces
    expect(() => planning.complete(cutPl)).toThrow(/Not enough available stock in Shop Floor.*Transfer material/)
    planning.transferFor(cutPl)
    const tr = planning.transferFor(cutT)
    expect(last('transfer_lines').no).toBe(tr)
    expect(rows('transfer_lines').map((l) => [l.item_code, l.pieces, l.qty])).toEqual([['PL', 1, 1000000], ['T', 10, 10000]])
    expect(() => planning.transferFor(cutPl)).toThrow(/Shop Floor already has what/)

    // Assembly needs the cut parts: cut first
    expect(() => planning.complete(mo)).toThrow(/p1 needs 20, has 0; t1 needs 10, has 0/)
    planning.complete(cutPl)
    planning.complete(cutT)
    expect([onHandOf(planningState().stock, 'p1', 'Available', 'WH-SHOP'), onHandOf(planningState().stock, 't1', 'Available', 'WH-SHOP')]).toEqual([20, 10])
    expect(() => planning.transferFor(mo)).toThrow(/Shop Floor already has what/)

    planning.complete(mo)
    const at = (code: string, wh: string) => onHandOf(planningState().stock, code, 'Available', wh)
    expect([at('PL', 'WH-SHOP'), at('FG-1', 'WH-FG')]).toEqual([800000, 10]) // leftover stays on the shop floor, FG to the FG store
    expect([onHand('PL'), onHand('T'), onHand('FG-1'), onHand('p1'), onHand('t1')]).toEqual([800000, 4000, 10, 0, 0]) // leftover stays in stock
    expect(rows('v_demand')).toMatchObject([{ status: 'Ready to ship' }])
    planning.close(mo)
    expect(rows('production_orders').find((o) => o.order_no === mo)).toMatchObject({ status: 'Closed' })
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
    expect(rows('v_stock').find((r) => r.item_code === 'PL' && r.warehouse === 'WH')).toMatchObject({ std_pieces: 2.5 })
  })

  it('serves customers, suppliers, prices and item groups; demand carries the customer code', () => {
    expect(rows('v_demand')[0]).toMatchObject({ id: 'SO-26-00001', sales_order_no: 'SO-26-00001', customer_name: 'Acme', customer_code: 'C-1' })
    expect(rows('customers').map((c) => c.code)).toEqual(['C-1'])
    expect(rows('v_supplier_prices').map((p) => p.id)).toEqual(['S-1|PL', 'S-1|T'])
    expect(rows('item_groups').find((g) => g.code === 'PLATE')).toMatchObject({ parent: 'RM', level: 2, parent_description: 'Raw material' })
  })

  it('GRN with inspection: stock waits in inspection, is not usable, and MRP does not buy it again', () => {
    planning.importDemand([{ id: 'D1', customer_name: 'Acme', item_code: 'FG-1', qty: 20, due_date: '2099-03-31' }]) // updates the open order D1
    expect(rows('v_sales_orders')).toMatchObject([{ no: 'SO-26-00001', customer_ref: 'D1', due_date: '2099-03-31', amount: 2000 }])
    planning.runMrp() // 10 FG-1 in stock: make 10, plates from stock, tube: 10 pieces of 600 = 10 bars of 1000
    const planned = planningState().orders.filter((o) => o.status === 'Planned')
    expect(planned.map((o) => [o.item_code, o.qty])).toEqual([['PL', 20], ['T', 10], ['FG-1', 10], ['T', 6000]])
    planning.release(planned.map((o) => o.id))
    const po = String(last('purchase_orders').order_no)

    const grn = planning.receive(po, true)
    const stock = planningState().stock
    expect([onHandOf(stock, 'T', 'In inspection'), onHandOf(stock, 'T')]).toEqual([10000, 0])
    expect(last('v_goods_receipts')).toMatchObject({ no: grn, inspection: 'Required', status: 'In inspection' })
    expect(rows('inspections')).toMatchObject([{ grn_no: grn, item_code: 'T', pieces: 10, piece_qty: 1000, status: 'Pending', supplier_code: 'S-1' }])
    const cutT = rows('production_orders').find((o) => o.operation === 'Cutting' && o.item_code === 'T' && o.status === 'Released')!
    expect(() => planning.complete(String(cutT.order_no))).toThrow(/T needs 6000, has 0/)

    planning.runMrp()
    expect(planningState().orders.filter((o) => o.status === 'Planned')).toEqual([]) // in inspection counts as supply
  })

  it('inspection result: accepted pieces become available, rejected go to a return that takes them out of stock', () => {
    const ins = rows('inspections')[0]
    expect(() => planning.inspect(String(ins.no), 11)).toThrow(/from 0 to 10/)
    const rt = planning.inspect(String(ins.no), 7, 'Three bars bent')!
    let stock = planningState().stock
    expect(['Available', 'In inspection', 'Rejected'].map((st) => onHandOf(stock, 'T', st as 'Available'))).toEqual([7000, 0, 3000])
    expect(rows('inspections')[0]).toMatchObject({ status: 'Partly accepted', accepted: 7, rejected: 3, remark: 'Three bars bent', return_no: rt })
    expect(last('v_goods_receipts')).toMatchObject({ status: 'Posted' })
    expect(last('purchase_returns')).toMatchObject({ order_no: rt, reason: 'Rejected in inspection', materials: 'T', amount: 60 })
    expect(() => planning.inspect(String(ins.no), 6)).toThrow(/already Partly accepted/)

    planning.shipReturn(rt)
    stock = planningState().stock
    expect([onHandOf(stock, 'T'), onHandOf(stock, 'T', 'Rejected')]).toEqual([7000, 0])
    expect(rows('stock_movements').filter((m) => m.item_code === 'T').slice(0, 4).map((m) => [m.type, m.status, m.qty])).toEqual([
      ['Purchase return', 'Rejected', -3000], ['Inspection', 'Rejected', 3000], ['Inspection', 'Available', 7000], ['Inspection', 'In inspection', -10000],
    ])
  })

  it('quotation: costed from layout / nesting × supplier price, fabrication per kg, overhead, margin; Accept makes a planned sales order', async () => {
    const { planningForm, act } = await import('./planning')
    const form = planningForm(planningState(), 'v_quotations')!
    const values = { customer_code: 'C-1', item_code: 'FG-1', qty: '10', due_date: '2099-06-30', fab_rate_per_kg: '10', overhead_pct: '10', margin_pct: '20' }
    expect(() => form.create({ ...values, margin_pct: '' })).toThrow(/must be numbers/)
    expect(() => form.create({ ...values, item_code: 'PL' })).toThrow('PL has no bill of materials')
    const no = form.create(values)
    expect(no).toMatch(/^QT-\d\d-00001$/)

    // 20 plates of 100×100: 1 sheet × 50; 10 tubes of 600: 10 bars × 20. Weight: 2 × 0.01 m² × 78.5 + 0.6 × 4 = 3.97 kg
    expect(rows('quotation_lines')).toMatchObject([{
      quotation_no: no, materials: '1 × PL, 10 × T', weight_kg: 3.97, material: 250, fabrication: 397, overhead: 64.7, cost: 711.7,
      margin: 142.34, costed_price: 85.4, price: 85.4, amount: 854,
    }])
    expect(last('v_quotations')).toMatchObject({ no, status: 'Draft', cost: 711.7, amount: 854 })
    expect(planningForm(planningState(), 'v_quotations')!.fields.find((f) => f.key === 'margin_pct')!.value).toBe('20') // last rates

    const runs = planningState().runs.length
    expect(act('v_quotations', last('v_quotations'), 'accept', { customer_ref: 'PO-77' }).status).toBe('Accepted')
    const so = last('v_sales_orders')
    expect(so).toMatchObject({ quotation_no: no, customer_code: 'C-1', customer_ref: 'PO-77', due_date: '2099-06-30', status: 'Confirmed', amount: 854 })
    expect(last('v_quotations')).toMatchObject({ sales_order_no: so.no })
    expect(planningState().demand.find((d) => d.id === so.no)).toMatchObject({ item_code: 'FG-1', qty: 10, due_date: '2099-06-30' })
    expect([runs > 0, planningState().stale]).toEqual([true, 'Sales order added'])
    expect(() => act('v_quotations', last('v_quotations'), 'accept')).toThrow(/not possible/)
  })

  it('sales invoice: whole order from the FG store, CGST + SGST within the state, order shipped', async () => {
    const { act } = await import('./planning')
    const quoted = last('v_sales_orders') // from the quotation above: 10 FG-1 at 85.4
    expect(() => planning.invoiceSale('SO-26-00001')).toThrow(/Not enough available stock in FG Store to invoice SO-26-00001/) // 20 ordered, 10 made
    const fgBefore = onHandOf(planningState().stock, 'FG-1', 'Available', 'WH-FG')

    expect(act('v_sales_orders', quoted, 'invoice', { date: '2027-01-15' }).status).toBe('Shipped')
    const inv = last('sales_invoices')
    expect(inv).toMatchObject({
      no: expect.stringMatching(/^SI-\d\d-00001$/), order_no: quoted.no, party_code: 'C-1', supply: 'Intra-state', terms: 'Net 30', due_date: '2027-02-14',
      taxable: 854, cgst: 76.86, sgst: 76.86, igst: 0, total: 1007.72, status: 'Open',
    })
    expect(last('sales_invoice_lines')).toMatchObject({ invoice_no: inv.no, item_code: 'FG-1', hsn: '7308', qty: 10, price: 85.4, rate: 18 })
    expect(onHandOf(planningState().stock, 'FG-1', 'Available', 'WH-FG')).toBe(fgBefore - 10)
    expect(last('v_sales_orders')).toMatchObject({ status: 'Shipped', invoice_no: inv.no })
    expect(planningState().demand.some((d) => d.sales_order_no === quoted.no)).toBe(false) // no longer demand
  })

  it('purchase invoice: matched against PO price and accepted pieces, IGST from another state; a difference blocks it', () => {
    const [po1, po2] = rows('purchase_orders').map((o) => String(o.order_no))
    expect(() => planning.invoicePurchase(po1, {})).toThrow('Give the supplier invoice number')

    // PO 1: 1 sheet PL at 50 + 10 bars T at 20, all accepted
    const ok = planning.invoicePurchase(po1, { supplier_invoice_no: 'INV-1', date: '2027-01-10' })
    expect(rows('purchase_invoices').find((x) => x.no === ok)).toMatchObject({
      supplier_invoice_no: 'INV-1', order_no: po1, supply: 'Inter-state', due_date: '2027-02-24', taxable: 250, igst: 45, cgst: 0, total: 295, status: 'Open',
    })
    expect(rows('purchase_invoice_lines').filter((l) => l.invoice_no === ok).map((l) => [l.item_code, l.qty, l.uom, l.received, l.note])).toEqual([
      ['PL', 1, 'sheets', 1, undefined], ['T', 10, 'bars', 10, undefined],
    ])
    expect(() => planning.invoicePurchase(po1, { supplier_invoice_no: 'INV-1b' })).toThrow('already has an invoice')

    // PO 2: 10 bars received, 3 rejected in inspection; the supplier invoices all 10
    const blocked = planning.invoicePurchase(po2, { supplier_invoice_no: 'INV-2', qty_T: '10' })
    expect(rows('purchase_invoices').find((x) => x.no === blocked)).toMatchObject({ status: 'Blocked', match: 'invoiced 10, accepted 7', taxable: 200 })
    planning.releaseInvoice(blocked)
    expect(rows('purchase_invoices').find((x) => x.no === blocked)).toMatchObject({ status: 'Open' })
  })

  it('receipts and payments settle invoices, post journal entries; ledgers age the balance; the trial balance balances', async () => {
    const { act } = await import('./planning')
    const si = last('sales_invoices') // 1,007.72 to Acme (Karnataka)
    expect(() => act('sales_invoices', si, 'receive', { amount: '2000' })).toThrow('at most 1007.72')
    expect(act('sales_invoices', si, 'receive', { amount: '500', date: '2027-02-01', reference: 'NEFT 1' }).status).toBe('Part paid')
    expect(act('sales_invoices', last('sales_invoices'), 'receive', { date: '2027-02-10' }).status).toBe('Paid') // the rest
    expect(rows('receipts').map((r) => [r.invoice_no, r.amount])).toEqual([[si.no, 500], [si.no, 507.72]])

    const [ok, released] = rows('purchase_invoices') // 295 and 236 (released after blocking)
    expect(() => act('purchase_invoices', ok, 'pay', { date: '2027-01-01' })).toThrow('before the invoice date')
    expect(act('purchase_invoices', ok, 'pay', { date: '2027-01-20' }).status).toBe('Paid')

    expect(rows('customer_ledger').find((r) => r.party_code === 'C-1')).toMatchObject({ invoiced: 1007.72, settled: 1007.72, balance: 0 })
    expect(rows('supplier_ledger').find((r) => r.party_code === 'S-1')).toMatchObject({ invoices: 2, invoiced: 531, settled: 295, balance: 236 })
    expect(rows('ledger_entries').filter((e) => e.party_code === 'S-1').map((e) => e.balance)).toEqual([236, 531, 236]) // PI 2 (today), PI 1 (10-Jan), payment (20-Jan)
    expect(released).toMatchObject({ status: 'Open', outstanding: 236 })

    expect(rows('journal_entries')).toHaveLength(6) // 3 invoices, 2 receipts, 1 payment
    const tb = rows('trial_balance')
    expect(tb.find((r) => r.code === '1100')).toMatchObject({ balance_dr: 712.72 }) // bank: 1,007.72 in, 295 out
    expect(tb.find((r) => r.code === '2100')).toMatchObject({ balance_cr: 236 })
    expect(tb[tb.length - 1]).toMatchObject({ code: 'Total', status: 'Balanced' })
    expect(rows('accounts').find((a) => a.code === '4000')).toMatchObject({ balance: -854 })
  })

  it('a purchase order above the approval limit waits; reject sends it back to Planned, approve releases it', async () => {
    const { act } = await import('./planning')
    planning.importDemand([{ id: 'D9', customer_name: 'Acme', item_code: 'FG-1', qty: 100, due_date: '2099-09-30' }])
    planning.runMrp()
    const planned = () => planningState().orders.filter((o) => o.status === 'Planned').map((o) => o.id)
    const buys = planningState().orders.filter((o) => o.status === 'Planned' && o.kind === 'Purchase').map((o) => o.id)
    expect(planning.release(planned())).toMatchObject({ Purchase: 1, Waiting: 1 })

    const po = last('purchase_orders')
    expect(po).toMatchObject({ status: 'Awaiting approval' })
    expect(Number(po.amount)).toBeGreaterThan(1000)
    expect(() => planning.receive(String(po.order_no))).toThrow(/cannot be received while it is Awaiting approval/)
    planning.runMrp()
    expect(planned()).toEqual([]) // waiting for approval counts as supply: nothing bought twice

    let ar = last('approval_requests')
    expect(ar).toMatchObject({ doc_no: po.order_no, rule: 'AP-1', role: 'PURCHASE', role_name: 'Purchase manager', status: 'Pending', amount: po.amount })
    expect(() => act('approval_requests', ar, 'reject', { user: 'U-2' })).toThrow('Neha cannot decide: it needs the role Purchase manager')
    expect(act('approval_requests', ar, 'reject', { user: 'U-1', remark: 'Check the price' }).status).toBe('Rejected')
    expect(planningState().orders.filter((o) => buys.includes(o.id)).map((o) => [o.status, o.order_no])).toEqual(buys.map(() => ['Planned', undefined]))

    planning.release(buys)
    ar = last('approval_requests')
    expect(act('approval_requests', ar, 'approve', { user: 'U-1' }).status).toBe('Approved')
    expect(last('purchase_orders')).toMatchObject({ order_no: ar.doc_no, status: 'Released' })
    expect(rows('approval_requests').map((a) => [a.status, a.decided_by_name])).toEqual([['Rejected', 'Vikram'], ['Approved', 'Vikram']])
  })

  it('sales order overview: production orders found through the pegs, quoted vs actual cost', () => {
    expect(rows('production_orders').filter((o) => o.sales_order_no === 'SO-26-00001').length).toBeGreaterThanOrEqual(3)
    const cost = (so: string, element: string) => rows('sales_order_costs').find((r) => r.sales_order_no === so && r.element === element)!
    // SO-26-00001 (no quotation): cut 20 plate parts (0.2 sheet at 50) and 10 tubes of 600 (6 bars' worth at 20)
    expect(cost('SO-26-00001', 'Material')).toMatchObject({ quoted: undefined, actual: 130 })
    const quoted = rows('v_sales_orders').find((o) => o.quotation_no)!.no // from stock: nothing cut for it
    expect(cost(String(quoted), 'Revenue')).toMatchObject({ quoted: 854, actual: 854 })
    expect(cost(String(quoted), 'Margin')).toMatchObject({ quoted: 142.3, actual: undefined })
  })

  it('home: the RFQ → payment strip, KPIs and what needs attention', async () => {
    const { homeSummary } = await import('./home')
    const h = homeSummary(planningState(), '2099-12-31')
    expect(h.steps.map((x) => x.title)).toEqual(['Quotation', 'Sales order', 'Run MRP', 'Release', 'Buy & receive', 'Make', 'Invoice & ship', 'Paid'])
    expect(h.steps.find((x) => x.title === 'Quotation')!.done).toBe(true)
    expect(h.kpis.find((k) => k.id === 'approvals')!.value).toBe('0')
    expect(h.kpis.find((k) => k.id === 'payable')!.value).toMatch(/236/)
    expect(h.alerts.every((a) => a.session && a.text)).toBe(true)
  })
})
