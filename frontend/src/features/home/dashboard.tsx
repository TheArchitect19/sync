import {
  CircleCheck, ClipboardCheck, Clock, Factory, FileSpreadsheet, FileText, Info, Play, ShoppingCart, Stamp, TriangleAlert, Upload, Wallet, HandCoins,
  type LucideIcon,
} from 'lucide-react'
import { homeSummary } from '@/demo/home'
import { planning, today, usePlanning } from '@/demo/planning'
import { useOpenSession } from '@/lib/workspace'
import { toast } from '@/components/ui/toast'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, DataState, PageHeader } from '@/components/ui/page'
import { AttentionLine, Kpi, KpiRow, StepStrip } from '@/components/ui/dashboard'

const ICONS: Record<string, LucideIcon> = {
  quotes: FileText, orders: ShoppingCart, late: TriangleAlert, approvals: Stamp, inspections: ClipboardCheck, production: Factory,
  receivable: HandCoins, payable: Wallet,
}
const TONE = { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad' }
const ALERT = { bad: <TriangleAlert className="size-4 text-bad" />, warn: <TriangleAlert className="size-4 text-warn" />, info: <Info className="size-4 text-info" /> }

/** Home: the whole process from RFQ to payment, the numbers that matter and what needs someone now. */
export function HomeDashboard() {
  const s = usePlanning()
  const open = useOpenSession()
  if (s.status !== 'ready') return <DataState loading={s.status !== 'error'} error={s.error} />
  const { steps, kpis, alerts } = homeSummary(s, today())

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Plant 1000 · From quotation to payment, step by step"
        actions={
          <>
            <Button onClick={() => { planning.loadSample(); toast('Sample loaded: SR130 Beam BOM and sales order for 500. Run MRP next.') }}>
              <FileSpreadsheet /> Load sample data
            </Button>
            <Button onClick={() => open('admin.data-import')}>
              <Upload /> Upload data
            </Button>
            <Button variant="primary" onClick={() => open('planning.mrp-run')}>
              <Play /> Run MRP
            </Button>
          </>
        }
      />

      <StepStrip steps={steps.map((st) => ({ ...st, onClick: () => open(st.session) }))} />

      <KpiRow>
        {kpis.map((k) => (
          <Kpi key={k.id} icon={ICONS[k.id]} label={k.label} value={k.value} tone={k.tone && TONE[k.tone]} onClick={() => open(k.session)} />
        ))}
      </KpiRow>

      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Needs your attention" />
          <ul className="m-0 list-none p-0">
            {alerts.map((a, i) => (
              <AttentionLine key={i} icon={ALERT[a.tone]} action={<Button onClick={() => open(a.session)}>View</Button>}>
                {a.text}
              </AttentionLine>
            ))}
            {!alerts.length && <AttentionLine icon={<CircleCheck className="size-4 text-ok" />}>All clear. Nothing needs attention.</AttentionLine>}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Recent activity" />
          <ul className="m-0 list-none p-0">
            {s.log.slice(0, 8).map((l, i) => (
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
