import { describe, expect, it } from 'vitest'
import { groupRows } from './item-groups'

describe('item groups', () => {
  it('two levels with item and sub-group counts; groups used on items are added', () => {
    const rows = groupRows([{ item_group: 'PLATE' }, { item_group: 'PLATE' }, { item_group: 'FASTENER' }, { item_group: null }])
    expect(rows.find((g) => g.code === 'RM')).toMatchObject({ level: 1, sub_groups: 2, items: 0, parent_description: null })
    expect(rows.find((g) => g.code === 'PLATE')).toMatchObject({ level: 2, parent: 'RM', items: 2 })
    expect(rows.find((g) => g.code === 'FASTENER')).toMatchObject({ level: 1, items: 1, description: 'FASTENER' })
  })
})
