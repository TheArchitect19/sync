// Upload formats and row checks (root CLAUDE.md §6.5). Pure: raw sheet rows in, checked rows out.
import { byLength, type BomLine, type Demand, type Item, type StockLine } from './mrp'
import { defaultGroup } from './item-groups'

export type ImportKind = 'bom' | 'demand' | 'stock'

export const FORMATS: Record<ImportKind, { label: string; columns: string[]; effect: string }> = {
  bom: {
    label: 'Bill of Materials',
    columns: ['FG', 'FG desc', 'Level', 'Item no', 'Section/desc', 'Parts', 'Thickness', 'Width', 'Length in mm', 'Qty', 'Wastage',
      'Std length', 'Std width', 'Std thickness', 'Cut allowance', 'Lead time (days)'],
    effect:
      'One row per finished good (Level 0), then its parts (Level 1, 2, …); a row belongs to the nearest row above it with one level less. ' +
      'Parts = the raw material a part is cut from; leave it empty for a sub-assembly. Width empty or 1 = tube / section, bought by length; ' +
      'otherwise a plate, bought by laying each part out on the standard sheet with no gap. Std length / width / thickness = the size the supplier sells (only whole pieces are bought). ' +
      'Wastage is not used: leftover material goes to stock. ' +
      'Cut allowance (mm per cut) and Lead time are optional. Replaces the structure of every finished good in the file.',
  },
  demand: {
    label: 'Demand',
    columns: ['Demand ID', 'Customer', 'FG Code', 'Quantity', 'Due date'],
    effect: 'Each Demand ID becomes a confirmed sales order (customer reference = Demand ID); an open order with the same reference is updated.',
  },
  stock: {
    label: 'Stock',
    columns: ['Item', 'Warehouse', 'On hand'],
    effect: 'Updates on-hand for each item and warehouse in the file: pieces for finished goods and parts, total mm² for plates, total mm for tubes.',
  },
}

export type Raw = Record<string, unknown>
export type Checked<T> = { line: number; cells: string[]; error?: string; record: T }
export type BomRecord = { items: Item[]; line?: BomLine }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
/** Cell text by column title, matching headers loosely ("Qty per" = "qty_per" = "QTY PER"). */
const cell = (raw: Raw, column: string) => {
  const key = Object.keys(raw).find((k) => norm(k) === norm(column))
  return key === undefined ? '' : String(raw[key] ?? '').trim()
}
const num = (s: string) => (s === '' ? NaN : Number(s.replace(/,/g, '')))
const opt = (s: string) => (s === '' ? undefined : num(s))

/**
 * Sheet as arrays -> rows keyed by column title. The header is the first row naming at least three of
 * the expected columns, so title rows above it (as in the client's template) are skipped. `line` = sheet row.
 */
export function sheetRows(aoa: unknown[][], columns: string[]): (Raw & { __line: number })[] {
  const wanted = new Set(columns.map(norm))
  const h = aoa.findIndex((r) => r.filter((c) => wanted.has(norm(String(c ?? '')))).length >= Math.min(3, columns.length))
  if (h < 0) return []
  const header = aoa[h].map((c) => String(c ?? '').trim())
  return aoa
    .slice(h + 1)
    .map((r, i) => ({ ...Object.fromEntries(header.map((k, j) => [k, r[j] ?? ''])), __line: h + i + 2 }))
    .filter((r: Raw) => header.some((k) => k && String(r[k] ?? '').trim() !== ''))
}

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

const lineOf = (r: Raw, i: number) => (typeof r.__line === 'number' ? r.__line : i + 2)

