// Warehouses and what each is used for. Pure: no state, no UI.
// A goods receipt goes to the Receiving warehouse, production takes material only from the Production warehouse,
// and a finished good goes to the Finished goods warehouse. Which warehouse has which use is data.

export type WarehouseUse = 'Receiving' | 'Production' | 'Finished goods'
export interface Warehouse { code: string; name: string; city?: string | null; kind?: string | null; use?: WarehouseUse | null }

/** The client's three stores. Merged with the database's warehouses: the seed adds a use and any missing warehouse. */
export const SEED_WAREHOUSES: Warehouse[] = [
  { code: 'WH-MAIN', name: 'Main Store', kind: 'Stores', use: 'Receiving' },
  { code: 'WH-SHOP', name: 'Shop Floor', kind: 'Production', use: 'Production' },
  { code: 'WH-FG', name: 'FG Store', kind: 'Finished goods', use: 'Finished goods' },
]

export function mergeWarehouses(fromDb: Warehouse[], seed: Warehouse[] = SEED_WAREHOUSES): Warehouse[] {
  const byCode = new Map(fromDb.map((w) => [w.code, { ...w }]))
  for (const s of seed) byCode.set(s.code, { ...s, ...byCode.get(s.code), use: byCode.get(s.code)?.use ?? s.use })
  return [...byCode.values()]
}

/** The warehouse with that use (undefined when none has it: then any warehouse will do). */
export const warehouseFor = (warehouses: Warehouse[], use: WarehouseUse) => warehouses.find((w) => w.use === use)?.code
