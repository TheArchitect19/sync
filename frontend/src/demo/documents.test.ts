import { describe, expect, it } from 'vitest'
import { act, allowed, currentChanges, withChanges } from './documents'

describe('document actions', () => {
  const rows = [{ no: 'PR-1', status: 'Draft' }, { no: 'PR-2', status: 'Approved' }]

  it('allows an action only from its start status', () => {
    expect(allowed('v_purchase_requisitions', rows[0], 'approve')).toBe(true)
    expect(allowed('v_purchase_requisitions', rows[1], 'approve')).toBe(false)
    expect(allowed('v_purchase_requisitions', rows[0], 'unknown')).toBe(false)
    expect(allowed('items', rows[0], 'approve')).toBe(false)
  })

  it('changes the status of that record only, and refuses a wrong step', () => {
    expect(act('v_purchase_requisitions', rows[0], 'approve')).toBe('Approved')
    expect(withChanges(currentChanges(), 'v_purchase_requisitions', rows)).toEqual([{ no: 'PR-1', status: 'Approved' }, { no: 'PR-2', status: 'Approved' }])
    expect(withChanges(currentChanges(), 'v_shipments', [{ no: 'PR-1', status: 'Planned' }])).toEqual([{ no: 'PR-1', status: 'Planned' }])
    expect(() => act('v_purchase_requisitions', rows[1], 'approve')).toThrow()
  })
})
