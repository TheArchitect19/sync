import { CircleCheck, Clock, Factory, FileSpreadsheet, Info, Play, ShoppingCart, TriangleAlert, Upload } from 'lucide-react'
import { planning, usePlanning } from '@/demo/planning'
import { toast } from '@/components/ui/toast'
import { fmtDate } from '@/lib/format'
import { useOpenSession } from '@/lib/workspace'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, DataState, PageHeader } from '@/components/ui/page'
import { AttentionLine, Kpi, KpiRow, StepStrip, type Step } from '@/components/ui/dashboard'

/** Planning Cockpit: the 5-step workflow, KPIs, what needs attention, recent activity. */
export function Cockpit() {
  const s = usePlanning()
  const open = useOpenSession()
  const planned = s.orders.filter((o) => o.status === 'Planned')
  const released = s.orders.filter((o) => o.status !== 'Planned')
  const exceptions = planned.filter((o) => o.exception)
  const ran = s.runs.length > 0 && !s.stale
  const components = new Set(s.bom.map((b) => b.component_code))
  const finishedGoods = new Set(s.bom.map((b) => b.parent_code).filter((p) => !components.has(p)))

  const steps: Step[] = [
    { title: 'Bill of Materials', meta: `${finishedGoods.size} finished goods · ${s.bom.length} lines`, done: s.bom.length > 0, onClick: () => open('mfg.bills-of-material') },
    { title: 'Inventory', meta: `${s.stock.length} stock lines`, done: true, onClick: () => open('wh.stock-on-hand') },
    { title: 'Demand', meta: `${s.demand.length} demand lines`, done: s.demand.length > 0, onClick: () => open('planning.customer-demand') },
    { title: 'Run MRP', meta: !s.runs.length ? 'Not run yet' : s.stale ? 'Inputs changed, re-run' : `Last run ${s.runs[0].at.slice(11)}`, done: ran, onClick: () => open('planning.mrp-run') },
    { title: 'Release orders', meta: s.orders.length ? `${released.length} of ${s.orders.length} released` : 'Waiting for MRP', done: ran && planned.length === 0, onClick: () => open('planning.planned-orders') },
  ]

  if (s.status !== 'ready') return <DataState loading={s.status !== 'error'} error={s.error} />

  return (
    <>
      <PageHeader
        title="Planning Cockpit"
        subtitle="Plant 1000 · Your planning workflow, step by step"
        actions={
          <>
            <Button onClick={() => { planning.loadSample(); toast('Sample loaded: SR130 Beam BOM and demand DEM-001 × 500. Run MRP next.') }}>
              <FileSpreadsheet /> Load sample data
            </Button>
            <Button onClick={() => open('tools.data-import')}>
              <Upload /> Upload data
            </Button>
            <Button variant="primary" onClick={() => open('planning.mrp-run')}>
              <Play /> Run MRP
            </Button>
          </>
        }
      />

      <StepStrip steps={steps} />

      <KpiRow>
        <Kpi icon={Factory} label="Planned production" value={planned.filter((o) => o.kind === 'Production').length} onClick={() => open('planning.planned-orders')} />
        <Kpi icon={ShoppingCart} label="Planned purchase" value={planned.filter((o) => o.kind === 'Purchase').length} onClick={() => open('planning.planned-orders')} />
        <Kpi icon={TriangleAlert} label="Exceptions" value={exceptions.length} tone="text-bad" onClick={() => open('planning.planned-orders')} />
        <Kpi icon={CircleCheck} label="Released orders" value={released.length} tone="text-ok" onClick={() => open('mfg.production-orders')} />
      </KpiRow>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Needs your attention" />
          <ul className="m-0 list-none p-0">
            {s.stale && (
              <AttentionLine icon={<TriangleAlert className="size-4 text-bad" />} action={<Button onClick={() => open('planning.mrp-run')}>Re-run</Button>}>
                MRP results are out of date: {s.stale}
              </AttentionLine>
            )}
            {exceptions.map((o) => (
              <AttentionLine key={o.id} icon={<TriangleAlert className="size-4 text-bad" />} action={<Button onClick={() => open('planning.planned-orders')}>View</Button>}>
                <b>{o.item_code}</b> {o.description}: order should have been placed on {fmtDate(o.start_date)}
              </AttentionLine>
            ))}
            {!s.runs.length && (
              <AttentionLine icon={<Info className="size-4 text-faint" />} action={<Button variant="primary" onClick={() => open('planning.mrp-run')}>Run MRP</Button>}>
                Inputs are loaded. Run MRP to see what to make and buy.
              </AttentionLine>
            )}
            {s.runs.length > 0 && !s.stale && exceptions.length === 0 && (
              <AttentionLine icon={<CircleCheck className="size-4 text-ok" />}>All clear. Nothing needs attention.</AttentionLine>
            )}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Recent activity" />
          <ul className="m-0 list-none p-0">
            {s.log.slice(0, 6).map((l, i) => (
              <AttentionLine key={i} icon={<Clock className="size-4 text-faint" />} action={<small className="text-faint">{l.at}</small>}>
                {l.text}
              </AttentionLine>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
