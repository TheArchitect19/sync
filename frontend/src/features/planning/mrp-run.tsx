import { useState } from 'react'
import { ArrowRight, Check, Play } from 'lucide-react'
import { planning, today, usePlanning } from '@/demo/planning'
import { fmtDate } from '@/lib/format'
import { useOpenSession } from '@/lib/workspace'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, DataState, PageHeader } from '@/components/ui/page'
import { toast } from '@/components/ui/toast'
import { cn } from '@/lib/cn'
import { StaleBanner } from '@/components/ui/stale-banner'

const PHASES = ['Reading demand', 'Exploding bills of material', 'Netting against inventory', 'Offsetting lead times', 'Creating planned orders']
const STEP_MS = 400

const field = 'grid gap-1 text-xs font-medium text-muted'
const input = 'h-8 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink'

/** MRP Run: parameters, Execute, animated phases, result summary and run history. */
export function MrpRun() {
  const s = usePlanning()
  const open = useOpenSession()
  const [phase, setPhase] = useState<number | null>(null) // running phase, null when idle
  const last = s.runs[0]

  const execute = () => {
    const step = (i: number) => {
      if (i < PHASES.length) {
        setPhase(i)
        setTimeout(() => step(i + 1), STEP_MS)
        return
      }
      const run = planning.runMrp()
      setPhase(null)
      toast(`MRP complete: ${run.production + run.purchase} planned orders, ${run.exceptions} exception(s)`)
    }
    step(0)
  }

  if (s.status !== 'ready') return <DataState loading={s.status !== 'error'} error={s.error} />
  const stateOf = (i: number) => (phase === null ? (last ? 'done' : 'todo') : i < phase ? 'done' : i === phase ? 'run' : 'todo')

  return (
    <>
      <PageHeader title="MRP Run" subtitle="Calculate what to produce and what to buy, and when." />
      <StaleBanner why={s.stale} onRun={execute} />

      <Card className="mb-4">
        <CardHeader title="Run parameters" />
        <div className="grid gap-3 p-4 md:grid-cols-3">
          <label className={field}>Plan<select className={input}><option>MAIN · Main plan</option></select></label>
          <label className={field}>Plant<select className={input}><option>1000 · Main Plant</option></select></label>
          <label className={field}>Planning date<input className={input} value={fmtDate(today())} readOnly /></label>
          <label className={field}>Horizon<select className={input}><option>90 days</option><option>180 days</option></select></label>
          <label className={field}>Lot sizing<select className={input}><option>Exactly what is needed: plates by sheet layout (no gap), tubes by nesting</option></select></label>
          <label className={field}>Demand source<select className={input}><option>All open sales orders</option></select></label>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line2 px-4 py-3">
          <Button variant="primary" className="h-10 px-5 text-sm" onClick={execute} disabled={phase !== null}>
            <Play /> {phase !== null ? 'Running…' : last ? 'Re-run MRP' : 'Execute MRP'}
          </Button>
          <span className="text-xs text-faint">
            Uses {s.demand.length} open sales order lines, {s.bom.length} BOM lines and {s.stock.length} stock lines. Released orders count as supply. Standard sizes come from the BOM.
          </span>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={phase !== null ? 'Running…' : last ? `Result of ${last.id}` : 'Steps'}>
            {last && phase === null && <span className="text-xs text-faint">{last.at}</span>}
          </CardHeader>
          <div className="py-1.5">
            {PHASES.map((p, i) => {
              const st = stateOf(i)
              return (
                <div key={p} className={cn('flex items-center gap-2.5 px-4 py-1.5', st === 'todo' && 'text-faint')}>
                  <span
                    className={cn(
                      'grid size-5 place-items-center rounded-full border-2',
                      st === 'done' && 'border-ok bg-ok text-white',
                      st === 'run' && 'animate-spin border-accent border-t-transparent',
                      st === 'todo' && 'border-line',
                    )}
                  >
                    {st === 'done' && <Check className="size-3" />}
                  </span>
                  {p}
                </div>
              )
            })}
          </div>
          {last && phase === null && (
            <div className="flex flex-wrap items-center gap-6 border-t border-line2 px-4 py-3">
              <Stat label="Production" value={last.production} />
              <Stat label="Purchase" value={last.purchase} />
              <Stat label="Exceptions" value={last.exceptions} bad />
              <Button variant="primary" className="ml-auto" onClick={() => open('planning.planned-orders')}>
                Review planned orders <ArrowRight />
              </Button>
            </div>
          )}
        </Card>
        <Card>
          <CardHeader title="Run history" />
          <ul className="m-0 list-none p-0">
            {s.runs.map((r) => (
              <li key={r.id} className="flex items-center gap-2.5 border-b border-line2 px-4 py-2 last:border-0">
                <b>{r.id}</b>
                <span className="flex-1 text-muted">
                  {r.production} production, {r.purchase} purchase, {r.exceptions} exception(s)
                </span>
                <small className="text-faint">{r.at}</small>
              </li>
            ))}
            {s.runs.length === 0 && <li className="px-4 py-3 text-faint">No runs yet.</li>}
          </ul>
        </Card>
      </div>
    </>
  )
}

function Stat({ label, value, bad }: { label: string; value: number; bad?: boolean }) {
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <b className={cn('text-2xl font-semibold', bad && value > 0 && 'text-bad')}>{value}</b>
    </div>
  )
}
