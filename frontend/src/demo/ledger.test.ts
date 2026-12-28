import { describe, expect, it } from 'vitest'
import { invoiceLine, type Invoice } from './invoices'
import { ageing, journal, settled, trialBalance, type Account, type Settlement } from './ledger'
import type { Item } from './mrp'

const accounts: Account[] = [
  ['1100', 'Bank', 'Asset', 'bank'], ['1200', 'Trade receivables', 'Asset', 'receivables'], ['1430', 'Input IGST', 'Asset', 'igst_input'],
  ['2100', 'Trade payables', 'Liability', 'payables'], ['2210', 'Output CGST', 'Liability', 'cgst_output'], ['2220', 'Output SGST', 'Liability', 'sgst_output'],
  ['4000', 'Sales', 'Income', 'sales'], ['5000', 'Purchases', 'Expense', 'purchases'],
].map(([code, name, type, role]) => ({ code, name, type: type as Account['type'], role }))
const item = (code: string): Item => ({ code, description: code, item_type: 'Buy', uom: 'EA', lead_time_days: 0, tax_code: 'GST18' })
const tax = [{ code: 'GST18', description: '18%', rate: 18 }]
const inv = (no: string, kind: Invoice['kind'], supply: Invoice['supply'], qty: number, price: number, due_date: string): Invoice => ({
  no, kind, party_code: kind === 'Sales' ? 'C-1' : 'S-1', party_name: kind, party_state: '', supply, date: '2027-01-15', due_date, order_no: '', status: 'Open',
  lines: [invoiceLine(item('X'), tax, qty, price, supply)],
})
const sale = inv('SI-1', 'Sales', 'Intra-state', 10, 85.4, '2027-02-14') // 854 + 76.86 + 76.86 = 1007.72
const buy = inv('PI-1', 'Purchase', 'Inter-state', 10, 25, '2027-03-01') // 250 + 45 IGST = 295
const money: Settlement[] = [
  { no: 'RC-1', kind: 'Receipt', invoice_no: 'SI-1', party_code: 'C-1', party_name: 'Sales', date: '2027-02-01', amount: 500 },
  { no: 'PY-1', kind: 'Payment', invoice_no: 'PI-1', party_code: 'S-1', party_name: 'Purchase', date: '2027-02-10', amount: 295 },
]

describe('journal entries from the documents', () => {
  it('sales invoice: Dr receivables, Cr sales and output CGST / SGST; purchase: Dr purchases and input IGST, Cr payables', () => {
    const entries = journal([sale, buy], [], accounts)
    const [si, pi] = ['SI-1', 'PI-1'].map((no) => entries.find((e) => e.doc_no === no)!)
    expect(si.lines).toEqual([
      { account: '1200', debit: 1007.72, credit: 0 }, { account: '4000', debit: 0, credit: 854 },
      { account: '2210', debit: 0, credit: 76.86 }, { account: '2220', debit: 0, credit: 76.86 },
    ])
    expect(pi.lines).toEqual([{ account: '5000', debit: 250, credit: 0 }, { account: '1430', debit: 45, credit: 0 }, { account: '2100', debit: 0, credit: 295 }])
  })

  it('receipt: Dr bank / Cr receivables; payment: Dr payables / Cr bank; oldest first', () => {
    const entries = journal([sale, buy], money, accounts)
    expect(entries.map((e) => e.no)).toEqual(['JE-PI-1', 'JE-SI-1', 'JE-RC-1', 'JE-PY-1'])
    expect(entries[2].lines).toEqual([{ account: '1100', debit: 500, credit: 0 }, { account: '1200', debit: 0, credit: 500 }])
    expect(entries[3].lines).toEqual([{ account: '2100', debit: 295, credit: 0 }, { account: '1100', debit: 0, credit: 295 }])
  })
})

describe('ledgers and trial balance', () => {
  it('outstanding and ageing by days past the due date', () => {
    expect(settled(sale, money)).toEqual({ paid: 500, outstanding: 507.72 })
    expect(ageing([sale], money, '2027-02-14')).toMatchObject({ not_due: 507.72, d1_30: 0 })
    expect(ageing([sale], money, '2027-03-20')).toMatchObject({ not_due: 0, d31_60: 507.72 }) // 34 days late
    expect(ageing([sale], [], '2027-06-01')).toMatchObject({ d90_plus: 1007.72 })
  })

  it('trial balance balances: debit balances = credit balances', () => {
    const tb = trialBalance(journal([sale, buy], money, accounts), accounts)
    const row = (code: string) => tb.find((r) => r.code === code)!
    expect([row('1100').balance_dr, row('1200').balance_dr, row('2100').balance_cr, row('4000').balance_cr]).toEqual([205, 507.72, 0, 854])
    expect(tb[tb.length - 1]).toMatchObject({ code: 'Total', balance_dr: 1007.72, balance_cr: 1007.72, status: 'Balanced' })
  })
})
