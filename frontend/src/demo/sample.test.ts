import { describe, expect, it, vi } from 'vitest'

// No demo database: every read fails
vi.mock('@/lib/db', () => ({ fetchRows: async () => { throw new Error('not-configured') } }))

const { loadPlanning, planning, planningState } = await import('./planning')
const { costQuote } = await import('./costing')

describe('sample data', () => {
  it('loads the SR130 BOM and demand when the database is not reachable, and MRP gives the client numbers', async () => {
    await loadPlanning()
    const s = planningState()
    expect(s.status).toBe('ready')
    expect(s.bom).toHaveLength(7)
    expect(s.demand).toMatchObject([{ id: expect.stringMatching(/^SO-\d\d-00001$/), customer_ref: 'DEM-001', item_code: 'SR130', qty: 500 }]) // the upload made a sales order

    const run = planning.runMrp()
    expect(run).toMatchObject({ production: 5, purchase: 4, exceptions: 0 }) // 1 assembly + 4 cutting orders
    const pl12 = planningState().orders.find((o) => o.kind === 'Purchase' && o.item_code === 'pl12')!
    expect(pl12).toMatchObject({ qty: 52267500, supplier_code: 'S-2001' })
    expect(pl12.buy!.map((b) => [b.count, b.length, b.width])).toEqual([[15, 3000, 1250]]) // 14.07 sheets by layout, no gap
  })

  it('costs a quotation for SR130 × 500: the MRP purchases × supplier price, finished weight from the standard piece weights', () => {
    const c = costQuote(planningState(), 'SR130', 500, { fab_rate_per_kg: 25, overhead_pct: 12, margin_pct: 18 })
    expect(c.missing).toEqual([])
    expect(c.materials.map((m) => `${m.pieces} × ${m.item_code}`)).toEqual(['181 × TSR200x100x4.0', '15 × pl12', '1 × pl10', '14 × pl8'])
    expect(c.material).toBe(181 * 21800 + 15 * 39500 + 33000 + 14 * 26500) // 4,942,300
    expect(c.weight_kg).toBe(95.918) // tube 79.0 + pl12 9.85 + pl8 6.50 + pl10 0.57 kg
    expect(c.fabrication).toBeCloseTo(95.917595 * 500 * 25, 1)
    expect(c.overhead).toBeCloseTo((c.material! + c.fabrication!) * 0.12, 1)
    expect(c.cost).toBeCloseTo(c.material! + c.fabrication! + c.overhead!, 1)
    expect(c.margin).toBeCloseTo(c.cost! * 0.18, 1)
    expect(c.price).toBe(Math.round(((c.cost! + c.margin!) / 500) * 100) / 100)
  })

  it('cannot cost without a weight: says what is missing, money stays absent', () => {
    const items = planningState().items.map((i) => (i.code === 'pl8' ? { ...i, std_weight_kg: null } : i))
    const c = costQuote({ ...planningState(), items }, 'SR130', 10, { fab_rate_per_kg: 25, overhead_pct: 12, margin_pct: 18 })
    expect(c.missing).toEqual(['pl8: no standard piece weight'])
    expect([c.material !== undefined, c.fabrication, c.price]).toEqual([true, undefined, undefined])
  })

  it('adds a sales order directly (no quotation), which MRP plans', async () => {
    const { planningForm } = await import('./planning')
    const form = planningForm(planningState(), 'v_sales_orders')!
    expect(form.fields.find((f) => f.key === 'item_code')!.options).toEqual([{ value: 'SR130', label: 'SR130 · Beam' }])

    const add = (v: Record<string, string>) => form.create({ customer_code: 'C-1001', item_code: 'SR130', qty: '200', due_date: '2027-03-01', ...v })
    expect(() => add({ customer_code: '' })).toThrow('Choose a customer')
    expect(() => add({ item_code: 'pl12' })).toThrow('pl12 has no bill of materials')
    expect(() => add({ qty: '0' })).toThrow('Quantity must be more than 0')
    expect(add({})).toMatch(/^SO-\d\d-00002$/)
    expect(planningState().demand.map((d) => [d.customer_name, d.qty, d.due_date])).toEqual([['Apex Controls', 500, '2027-02-15'], ['Apex Controls', 200, '2027-03-01']])
    expect(planningState().stale).toBe('Sales order added')
    expect(planning.runMrp().production).toBe(10) // per order: 1 assembly + 4 cutting
  })

  it('loading it again updates the same BOM and sales order (no duplicates)', () => {
    planning.loadSample()
    expect(planningState().bom).toHaveLength(7)
    expect(planningState().demand.filter((d) => d.customer_ref === 'DEM-001')).toHaveLength(1)
  })

  it('SR130 purchase orders wait for approval: plates for the purchase manager, tube (over 25,00,000) for the director', async () => {
    const { planningRows } = await import('./planning')
    planning.runMrp()
    const n = planning.release(planningState().orders.filter((o) => o.status === 'Planned').map((o) => o.id))
    expect(n).toMatchObject({ Purchase: 2, Waiting: 2 })
    // 700 beams by now (500 + the 200 added above)
    expect(planningRows(planningState(), 'approval_requests')!.map((a) => [a.party_name, a.amount, a.role])).toEqual([
      ['Test Tube Supplier', 5515400, 'DIRECTOR'], ['Test Plate Supplier', 1386000, 'PURCHASE'],
    ])
  })
})
