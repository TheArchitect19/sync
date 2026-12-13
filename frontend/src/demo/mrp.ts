// MRP engine for the demo (root CLAUDE.md §6.4). Pure: no state, no UI.

export interface Item {
  code: string
  description: string
  item_type: 'Make' | 'Buy'
  item_group?: string | null
  uom: string
  lead_time_days: number
}
export interface BomLine { parent_code: string; component_code: string; qty_per: number }
export interface StockLine { item_code: string; warehouse: string; on_hand: number }
export interface Demand { id: string; customer_name: string; item_code: string; qty: number; due_date: string }

export interface PlannedOrder {
  id: string
  kind: 'Production' | 'Purchase'
  item_code: string
  description: string
  uom: string
  lead_time_days: number
  gross: number // required
  from_stock: number
  qty: number // to order = gross - from_stock
  start_date: string // order / start by
  due_date: string // needed by
  peg: string // demand id or parent planned order id
  exception: string
  status: 'Planned' | 'Released' | 'Received' | 'Completed' | 'Closed' // Received: purchase; Completed / Closed: production
  order_no?: string
}

export interface MrpInput {
  items: Item[]
  bom: BomLine[]
  stock: StockLine[]
  demand: Demand[]
  released: PlannedOrder[] // count as supply
  today: string
  firstId: number
}

export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Demand -> explode BOM -> net against stock -> offset lead time. Lot-for-lot. */
export function runMrp({ items, bom, stock, demand, released, today, firstId }: MrpInput): PlannedOrder[] {
  const itemOf = new Map(items.map((i) => [i.code, i]))
  const available = new Map<string, number>()
  const add = (code: string, qty: number) => available.set(code, (available.get(code) ?? 0) + qty)
  stock.forEach((s) => add(s.item_code, Number(s.on_hand)))
  released.forEach((o) => add(o.item_code, o.qty))

  const orders: PlannedOrder[] = []
  let seq = firstId

  const plan = (code: string, gross: number, due: string, peg: string) => {
    const item = itemOf.get(code)!
    const fromStock = Math.min(available.get(code) ?? 0, gross)
    add(code, -fromStock)
    const qty = gross - fromStock
    if (qty <= 0) return

    const start = addDays(due, -item.lead_time_days)
    const order: PlannedOrder = {
      id: `PL-${String(seq++).padStart(4, '0')}`,
      kind: item.item_type === 'Make' ? 'Production' : 'Purchase',
      item_code: code,
      description: item.description,
      uom: item.uom,
      lead_time_days: item.lead_time_days,
      gross,
      from_stock: fromStock,
      qty,
      start_date: start,
      due_date: due,
      peg,
      exception: start < today ? 'Start date is before today' : '',
      status: 'Planned',
    }
    orders.push(order)
    if (item.item_type === 'Make') {
      bom.filter((b) => b.parent_code === code).forEach((b) => plan(b.component_code, qty * Number(b.qty_per), start, order.id))
    }
  }

  ;[...demand]
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .forEach((d) => plan(d.item_code, Number(d.qty), d.due_date, d.id))
  return orders
}
