import { describe, expect, it } from 'vitest'
import { ruleFor, type ApprovalRule } from './approvals'

const rules: ApprovalRule[] = [
  { code: 'AP-01', doc_type: 'Purchase order', min_amount: 500000, role: 'PURCHASE', status: 'Active' },
  { code: 'AP-02', doc_type: 'Purchase order', min_amount: 2500000, role: 'DIRECTOR', status: 'Active' },
  { code: 'AP-03', doc_type: 'Purchase order', min_amount: 100, role: 'OLD', status: 'Inactive' },
]

describe('approval rules', () => {
  it('the highest limit exceeded decides; at or below the lowest, none', () => {
    expect(ruleFor(rules, 'Purchase order', 996500)?.role).toBe('PURCHASE') // SR130 plates PO
    expect(ruleFor(rules, 'Purchase order', 3945800)?.role).toBe('DIRECTOR') // SR130 tube PO
    expect(ruleFor(rules, 'Purchase order', 500000)).toBeUndefined()
    expect(ruleFor(rules, 'Sales order', 9e9)).toBeUndefined()
  })

  it('an unknown amount takes the strictest rule', () => {
    expect(ruleFor(rules, 'Purchase order', undefined)?.code).toBe('AP-02')
  })
})
