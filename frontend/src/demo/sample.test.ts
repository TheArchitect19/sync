import { describe, expect, it, vi } from 'vitest'

// No demo database: every read fails
vi.mock('@/lib/db', () => ({ fetchRows: async () => { throw new Error('not-configured') } }))

const { loadPlanning, planning, planningState } = await import('./planning')

describe('sample data', () => {
  it('loads the SR130 BOM and demand when the database is not reachable, and MRP gives the client numbers', async () => {
    await loadPlanning()
    const s = planningState()
    expect(s.status).toBe('ready')
    expect(s.bom).toHaveLength(7)
    expect(s.demand).toMatchObject([{ id: 'DEM-001', item_code: 'SR130', qty: 500 }])

    const run = planning.runMrp()
    expect(run).toMatchObject({ production: 5, purchase: 4, exceptions: 0 }) // 1 assembly + 4 cutting orders
    const pl12 = planningState().orders.find((o) => o.kind === 'Purchase' && o.item_code === 'pl12')!
    expect(pl12).toMatchObject({ qty: 52267500, supplier_code: 'S-2001' })
    expect(pl12.buy!.map((b) => [b.count, b.length, b.width])).toEqual([[15, 3000, 1250]]) // 14.07 sheets by layout, no gap
  })

  it('adds a demand line for a finished good, with the same checks as the upload', async () => {
    const { planningForm } = await import('./planning')
    const form = planningForm(planningState(), 'v_demand')!
    expect(form.fields.find((f) => f.key === 'id')!.value).toBe('DEM-002')
    expect(form.fields.find((f) => f.key === 'item_code')!.options).toEqual([{ value: 'SR130', label: 'SR130 · Beam' }])

    const add = (v: Record<string, string>) => form.create({ id: 'DEM-002', customer_name: 'Northline Systems', item_code: 'SR130', qty: '200', due_date: '2027-03-01', ...v })
    expect(() => add({ id: 'DEM-001' })).toThrow('Demand ID DEM-001 already exists')
    expect(() => add({ item_code: 'pl12' })).toThrow('pl12 has no bill of materials')
    expect(() => add({ qty: '0' })).toThrow('Quantity must be more than 0')
    expect(add({})).toBe('DEM-002')
    expect(planningState().demand.map((d) => [d.id, d.qty, d.due_date])).toEqual([['DEM-001', 500, '2027-02-15'], ['DEM-002', 200, '2027-03-01']])
    expect(planningState().stale).toBe('Demand added')
    expect(planning.runMrp().production).toBe(10) // per demand line (DEM-001 and the new DEM-002): 1 assembly + 4 cutting
  })

  it('loading it again replaces the same BOM and demand (no duplicates)', () => {
    planning.loadSample()
    expect(planningState().bom).toHaveLength(7)
    expect(planningState().demand).toHaveLength(1)
  })
})
