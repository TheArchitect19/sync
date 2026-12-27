import { CircleCheck, Factory, FileText, Layers, ShoppingCart, TriangleAlert, Truck, Users, type LucideIcon } from 'lucide-react'
import { fmtDate } from '@/lib/format'

// Module dashboards drawn by DashboardSession (root CLAUDE.md §3.6): process strip, KPI tiles,
// "Needs your attention". Each count is the rows of a source (table/view, see src/entities) that match `where`.
type Row = Record<string, unknown>

export interface Count {
  source: string
  where?: (row: Row) => boolean
}

export interface DashboardDef {
  subtitle: string
  primary?: { label: string; session: string }
  steps?: (Count & { title: string; session: string; meta: (count: number) => string })[] // done when count > 0
  kpis: (Count & { label: string; icon: LucideIcon; session: string; tone?: 'ok' | 'bad' })[]
  attention?: Count & { text: (row: Row) => string; session: string; empty: string }
}

const planned = (kind: string, extra: (r: Row) => boolean = () => true) => (r: Row) => r.kind === kind && r.status === 'Planned' && extra(r)
const late = (r: Row) => !!r.exception
const lateText = (r: Row) => `${r.item_code} ${r.description}: should have started on ${fmtDate(r.start_date)}`

export const DASHBOARDS: Record<string, DashboardDef> = {
  'mfg.production-dashboard': {
    subtitle: 'From product structure to released production orders.',
    primary: { label: 'Review planned orders', session: 'planning.planned-orders' },
    steps: [
      { title: 'Bills of Material', source: 'v_bom_lines', session: 'master.bills-of-material', meta: (n) => `${n} BOM lines` },
      { title: 'Sales orders', source: 'v_demand', session: 'sales.sales-orders', meta: (n) => `${n} open order lines` },
      { title: 'Planned production', source: 'planned_orders', where: (r) => r.kind === 'Production', session: 'planning.mrp-run', meta: (n) => (n ? `${n} from the last MRP run` : 'Run MRP first') },
      { title: 'Released to production', source: 'production_orders', session: 'mfg.production-orders', meta: (n) => `${n} production orders` },
    ],
    kpis: [
      { label: 'Planned production', icon: Factory, source: 'planned_orders', where: planned('Production'), session: 'planning.planned-orders' },
      { label: 'Late starts', icon: TriangleAlert, tone: 'bad', source: 'planned_orders', where: planned('Production', late), session: 'planning.planned-orders' },
      { label: 'Production orders', icon: CircleCheck, tone: 'ok', source: 'production_orders', session: 'mfg.production-orders' },
      { label: 'BOM lines', icon: Layers, source: 'v_bom_lines', session: 'master.bills-of-material' },
    ],
    attention: { source: 'planned_orders', where: planned('Production', late), text: lateText, session: 'planning.planned-orders', empty: 'No planned production order starts in the past.' },
  },
  'proc.procurement-dashboard': {
    subtitle: 'What to buy, what is late and what has been ordered.',
    primary: { label: 'Review planned orders', session: 'planning.planned-orders' },
    steps: [
      { title: 'Suppliers', source: 'suppliers', session: 'proc.suppliers', meta: (n) => `${n} suppliers` },
      { title: 'Planned purchases', source: 'planned_orders', where: (r) => r.kind === 'Purchase', session: 'planning.mrp-run', meta: (n) => (n ? `${n} from the last MRP run` : 'Run MRP first') },
      { title: 'Purchase orders', source: 'purchase_orders', session: 'proc.purchase-orders', meta: (n) => `${n} purchase orders` },
    ],
    kpis: [
      { label: 'Planned purchases', icon: ShoppingCart, source: 'planned_orders', where: planned('Purchase'), session: 'planning.planned-orders' },
      { label: 'Late orders', icon: TriangleAlert, tone: 'bad', source: 'planned_orders', where: planned('Purchase', late), session: 'planning.planned-orders' },
      { label: 'Open purchase orders', icon: CircleCheck, tone: 'ok', source: 'purchase_orders', where: (r) => r.status === 'Open' || r.status === 'Released', session: 'proc.purchase-orders' },
      { label: 'Suppliers', icon: Users, source: 'suppliers', session: 'proc.suppliers' },
    ],
    attention: { source: 'planned_orders', where: planned('Purchase', late), text: lateText, session: 'planning.planned-orders', empty: 'No planned purchase should already have been ordered.' },
  },
  'sales.sales-dashboard': {
    subtitle: 'From quotation to shipped order.',
    primary: { label: 'Open sales orders', session: 'sales.sales-orders' },
    steps: [
      { title: 'Quotations', source: 'v_quotations', session: 'sales.quotations', meta: (n) => `${n} quotations` },
      { title: 'Sales orders', source: 'v_sales_orders', session: 'sales.sales-orders', meta: (n) => `${n} sales orders` },
      { title: 'Demand for planning', source: 'v_demand', session: 'sales.sales-orders', meta: (n) => `${n} open order lines` },
      { title: 'Shipped', source: 'v_shipments', where: (r) => r.status === 'Shipped', session: 'wh.shipments', meta: (n) => `${n} shipments sent` },
    ],
    kpis: [
      { label: 'Quotations awaiting answer', icon: FileText, source: 'v_quotations', where: (r) => r.status === 'Sent', session: 'sales.quotations' },
      { label: 'Open sales orders', icon: ShoppingCart, tone: 'ok', source: 'v_sales_orders', where: (r) => r.status === 'Confirmed', session: 'sales.sales-orders' },
      { label: 'Shipments to send', icon: Truck, source: 'v_shipments', where: (r) => r.status === 'Planned' || r.status === 'Picked', session: 'wh.shipments' },
      { label: 'Customers', icon: Users, source: 'customers', session: 'sales.customers' },
    ],
    attention: {
      source: 'v_quotations',
      where: (r) => r.status === 'Sent',
      text: (r) => `${r.no} ${r.customer_name}: waiting for the customer's answer, valid until ${fmtDate(r.valid_until)}`,
      session: 'sales.quotations',
      empty: 'No quotation is waiting for a customer answer.',
    },
  },
}
