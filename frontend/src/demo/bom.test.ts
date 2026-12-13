import { describe, expect, it } from 'vitest'
import { explodeBom, topLevelParents } from './bom'

// Demo BOM from root CLAUDE.md §7
const line = (parent_code: string, component_code: string, qty_per: number) => ({ parent_code, component_code, qty_per })
const BOM = [
  line('FG-1001', 'SA-200', 1), line('FG-1001', 'RM-301', 1), line('FG-1001', 'RM-302', 2), line('FG-1001', 'RM-303', 8), line('FG-1001', 'RM-304', 1),
  line('SA-200', 'RM-401', 1), line('SA-200', 'RM-402', 1), line('SA-200', 'RM-403', 1),
  line('FG-1002', 'SA-200', 1), line('FG-1002', 'RM-301', 1), line('FG-1002', 'RM-302', 1), line('FG-1002', 'RM-303', 6),
]

describe('BOM tree', () => {
  it('finds the finished goods', () => {
    expect(topLevelParents(BOM)).toEqual(['FG-1001', 'FG-1002'])
  })

  it('explodes depth first with levels and quantity per finished good', () => {
    const rows = explodeBom(BOM, 'FG-1001')
    expect(rows.map((r) => `${r.level} ${r.component_code} ${r.total}`)).toEqual([
      '1 SA-200 1', '2 RM-401 1', '2 RM-402 1', '2 RM-403 1', '1 RM-301 1', '1 RM-302 2', '1 RM-303 8', '1 RM-304 1',
    ])
  })

  it('multiplies quantities down the levels and stops at a cycle', () => {
    const rows = explodeBom([line('A', 'B', 2), line('B', 'C', 3), line('C', 'A', 1)], 'A')
    expect(rows.map((r) => `${r.component_code} ${r.total}`)).toEqual(['B 2', 'C 6', 'A 6'])
  })
})
