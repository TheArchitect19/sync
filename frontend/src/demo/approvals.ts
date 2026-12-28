// Approvals (root CLAUDE.md §8 step 9). Pure: no state, no UI.
// A rule sends a document above an amount to a role; when several apply, the highest limit exceeded decides.
export interface Role { code: string; name: string; description?: string }
export interface User { code: string; name: string; email?: string; role: string }
export interface ApprovalRule { code: string; doc_type: string; min_amount: number; role: string; status: string }
export interface ApprovalRequest {
  no: string // AR-26-00001
  doc_type: string
  doc_no: string
  party_name?: string
  amount?: number
  rule: string
  role: string
  requested_on: string
  status: 'Pending' | 'Approved' | 'Rejected'
  decided_by?: string // user code
  decided_on?: string
  remark?: string
}

/** The rule a document of this type and amount needs, or undefined when none. An unknown amount takes the strictest rule. */
export function ruleFor(rules: ApprovalRule[], docType: string, amount: number | undefined) {
  const active = rules.filter((r) => r.doc_type === docType && r.status === 'Active').sort((a, b) => b.min_amount - a.min_amount)
  return amount === undefined ? active[0] : active.find((r) => amount > Number(r.min_amount))
}
