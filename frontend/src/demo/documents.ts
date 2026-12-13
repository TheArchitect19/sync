import { useSyncExternalStore } from 'react'

// Status actions on the demo documents (quotations, orders, receipts, …). The demo tables are read-only,
// so a change lives in this browser until a refresh, like the MRP demo. The real API takes over later.
type Row = Record<string, unknown>
type Rule = { from: string[]; to: string }

/** Per source (table/view): its key column and which action moves which status to which. */
const DOCS: Record<string, { key: string; actions: Record<string, Rule> }> = {
  v_quotations: { key: 'no', actions: { send: { from: ['Draft'], to: 'Sent' }, accept: { from: ['Sent'], to: 'Accepted' }, lose: { from: ['Sent'], to: 'Lost' } } },
  v_sales_orders: { key: 'no', actions: { close: { from: ['Shipped'], to: 'Closed' } } },
  v_purchase_requisitions: { key: 'no', actions: { approve: { from: ['Draft'], to: 'Approved' }, reject: { from: ['Draft'], to: 'Rejected' } } },
  v_shipments: { key: 'no', actions: { pick: { from: ['Planned'], to: 'Picked' }, ship: { from: ['Picked'], to: 'Shipped' } } },
  transfers: { key: 'no', actions: { dispatch: { from: ['Draft'], to: 'In transit' }, receive: { from: ['In transit'], to: 'Received' } } },
}

let changed = new Map<string, string>() // `${source}|${key}` -> new status
const listeners = new Set<() => void>()

/** Whether `action` can be done on this row now. */
export function allowed(source: string, row: Row, action: string) {
  const rule = DOCS[source]?.actions[action]
  return !!rule && rule.from.includes(String(row.status))
}

/** Does the action; returns the new status. */
export function act(source: string, row: Row, action: string) {
  if (!allowed(source, row, action)) throw new Error(`${action} is not possible while the status is ${String(row.status)}`)
  const to = DOCS[source].actions[action].to
  changed = new Map(changed).set(`${source}|${String(row[DOCS[source].key])}`, to)
  listeners.forEach((l) => l())
  return to
}

export type Changes = ReadonlyMap<string, string>
export const currentChanges = (): Changes => changed

/** Rows with the statuses changed in this browser applied. */
export function withChanges<T extends Row>(changes: Changes, source: string, rows: T[]): T[] {
  const doc = DOCS[source]
  if (!doc || changes.size === 0) return rows
  return rows.map((r) => {
    const status = changes.get(`${source}|${String(r[doc.key])}`)
    return status ? { ...r, status } : r
  })
}

/** The current changes; re-renders when a status changes. */
export function useDocumentChanges(): Changes {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => changed,
  )
}
