import { describe, expect, it } from 'vitest'
import { act, allowed, currentChanges, withChanges } from './documents'

describe('document actions', () => {
  const rows = [{ no: 'QT-1', status: 'Draft' }, { no: 'QT-2', status: 'Sent' }]

  it('allows an action only from its start status', () => {
    expect(allowed('v_quotations', rows[0], 'send')).toBe(true)
    expect(allowed('v_quotations', rows[0], 'accept')).toBe(false)
    expect(allowed('v_quotations', rows[0], 'unknown')).toBe(false)
    expect(allowed('items', rows[0], 'send')).toBe(false)
  })

  it('changes the status of that record only, and refuses a wrong step', () => {
    expect(act('v_quotations', rows[0], 'send')).toBe('Sent')
    expect(withChanges(currentChanges(), 'v_quotations', rows)).toEqual([{ no: 'QT-1', status: 'Sent' }, { no: 'QT-2', status: 'Sent' }])
    expect(withChanges(currentChanges(), 'v_sales_orders', [{ no: 'QT-1', status: 'Confirmed' }])).toEqual([{ no: 'QT-1', status: 'Confirmed' }])
    expect(() => act('v_quotations', rows[1], 'send')).toThrow()
  })
})
