import { describe, expect, it } from 'vitest'
import { dueOf, invoiceLine, invoiceTotals, matchNote, supplyOf, type TaxCode } from './invoices'
import type { Item } from './mrp'

const company = { name: 'Demo', state: 'Karnataka' }
const taxCodes: TaxCode[] = [{ code: 'GST18', description: 'GST 18%', rate: 18 }]
const beam: Item = { code: 'SR130', description: 'Beam', item_type: 'Make', uom: 'EA', lead_time_days: 5, hsn: '7308', tax_code: 'GST18' }

describe('GST', () => {
  it('same state as the company: CGST + SGST, half the rate each; otherwise IGST', () => {
    expect(supplyOf(company, 'Apex', ' karnataka ')).toBe('Intra-state')
    expect(supplyOf(company, 'Northline', 'Maharashtra')).toBe('Inter-state')
    expect(() => supplyOf(company, 'Nowhere')).toThrow('Nowhere has no state')

    expect(invoiceLine(beam, taxCodes, 500, 18500, 'Intra-state')).toMatchObject({ hsn: '7308', taxable: 9250000, rate: 18, cgst: 832500, sgst: 832500, igst: 0, total: 10915000 })
    expect(invoiceLine(beam, taxCodes, 20, 12900, 'Inter-state')).toMatchObject({ taxable: 258000, cgst: 0, sgst: 0, igst: 46440, total: 304440 })
  })

  it('rounds each tax to paise and adds up the header', () => {
    const l = invoiceLine(beam, taxCodes, 1, 100.05, 'Intra-state')
    expect([l.cgst, l.sgst, l.total]).toEqual([9, 9, 118.05])
    expect(invoiceTotals([l, l])).toEqual({ taxable: 200.1, cgst: 18, sgst: 18, igst: 0, total: 236.1 })
  })

  it('needs a tax code on the item', () => {
    expect(() => invoiceLine({ ...beam, tax_code: null }, taxCodes, 1, 1, 'Intra-state')).toThrow('SR130 has no GST tax code')
  })
})

describe('terms and matching', () => {
  it('due date from the payment terms; unknown terms are due at once', () => {
    const terms = [{ code: 'Net 30', days: 30 }]
    expect(dueOf('2027-01-15', 'Net 30', terms)).toBe('2027-02-14')
    expect(dueOf('2027-01-15', 'Net 90', terms)).toBe('2027-01-15')
  })

  it('purchase line: invoiced pieces vs accepted, price vs PO', () => {
    expect(matchNote({ qty: 10, received: 10, price: 20, ordered_price: 20 })).toBeUndefined()
    expect(matchNote({ qty: 10, received: 7, price: 21, ordered_price: 20 })).toBe('invoiced 10, accepted 7; price 21, PO 20')
  })
})
