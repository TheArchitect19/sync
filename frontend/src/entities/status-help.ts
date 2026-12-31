// "Why this status?" in the list side panel: what a status means and what moves it on.
// Text only (config). A source can say it differently from the general meaning.

const GENERAL: Record<string, string> = {
  Draft: 'Being prepared. Nothing has been sent or posted yet.',
  Sent: 'Sent to the customer and waiting for their answer.',
  Confirmed: 'Confirmed by the customer. MRP plans it as demand until it is invoiced and shipped.',
  Planned: 'An MRP suggestion, not a real order yet. Release it in Planned Orders.',
  Released: 'Released: the work or the delivery can start.',
  'Awaiting approval': 'Above an approval limit. An approver has to approve it in Approval Requests before it can go on.',
  Open: 'Started but not finished yet.',
  Pending: 'Waiting for a decision.',
  Approved: 'Approved, so it can go on.',
  Rejected: 'Rejected. It does not go on.',
  Received: 'The goods have arrived and were booked into stock.',
  'In inspection': 'The goods are waiting for incoming inspection and cannot be used until they are accepted.',
  Accepted: 'Inspected and accepted. The material is available.',
  'Partly accepted': 'Some pieces passed inspection and some were rejected; the rejected pieces go back to the supplier.',
  Available: 'Usable stock.',
  Completed: 'Finished. Its material was issued and what it made is in stock.',
  Shipped: 'Invoiced and shipped. It is no longer demand.',
  'Ready to ship': 'Every order made for it is complete. Invoice and ship it from the sales order.',
  Blocked: 'The supplier invoice does not match the purchase order price or the pieces accepted at the goods receipt. Check the difference, then Release for payment.',
  'Part paid': 'Part of the amount is settled; the rest is still open.',
  Paid: 'Settled in full.',
  Posted: 'Posted. The journal entries follow from it.',
  Closed: 'Closed. Nothing more happens to it.',
  Done: 'Done.',
  Lost: 'The customer did not order.',
  Active: 'In use.',
  Inactive: 'Not in use any more.',
  Balanced: 'Debits and credits agree.',
}

const BY_SOURCE: Record<string, Record<string, string>> = {
  sales_invoices: { Open: 'Not paid yet. Record the receipt when the customer pays.' },
  purchase_invoices: { Open: 'Not paid yet. Pay it from here when it is due.' },
  purchase_orders: { Released: 'Sent to the supplier. Receive it (GRN) when the goods arrive.' },
  production_orders: { Released: 'Released to the shop floor. Transfer its material, then Complete it.' },
  purchase_returns: { Open: 'Ready to go back to the supplier. Send it back to take it out of stock.' },
  inspections: { Pending: 'Waiting for the inspection result. Record how many pieces are accepted.' },
  approval_requests: { Pending: 'Waiting for the approver. Approve releases the document; Reject sends it back.' },
}

export const statusHelp = (source: string, status: string) => BY_SOURCE[source]?.[status] ?? GENERAL[status]
