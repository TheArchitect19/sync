import type { ModuleDef } from './define'

// Client demo (BOM -> demand -> MRP -> release -> receive (GRN) -> stock -> complete production -> return leftover).
// While DEMO_ONLY is true the menu, command palette, tabs and links show only these sessions;
// everything else stays in the code. Set it to false to show the whole ERP again.
export const DEMO_ONLY = true

const DEMO_SESSIONS = new Set([
  'master.items',
  'planning.planning-cockpit',
  'planning.customer-demand',
  'planning.mrp-run',
  'planning.planned-orders',
  'mfg.bills-of-material',
  'mfg.production-orders',
  'proc.purchase-orders',
  'proc.purchase-returns',
  'wh.stock-on-hand',
  'wh.goods-receipts',
  'tools.data-import',
])

/** The modules with only the demo sessions (empty groups and modules dropped). */
export function forDemo(modules: ModuleDef[]): ModuleDef[] {
  if (!DEMO_ONLY) return modules
  return modules
    .map((m) => ({
      ...m,
      groups: m.groups.map((g) => ({ ...g, sessions: g.sessions.filter((s) => DEMO_SESSIONS.has(s.id)) })).filter((g) => g.sessions.length),
    }))
    .filter((m) => m.groups.length)
}
