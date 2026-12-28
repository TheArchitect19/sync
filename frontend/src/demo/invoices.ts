// Invoicing rules (root CLAUDE.md §8 step 7). Pure: no state, no UI.
// GST: CGST + SGST (half the rate each) when the party is in the company's state, IGST otherwise; the rate comes from
// the item's GST tax code. A purchase invoice is checked against the PO price and the pieces accepted at the GRN.
import { addDays, type Item } from './mrp'

export interface TaxCode { code: string; description: string; rate: number } // rate in %
export interface PaymentTerm { code: string; description?: string; days: number }
export interface Company { name: string; state: string; gstin?: string }

export interface InvoiceLine {
  item_code: string
  hsn?: string
  tax_code: string
  qty: number
  uom: string
  price: number
  taxable: number
  rate: number
  cgst: number
  sgst: number
  igst: number
  total: number
  ordered_price?: number // purchase: PO price
  received?: number // purchase: pieces accepted at the goods receipt
  note?: string // purchase: why it does not match
}
export interface Invoice {
  no: string // SI-26-00001 / PI-26-00001
  kind: 'Sales' | 'Purchase'
  party_code?: string
  party_name: string
  party_state: string
  supply: 'Intra-state' | 'Inter-state'
  date: string
  terms?: string
  due_date: string
  order_no: string // sales order / purchase order
  supplier_invoice_no?: string
  status: 'Open' | 'Blocked' // Blocked: purchase invoice that does not match, until released
  lines: InvoiceLine[]
}

const round2 = (n: number) => Math.round(n * 100) / 100

export function supplyOf(company: Company | undefined, partyName: string, partyState?: string): Invoice['supply'] {
  if (!company?.state) throw new Error('Set the company state first (company row of the demo data)')
  if (!partyState) throw new Error(`${partyName} has no state: GST cannot be worked out`)
  return partyState.trim().toLowerCase() === company.state.trim().toLowerCase() ? 'Intra-state' : 'Inter-state'
}

/** Due date from the party's payment terms (Net 30 = 30 days); unknown terms are due at once. */
export const dueOf = (date: string, terms: string | undefined, list: PaymentTerm[]) => addDays(date, list.find((t) => t.code === terms)?.days ?? 0)

/** One invoice line with its GST. */
export function invoiceLine(item: Item | undefined, taxCodes: TaxCode[], qty: number, price: number, supply: Invoice['supply']): InvoiceLine {
  if (!item) throw new Error('Unknown item')
  const tax = taxCodes.find((t) => t.code === item.tax_code)
  if (!tax) throw new Error(`${item.code} has no GST tax code (Items)`)
  if (!(qty > 0) || !(price >= 0)) throw new Error(`${item.code}: quantity must be more than 0 and price 0 or more`)
  const taxable = round2(qty * price)
  const half = supply === 'Intra-state' ? round2((taxable * tax.rate) / 200) : 0
  const igst = supply === 'Inter-state' ? round2((taxable * tax.rate) / 100) : 0
  return {
    item_code: item.code, hsn: item.hsn ?? undefined, tax_code: tax.code, qty, uom: item.uom, price, taxable, rate: tax.rate,
    cgst: half, sgst: half, igst, total: round2(taxable + 2 * half + igst),
  }
}

/** Three-way match of one purchase invoice line: invoiced vs accepted pieces and vs the PO price. */
export function matchNote(l: Pick<InvoiceLine, 'qty' | 'price' | 'ordered_price' | 'received'>) {
  const notes = [
    l.received !== undefined && l.qty !== l.received ? `invoiced ${l.qty}, accepted ${l.received}` : '',
    l.ordered_price !== undefined && l.price !== l.ordered_price ? `price ${l.price}, PO ${l.ordered_price}` : '',
  ].filter(Boolean)
  return notes.join('; ') || undefined
}

/** Header totals of an invoice. */
export function invoiceTotals(lines: InvoiceLine[]) {
  const sum = (k: 'taxable' | 'cgst' | 'sgst' | 'igst' | 'total') => round2(lines.reduce((n, l) => n + l[k], 0))
  return { taxable: sum('taxable'), cgst: sum('cgst'), sgst: sum('sgst'), igst: sum('igst'), total: sum('total') }
}
