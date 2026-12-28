// Finance (root CLAUDE.md §8 step 8). Pure: no state, no UI.
// Journal entries are worked out from the documents (invoices, receipts, payments), so the books always agree with
// them. Accounts come from the chart of accounts; `role` says which account a posting goes to.
import type { Invoice } from './invoices'

export interface Account { code: string; name: string; type: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense'; role?: string | null }
/** Money received from a customer (Receipt) or paid to a supplier (Payment) against one invoice. */
export interface Settlement {
  no: string // RC-26-00001 / PY-26-00001
  kind: 'Receipt' | 'Payment'
  invoice_no: string
  party_code?: string
  party_name: string
  date: string
  amount: number
  reference?: string
}
export interface JournalLine { account: string; debit: number; credit: number }
export interface JournalEntry { no: string; date: string; doc_type: string; doc_no: string; party_code?: string; party_name: string; lines: JournalLine[] }

const round2 = (n: number) => Math.round(n * 100) / 100
const sum = (xs: number[]) => round2(xs.reduce((n, x) => n + x, 0))

/**
 * Sales invoice: Dr receivables, Cr sales and output GST. Purchase invoice: Dr purchases and input GST, Cr payables.
 * Receipt: Dr bank, Cr receivables. Payment: Dr payables, Cr bank. A role with no account posts to the role name.
 */
export function journal(invoices: Invoice[], settlements: Settlement[], accounts: Account[]): JournalEntry[] {
  const acc = (role: string) => accounts.find((a) => a.role === role)?.code ?? role
  const dr = (role: string, n: number): JournalLine[] => (n ? [{ account: acc(role), debit: round2(n), credit: 0 }] : [])
  const cr = (role: string, n: number): JournalLine[] => (n ? [{ account: acc(role), debit: 0, credit: round2(n) }] : [])
  const entries: JournalEntry[] = []
  for (const x of invoices) {
    const t = (k: 'taxable' | 'cgst' | 'sgst' | 'igst' | 'total') => sum(x.lines.map((l) => l[k]))
    const sale = x.kind === 'Sales'
    const side = sale ? cr : dr
    const tax = sale ? 'output' : 'input'
    entries.push({
      no: `JE-${x.no}`, date: x.date, doc_type: `${x.kind} invoice`, doc_no: x.no, party_code: x.party_code, party_name: x.party_name,
      lines: [
        ...(sale ? dr('receivables', t('total')) : []),
        ...side(sale ? 'sales' : 'purchases', t('taxable')),
        ...side(`cgst_${tax}`, t('cgst')), ...side(`sgst_${tax}`, t('sgst')), ...side(`igst_${tax}`, t('igst')),
        ...(sale ? [] : cr('payables', t('total'))),
      ],
    })
  }
  for (const s of settlements)
    entries.push({
      no: `JE-${s.no}`, date: s.date, doc_type: s.kind, doc_no: s.no, party_code: s.party_code, party_name: s.party_name,
      lines: s.kind === 'Receipt' ? [...dr('bank', s.amount), ...cr('receivables', s.amount)] : [...dr('payables', s.amount), ...cr('bank', s.amount)],
    })
  return entries.sort((a, b) => a.date.localeCompare(b.date) || a.no.localeCompare(b.no))
}

/** Received / paid so far and still open on one invoice. */
export function settled(x: Invoice, settlements: Settlement[]) {
  const paid = sum(settlements.filter((s) => s.invoice_no === x.no).map((s) => s.amount))
  return { paid, outstanding: round2(sum(x.lines.map((l) => l.total)) - paid) }
}

const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)

/** Outstanding of one party's invoices by days past the due date, as of a date. */
export function ageing(invoices: Invoice[], settlements: Settlement[], asOf: string) {
  const buckets = { not_due: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90_plus: 0 }
  for (const x of invoices) {
    const { outstanding } = settled(x, settlements)
    const late = days(x.due_date, asOf)
    const key = late <= 0 ? 'not_due' : late <= 30 ? 'd1_30' : late <= 60 ? 'd31_60' : late <= 90 ? 'd61_90' : 'd90_plus'
    buckets[key] = round2(buckets[key] + outstanding)
  }
  return buckets
}

/** Per account: debits, credits and the balance on its side; the last row is the total, Balanced when Dr = Cr. */
export function trialBalance(entries: JournalEntry[], accounts: Account[]) {
  const lines = entries.flatMap((e) => e.lines)
  const codes = [...accounts.map((a) => a.code), ...lines.map((l) => l.account).filter((c) => !accounts.some((a) => a.code === c))]
  const rows = [...new Set(codes)].map((code) => {
    const mine = lines.filter((l) => l.account === code)
    const debit = sum(mine.map((l) => l.debit))
    const credit = sum(mine.map((l) => l.credit))
    const a = accounts.find((x) => x.code === code)
    return { code, name: a?.name ?? 'Not in the chart of accounts', type: a?.type, debit, credit, balance_dr: debit > credit ? round2(debit - credit) : 0, balance_cr: credit > debit ? round2(credit - debit) : 0 }
  })
  const dr = sum(rows.map((r) => r.balance_dr))
  const crTotal = sum(rows.map((r) => r.balance_cr))
  const total = { code: 'Total', name: 'Total', type: undefined, debit: sum(rows.map((r) => r.debit)), credit: sum(rows.map((r) => r.credit)), balance_dr: dr, balance_cr: crTotal }
  return [...rows.map((r) => ({ ...r, status: '' })), { ...total, status: dr === crTotal ? 'Balanced' : 'Out of balance' }]
}