export function checkBom(rows: Raw[], current: { items: Item[]; bom: BomLine[] }): Checked<BomRecord>[] {
  const known = new Map(current.items.map((i) => [i.code, i]))
  const path: string[] = [] // path[level] = item code of the last row at that level
  const std = new Map<string, string>() // material -> its standard size in this file
  const fileParents = new Set<string>()
  const lines: BomLine[] = []

  const checked = rows.map((r, i): Checked<BomRecord> => {
    const c = FORMATS.bom.columns.map((col) => cell(r, col))
    const [fg, fgDesc, levelText, itemNo, desc, material, thick, width, length, qty, , stdL, stdW, stdT, cutText, leadText] = c
    const level = num(levelText)
    const lead = opt(leadText)
    const make = (code: string, description: string, kind: 'fg' | 'sub-assembly' | 'part'): Item => {
      const old = known.get(code)
      return {
        ...old, code, description: description || old?.description || code, item_type: 'Make', uom: old?.uom ?? 'EA',
        lead_time_days: lead ?? old?.lead_time_days ?? 0, item_group: old?.item_group || defaultGroup(kind),
      }
    }
    const fail = (error: string) => ({ line: lineOf(r, i), cells: c, error, record: { items: [] } })

    if (!(Number.isInteger(level) && level >= 0)) return fail('Level must be 0, 1, 2, …')
    if (!(lead === undefined || lead >= 0)) return fail('Lead time must be a number of 0 or more')
    if (level === 0) {
      if (!fg) return fail('FG is missing')
      path.length = 0
      path[0] = fg
      fileParents.add(fg)
      return { line: lineOf(r, i), cells: c, record: { items: [make(fg, fgDesc, 'fg')] } }
    }

    const parent = path[level - 1] ?? (level === 1 ? fg : '')
    if (!parent) return fail(`No level ${level - 1} row above this one`)
    if (!itemNo) return fail('Item no is missing')
    const q = num(qty)
    if (!(q > 0)) return fail('Qty must be more than 0')
    path.length = level
    path[level] = itemNo
    fileParents.add(parent)

    if (!material) {
      const line: BomLine = { parent_code: parent, component_code: itemNo, qty_per: q, description: desc || null }
      lines.push(line)
      return { line: lineOf(r, i), cells: c, record: { items: [make(itemNo, desc, 'sub-assembly')], line } }
    }

    const w = opt(width)
    const l = num(length)
    const sL = opt(stdL) ?? known.get(material)?.std_length ?? NaN
    const sW = opt(stdW) ?? known.get(material)?.std_width ?? null
    const sT = opt(stdT) ?? known.get(material)?.std_thickness ?? opt(thick) ?? null
    const ca = opt(cutText) ?? 0
    const line: BomLine = {
      parent_code: parent, component_code: itemNo, qty_per: q, description: desc || null, material,
      thickness: opt(thick) ?? null, width: w ?? null, length: l, cut_allowance: ca,
    }
    const plate = !byLength(line)
    const size = `${sL}×${plate ? sW : '-'}×${sT}`
    const error =
      !(l > 0) ? 'Length in mm must be more than 0'
      : w !== undefined && !(w > 0) ? 'Width must be more than 0 (or empty for a tube)'
      : !(ca >= 0) ? 'Cut allowance must be 0 or more'
      : !(sL > 0) ? `Std length is missing for ${material}`
      : plate && !(Number(sW) > 0) ? `Std width is missing for plate ${material}`
      : std.has(material) && std.get(material) !== size ? `${material} has a different standard size on an earlier row`
      : !plate && l + ca > sL ? `A ${l} mm piece does not fit the ${sL} mm standard length`
      : plate && !((l + ca <= sL && w! + ca <= Number(sW)) || (l + ca <= Number(sW) && w! + ca <= sL)) ? `A ${w}×${l} piece does not fit the ${sW}×${sL} sheet`
      : undefined
    std.set(material, size)
    const old = known.get(material)
    const raw: Item = {
      ...old, code: material, description: old?.description ?? material, item_type: 'Buy', uom: plate ? 'mm²' : 'mm',
      lead_time_days: old?.lead_time_days ?? 0, std_length: sL, std_width: plate ? sW : null, std_thickness: sT,
      item_group: old?.item_group || defaultGroup(plate ? 'plate' : 'tube'),
    }
    if (!error) lines.push(line)
    return { line: lineOf(r, i), cells: c, error, record: { items: [make(itemNo, desc, 'part'), raw], line } }
  })

  // A sub-assembly needs rows under it; and no item may end up inside itself
  const edges = [...current.bom.filter((b) => !fileParents.has(b.parent_code)), ...lines]
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
    from === to || edges.some((e) => e.parent_code === from && !seen.has(e.component_code) && (seen.add(e.component_code), reaches(e.component_code, to, seen)))
  return checked.map((r) => {
    const l = r.record.line
    if (r.error || !l) return r
    if (!l.material && !lines.some((x) => x.parent_code === l.component_code))
      return { ...r, error: 'Give its raw material (Parts), or add rows one level below it' }
    if (reaches(l.component_code, l.parent_code)) return { ...r, error: 'Creates a loop in the BOM' }
    return r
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
    return { line: lineOf(r, i), cells: [id, customer, code, qtyText, dueText], error, record: { id, customer_name: customer, item_code: code, qty, due_date: due ?? '' } }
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
    return { line: lineOf(r, i), cells: [code, warehouse, onHandText], error, record: { item_code: code, warehouse, on_hand: onHand } }
  })
}
