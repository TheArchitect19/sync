// BOM structure for the tree view. Pure: no state, no UI. Works on v_bom_lines rows.
import type { BomLine } from './mrp'

export type BomViewLine = BomLine & {
  component_description?: string
  uom?: string
  component_type?: string
  lead_time_days?: number
  landed_per_fg?: number
  net_per_fg?: number
  std_length?: number | null
  std_width?: number | null
  std_thickness?: number | null
}
export type TreeRow = BomViewLine & { id: string; level: number; total: number }

/** Parents that are not a component of anything: the finished goods. */
export function topLevelParents(lines: BomLine[]): string[] {
  const used = new Set(lines.map((l) => l.component_code))
  return [...new Set(lines.map((l) => l.parent_code))].filter((p) => !used.has(p)).sort()
}

/** Every component under `root`, depth first, with level and quantity per one root (`total`). Stops at cycles. */
export function explodeBom<T extends BomLine>(lines: T[], root: string): (T & { id: string; level: number; total: number })[] {
  const rows: (T & { id: string; level: number; total: number })[] = []
  const walk = (parent: string, level: number, mult: number, path: Set<string>) => {
    for (const l of lines.filter((x) => x.parent_code === parent)) {
      const total = mult * l.qty_per
      rows.push({ ...l, id: `${rows.length}`, level, total })
      if (!path.has(l.component_code)) walk(l.component_code, level + 1, total, new Set(path).add(l.component_code))
    }
  }
  walk(root, 1, 1, new Set([root]))
  return rows
}

/** Total on hand per item across warehouses. */
export function onHandByItem(stock: { item_code: string; on_hand: number }[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of stock) m.set(s.item_code, (m.get(s.item_code) ?? 0) + s.on_hand)
  return m
}
