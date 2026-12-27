// Item groups, two levels (group -> sub-group). Pure: no state, no UI.
// The seed groups suit the client's steel work; groups found on items (from the database or an upload) are added.
import type { Item } from './mrp'

export interface ItemGroup { code: string; description: string; parent: string | null }

export const SEED_GROUPS: ItemGroup[] = [
  { code: 'RM', description: 'Raw material', parent: null },
  { code: 'PLATE', description: 'Plates', parent: 'RM' },
  { code: 'TUBE', description: 'Tubes and sections', parent: 'RM' },
  { code: 'MFG', description: 'Made in house', parent: null },
  { code: 'FG', description: 'Finished goods', parent: 'MFG' },
  { code: 'SA', description: 'Sub-assemblies', parent: 'MFG' },
  { code: 'PART', description: 'Cut parts', parent: 'MFG' },
]

/** The group an uploaded item gets when it has none: what kind of BOM row it came from. */
export function defaultGroup(kind: 'fg' | 'sub-assembly' | 'part' | 'plate' | 'tube') {
  return { fg: 'FG', 'sub-assembly': 'SA', part: 'PART', plate: 'PLATE', tube: 'TUBE' }[kind]
}

/** Group rows for the screens: seed groups plus any group used on an item, with item and sub-group counts. */
export function groupRows(items: Pick<Item, 'item_group'>[], groups: ItemGroup[] = SEED_GROUPS) {
  const all = [...groups]
  for (const g of new Set(items.map((i) => i.item_group).filter((g): g is string => !!g)))
    if (!all.some((x) => x.code === g)) all.push({ code: g, description: g, parent: null })
  const parentOf = new Map(all.map((g) => [g.code, g]))
  return all.map((g) => ({
    ...g,
    level: g.parent ? 2 : 1,
    parent_description: g.parent ? parentOf.get(g.parent)?.description ?? g.parent : null,
    items: items.filter((i) => i.item_group === g.code).length,
    sub_groups: all.filter((x) => x.parent === g.code).length,
  }))
}
