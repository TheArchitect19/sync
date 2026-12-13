// Upload formats and row checks (root CLAUDE.md §6.5). Pure: raw sheet rows in, checked rows out.
import type { BomLine, Demand, Item, StockLine } from './mrp'

export type ImportKind = 'bom' | 'demand' | 'stock'

export const FORMATS: Record<ImportKind, { label: string; columns: string[]; effect: string }> = {
  bom: {
    label: 'Bill of Materials',
    columns: ['Parent', 'Component', 'Description', 'Qty per', 'UoM', 'Make/Buy', 'Lead time (days)'],
    effect: 'Adds or updates each item, and replaces the structure of every parent in the file. Leave Parent empty on the row that defines a finished good.',
  },
  demand: {
    label: 'Demand',
    columns: ['Demand ID', 'Customer', 'FG Code', 'Quantity', 'Due date'],
    effect: 'Replaces all current demand lines.',
  },
  stock: {
    label: 'Stock',
    columns: ['Item', 'Warehouse', 'On hand'],
    effect: 'Updates on-hand for each item and warehouse in the file.',
  },
}

export type Raw = Record<string, unknown>
export type Checked<T> = { line: number; cells: string[]; error?: string; record: T }
export type BomRecord = { item: Item; line?: BomLine }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
/** Cell text by column title, matching headers loosely ("Qty per" = "qty_per" = "QTY PER"). */
const cell = (raw: Raw, column: string) => {
  const key = Object.keys(raw).find((k) => norm(k) === norm(column))
  return key === undefined ? '' : String(raw[key] ?? '').trim()
}
const num = (s: string) => (s === '' ? NaN : Number(s.replace(/,/g, '')))

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** yyyy-mm-dd, or day-first dd-mm-yyyy / dd/mm/yyyy / dd-Mon-yyyy -> yyyy-mm-dd; null if unreadable. */
export function toIsoDate(s: string): string | null {
  const two = (n: number) => String(n).padStart(2, '0')
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${two(+m[2])}-${two(+m[3])}`
  m = s.match(/^(\d{1,2})[-/. ]([a-z]{3}|\d{1,2})[a-z]*[-/. ](\d{4})$/i)
  if (!m) return null
  const month = /\d/.test(m[2]) ? +m[2] : MONTHS.indexOf(m[2].toLowerCase()) + 1
  return month >= 1 && month <= 12 && +m[1] >= 1 && +m[1] <= 31 ? `${m[3]}-${two(month)}-${two(+m[1])}` : null
}

export function checkBom(rows: Raw[], current: { items: Item[]; bom: BomLine[] }): Checked<BomRecord>[] {
  const codes = new Set([...current.items.map((i) => i.code), ...rows.map((r) => cell(r, 'Component'))])
  const parents = new Set(rows.map((r) => cell(r, 'Parent')).filter(Boolean))
  const edges = [
    ...current.bom.filter((b) => !parents.has(b.parent_code)),
    ...rows.map((r) => ({ parent_code: cell(r, 'Parent'), component_code: cell(r, 'Component'), qty_per: 1 })).filter((b) => b.parent_code),
  ]
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
    from === to || edges.some((e) => e.parent_code === from && !seen.has(e.component_code) && (seen.add(e.component_code), reaches(e.component_code, to, seen)))

  return rows.map((r, i) => {
    const [parent, code, description, qtyText, uom, type, leadText] = FORMATS.bom.columns.map((c) => cell(r, c))
    const qty = num(qtyText)
    const lead = num(leadText || '0')
    const error =
      !code ? 'Component is missing'
      : type !== 'Make' && type !== 'Buy' ? 'Make/Buy must be "Make" or "Buy"'
      : !(lead >= 0) ? 'Lead time must be a number of 0 or more'
      : parent && !codes.has(parent) ? `Unknown parent ${parent}`
      : parent && !(qty > 0) ? 'Qty per must be more than 0'
      : parent && reaches(code, parent) ? 'Creates a loop in the BOM'
      : undefined
    const item: Item = { code, description: description || code, item_type: type as Item['item_type'], uom: uom || 'EA', lead_time_days: lead }
    return { line: i + 2, cells: [parent, code, description, qtyText, uom, type, leadText], error, record: { item, line: parent ? { parent_code: parent, component_code: code, qty_per: qty } : undefined } }
  })
}

export function checkDemand(rows: Raw[], current: { items: Item[] }): Checked<Demand>[] {
  const codes = new Set(current.items.map((i) => i.code))
  const seen = new Set<string>()
  return rows.map((r, i) => {
    const [id, customer, code, qtyText, dueText] = FORMATS.demand.columns.map((c) => cell(r, c))
    const due = toIsoDate(dueText)
    const qty = num(qtyText)
    const error =
      !id ? 'Demand ID is missing'
      : seen.has(id) ? `Demand ID ${id} appears twice`
      : !customer ? 'Customer is missing'
      : !codes.has(code) ? `Unknown item ${code || '(empty)'}`
      : !(qty > 0) ? 'Quantity must be more than 0'
      : !due ? 'Due date must be a date (yyyy-mm-dd or dd-mm-yyyy)'
      : undefined
    seen.add(id)
    return { line: i + 2, cells: [id, customer, code, qtyText, dueText], error, record: { id, customer_name: customer, item_code: code, qty, due_date: due ?? '' } }
  })
}

export function checkStock(rows: Raw[], current: { items: Item[] }): Checked<StockLine>[] {
  const codes = new Set(current.items.map((i) => i.code))
  return rows.map((r, i) => {
    const [code, warehouse, onHandText] = FORMATS.stock.columns.map((c) => cell(r, c))
    const onHand = num(onHandText)
    const error =
      !codes.has(code) ? `Unknown item ${code || '(empty)'}`
      : !warehouse ? 'Warehouse is missing'
      : !(onHand >= 0) ? 'On hand must be a number of 0 or more'
      : undefined
    return { line: i + 2, cells: [code, warehouse, onHandText], error, record: { item_code: code, warehouse, on_hand: onHand } }
  })
}
