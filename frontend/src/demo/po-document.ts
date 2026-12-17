import { fmtDate, fmtMoney, fmtNum } from '@/lib/format'

// The purchase order the supplier receives. Built as a plain HTML page and printed by the browser
// ("Save as PDF"). Later the backend renders the same document as a PDF file.

type Row = Record<string, unknown>
type Supplier = { code: string; name: string; city?: string; state?: string; payment_terms?: string }

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const show = (v: unknown, f: (x: unknown) => string = String) => (v === null || v === undefined || v === '' ? '—' : esc(f(v)))

/** The document as HTML. Empty values (price, weight not given yet) show as —, never 0. */
export function purchaseOrderHtml(po: Row, lines: Row[], supplier?: Supplier) {
  const rows = lines
    .map(
      (l) => `<tr>
        <td>${l.line}</td><td><b>${esc(l.item_code)}</b><br><small>${esc(l.description)}</small></td><td>${esc(l.size)}</td>
        <td class="n">${show(l.thickness, fmtNum)}</td><td class="n">${show(l.width, fmtNum)}</td><td class="n">${show(l.length, fmtNum)}</td>
        <td class="n"><b>${fmtNum(l.count)}</b></td><td class="n">${fmtNum(l.measure)} ${esc(l.uom)}</td>
        <td class="n">${show(l.weight_kg, fmtNum)}</td><td class="n">${show(l.price, fmtMoney)}</td><td class="n">${show(l.amount, fmtMoney)}</td>
        <td>${show(l.due_date, fmtDate)}</td></tr>`,
    )
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(po.order_no)}</title><style>
    body{font:12px/1.45 Inter,system-ui,sans-serif;color:#1b2333;margin:28px}
    h1{font-size:20px;margin:0}.top{display:flex;justify-content:space-between;gap:24px;margin-bottom:18px}
    .box{border:1px solid #e3e7ee;border-radius:8px;padding:10px 12px;min-width:220px}.box small{color:#5d6779;display:block}
    table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #e3e7ee;padding:6px;text-align:left;vertical-align:top}
    th{font-size:11px;color:#5d6779;background:#f3f5f8}.n{text-align:right}small{color:#5d6779}
    .foot{display:flex;justify-content:space-between;margin-top:40px}.sign{border-top:1px solid #1b2333;padding-top:4px;width:200px;text-align:center}
    @page{size:A4 landscape;margin:12mm}
  </style></head><body>
  <div class="top">
    <div><h1>Purchase Order</h1><div><b>${esc(po.order_no)}</b> · Date ${fmtDate(po.start_date)}</div></div>
    <div class="box"><small>Supplier</small><b>${esc(supplier?.name ?? po.supplier_name)}</b><br>${esc([supplier?.city, supplier?.state].filter(Boolean).join(', '))}
      <br><small>Payment terms: ${show(supplier?.payment_terms)}</small></div>
    <div class="box"><small>Deliver by</small><b>${fmtDate(po.due_date)}</b><br><small>All sizes in mm. Cut-to-size lines: cut exactly to the size given.</small></div>
  </div>
  <table><thead><tr><th>#</th><th>Material</th><th>Size</th><th class="n">Thickness</th><th class="n">Width</th><th class="n">Length</th>
    <th class="n">Nos</th><th class="n">Total</th><th class="n">Weight (kg)</th><th class="n">Rate / std piece</th><th class="n">Amount</th><th>Needed by</th></tr></thead>
  <tbody>${rows}</tbody>
  <tfoot><tr><td colspan="10" class="n"><b>Total</b></td><td class="n"><b>${show(po.amount, fmtMoney)}</b></td><td></td></tr></tfoot></table>
  <div class="foot"><small>Planned orders ${esc(po.planned_order)}</small><div class="sign">Authorised signatory</div></div>
  </body></html>`
}

/** Opens the document in a new window and starts printing (Save as PDF). */
export function printPurchaseOrder(po: Row, lines: Row[], supplier?: Supplier) {
  const w = window.open('', '_blank')
  if (!w) throw new Error('The browser blocked the new window. Allow pop-ups for this site and try again.')
  w.document.write(purchaseOrderHtml(po, lines, supplier))
  w.document.close()
  w.focus()
  w.print()
}
