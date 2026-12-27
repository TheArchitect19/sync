// Stock with a status, and a log of every change (Stock Movements). Pure: no state, no UI.
// Raw material quantities are mm² (plates) or mm (tubes); everything else in its unit.
import { clean } from './nesting'
import type { StockLine } from './mrp'

/** Available = usable; In inspection = received, waiting for the inspection result; Rejected = waiting to go back. */
export type StockStatus = 'Available' | 'In inspection' | 'Rejected'

export interface Movement {
  id: number
  date: string
  item_code: string
  warehouse: string
  status: StockStatus
  qty: number // + in, - out
  type: string // what moved it: 'Goods receipt', 'Inspection', 'Issue to production', …
  doc_no: string
}

export const statusOf = (s: StockLine): StockStatus => s.status ?? 'Available'

/** On hand of an item in one status (default: what can be used), in all warehouses or one. */
export const onHandOf = (stock: StockLine[], code: string, status: StockStatus = 'Available', warehouse?: string) =>
  clean(stock.filter((s) => s.item_code === code && statusOf(s) === status && (!warehouse || s.warehouse === warehouse))
    .reduce((n, s) => n + Number(s.on_hand), 0))

interface Why { type: string; doc: string }

/**
 * A batch of stock changes on a copy of the stock: `add` and `take` update the lines and log a movement each.
 * The caller saves `stock` and `moves` together.
 */
export function stockChange(start: StockLine[], date: string, firstId: number) {
  let stock = start
  const moves: Movement[] = []
  const log = (s: Pick<StockLine, 'item_code' | 'warehouse'>, status: StockStatus, qty: number, why: Why) =>
    moves.push({ id: firstId + moves.length, date, item_code: s.item_code, warehouse: s.warehouse, status, qty: clean(qty), type: why.type, doc_no: why.doc })

  return {
    get stock() { return stock },
    moves,
    /** Into the item's line of that status (warehouse: given, else where the item already is, else WH-MAIN). */
    add(code: string, qty: number, status: StockStatus, why: Why, warehouse?: string) {
      if (!(qty > 0)) return
      const wh = warehouse ?? stock.find((s) => s.item_code === code)?.warehouse ?? 'WH-MAIN'
      const i = stock.findIndex((s) => s.item_code === code && s.warehouse === wh && statusOf(s) === status)
      stock = i < 0
        ? [...stock, { item_code: code, warehouse: wh, on_hand: clean(qty), ...(status === 'Available' ? {} : { status }) }]
        : stock.map((s, j) => (j === i ? { ...s, on_hand: clean(Number(s.on_hand) + qty) } : s))
      log({ item_code: code, warehouse: wh }, status, qty, why)
    },
    /** Out of the item's lines of that status (in one warehouse, or any), in order. Throws when there is not enough. */
    take(code: string, qty: number, status: StockStatus, why: Why, warehouse?: string) {
      if (!(qty > 0)) return
      const has = onHandOf(stock, code, status, warehouse)
      if (has < qty) throw new Error(`${code} needs ${qty} ${status.toLowerCase()}${warehouse ? ` in ${warehouse}` : ''}, has ${has}`)
      let left = qty
      stock = stock.map((s) => {
        if (s.item_code !== code || statusOf(s) !== status || (warehouse && s.warehouse !== warehouse) || left <= 0) return s
        const n = Math.min(left, Number(s.on_hand))
        left = clean(left - n)
        if (n > 0) log(s, status, -n, why)
        return { ...s, on_hand: clean(Number(s.on_hand) - n) }
      })
    },
  }
}
