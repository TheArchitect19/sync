// Home dashboard numbers (root CLAUDE.md §8 step 10): the RFQ → invoice process strip, KPI tiles and what needs
// attention, from the same rows the list sessions show. The page only draws them.
import { fmtDate, fmtMoney, fmtNum } from '@/lib/format'
import { planningRows, type planningState } from './planning'

type Row = Record<string, unknown>
export interface HomeStep { title: string; meta: string; done: boolean; session: string }
export interface HomeKpi { id: string; label: string; value: string; session: string; tone?: 'ok' | 'warn' | 'bad' }
export interface HomeAlert { text: string; session: string; tone: 'bad' | 'warn' | 'info' }

const OPEN = ['Open', 'Part paid']
const sumOf = (rs: Row[], k: string) => rs.reduce((n, r) => n + (Number(r[k]) || 0), 0)
const plural = (n: number, word: string) => `${fmtNum(n)} ${word}${n === 1 ? '' : 's'}`
/** A KPI tile; its colour shows only when there is something to see. */
const kpi = (id: string, label: string, n: number, session: string, tone?: HomeKpi['tone'], money = false): HomeKpi =>
  ({ id, label, value: money ? fmtMoney(n) : fmtNum(n), session, tone: n ? tone : undefined })

export function homeSummary(s: ReturnType<typeof planningState>, asOf: string) {
  const rows = (src: string) => planningRows(s, src) ?? []
  const of = (rs: Row[], ...statuses: string[]) => rs.filter((r) => statuses.includes(String(r.status)))
  const [quotes, sos, pos, mos, sis, pis, ars, ins, demand] =
    ['v_quotations', 'v_sales_orders', 'purchase_orders', 'production_orders', 'sales_invoices', 'purchase_invoices', 'approval_requests', 'inspections', 'v_demand'].map(rows)
  const planned = s.orders.filter((o) => o.status === 'Planned')
  const late = planned.filter((o) => o.exception)
  const ran = s.runs.length > 0 && !s.stale
  const receivable = sumOf(of(sis, ...OPEN), 'outstanding')
  const payable = sumOf(of(pis, ...OPEN, 'Blocked'), 'outstanding')
  const ready = of(demand, 'Ready to ship')
  const shipped = of(sos, 'Shipped', 'Closed').length

  const steps: HomeStep[] = [
    { title: 'Quotation', meta: `${plural(quotes.length, 'quotation')} · ${of(quotes, 'Draft', 'Sent').length} open`, done: of(quotes, 'Accepted').length > 0, session: 'sales.quotations' },
    { title: 'Sales order', meta: `${of(sos, 'Confirmed').length} open · ${shipped} shipped`, done: sos.length > 0, session: 'sales.sales-orders' },
    { title: 'Run MRP', meta: !s.runs.length ? 'Not run yet' : s.stale ? `Out of date: ${s.stale}` : `Last run ${s.runs[0].at.slice(11)}`, done: ran, session: 'planning.mrp-run' },
    { title: 'Release', meta: s.orders.length ? `${plural(planned.length, 'planned order')} to release` : 'Waiting for MRP', done: ran && planned.length === 0, session: 'planning.planned-orders' },
    {
      title: 'Buy & receive', meta: `${of(pos, 'Awaiting approval').length} awaiting approval · ${of(pos, 'Released').length} to receive · ${of(ins, 'Pending').length} to inspect`,
      done: pos.length > 0 && !of(pos, 'Awaiting approval', 'Released').length && !of(ins, 'Pending').length, session: 'proc.purchase-orders',
    },
    { title: 'Make', meta: `${plural(of(mos, 'Released').length, 'open cutting / assembly order')}`, done: mos.length > 0 && !of(mos, 'Released').length, session: 'mfg.production-orders' },
    { title: 'Invoice & ship', meta: `${ready.length} ready · ${shipped} shipped`, done: sis.length > 0 && !of(sos, 'Confirmed').length, session: 'inv.sales-invoices' },
    { title: 'Paid', meta: receivable ? `${fmtMoney(receivable)} to collect` : plural(sis.length, 'invoice'), done: sis.length > 0 && !receivable, session: 'fin.customer-ledger' },
  ]

  const kpis: HomeKpi[] = [
    kpi('quotes', 'Quotations awaiting answer', of(quotes, 'Sent').length, 'sales.quotations'),
    kpi('orders', 'Open sales orders', of(sos, 'Confirmed').length, 'sales.sales-orders', 'ok'),
    kpi('late', 'Late starts', late.length, 'planning.planned-orders', 'bad'),
    kpi('approvals', 'Approvals pending', of(ars, 'Pending').length, 'admin.approval-requests', 'warn'),
    kpi('inspections', 'Inspections pending', of(ins, 'Pending').length, 'wh.inspections', 'warn'),
    kpi('production', 'Open production orders', of(mos, 'Released').length, 'mfg.production-orders'),
    kpi('receivable', 'To collect from customers', receivable, 'fin.customer-ledger', undefined, true),
    kpi('payable', 'To pay suppliers', payable, 'fin.supplier-ledger', undefined, true),
  ]

  const alerts: HomeAlert[] = [
    ...(s.stale ? [{ text: `MRP results are out of date: ${s.stale}. Re-run MRP.`, session: 'planning.mrp-run', tone: 'bad' as const }] : []),
    ...late.map((o) => ({ text: `${o.item_code} ${o.description}: should have started on ${fmtDate(o.start_date)}`, session: 'planning.planned-orders', tone: 'bad' as const })),
    ...of(pis, 'Blocked').map((r) => ({ text: `${r.no} from ${r.party_name} is blocked: ${r.match}`, session: 'inv.purchase-invoices', tone: 'bad' as const })),
    ...of(sis, ...OPEN).filter((r) => String(r.due_date) < asOf).map((r) => ({
      text: `${r.no} ${r.party_name}: ${fmtMoney(r.outstanding)} overdue since ${fmtDate(r.due_date)}`, session: 'fin.customer-ledger', tone: 'bad' as const,
    })),
    ...of(ars, 'Pending').map((r) => ({ text: `${r.doc_no} to ${r.party_name} (${fmtMoney(r.amount)}) waits for the ${r.role_name}`, session: 'admin.approval-requests', tone: 'warn' as const })),
    ...of(ins, 'Pending').map((r) => ({ text: `${r.no}: ${r.pieces} pieces of ${r.item_code} from ${r.supplier_name} wait for inspection`, session: 'wh.inspections', tone: 'warn' as const })),
    ...ready.map((r) => ({ text: `${r.sales_order_no} ${r.customer_name}: ${r.item_code} × ${fmtNum(r.qty)} is made. Invoice and ship it.`, session: 'sales.sales-orders', tone: 'info' as const })),
    ...(!s.runs.length && s.demand.length ? [{ text: 'Sales orders are open. Run MRP to see what to make and buy.', session: 'planning.mrp-run', tone: 'info' as const }] : []),
  ]
  return { steps, kpis, alerts }
}
