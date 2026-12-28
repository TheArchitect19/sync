import { CircleCheck, TriangleAlert } from 'lucide-react'
import { DASHBOARDS, type Count } from '@/dashboards'
import { useApiAll } from '@/lib/api'
import { useOpenSession } from '@/lib/workspace'
import type { SessionDef } from '@/modules/define'
import { Button } from '@/components/ui/button'
import { AttentionLine, Kpi, KpiRow, StepStrip } from '@/components/ui/dashboard'
import { Card, CardHeader, DataState, PageHeader } from '@/components/ui/page'

const TONE: Record<string, string> = { ok: 'text-ok', bad: 'text-bad' }

/** Generic module dashboard: everything comes from src/dashboards. */
export function DashboardSession({ session }: { session: SessionDef }) {
  const def = DASHBOARDS[session.id]
  const counts: Count[] = [...(def.steps ?? []), ...def.kpis, ...(def.attention ? [def.attention] : [])]
  const { data, error, loading } = useApiAll([...new Set(counts.map((c) => c.source))])
  const open = useOpenSession()

  const header = (
    <PageHeader
      title={session.title}
      subtitle={def.subtitle}
      actions={def.primary && <Button variant="primary" onClick={() => open(def.primary!.session)}>{def.primary.label}</Button>}
    />
  )
  if (!data) return <>{header}<DataState loading={loading} error={error} /></>

  const rows = (c: Count) => (c.where ? data[c.source].filter(c.where) : data[c.source])
  const attention = def.attention ? rows(def.attention) : []

  return (
    <>
      {header}
      {def.steps && (
        <StepStrip
          steps={def.steps.map((s) => {
            const n = rows(s).length
            return { title: s.title, meta: s.meta(n), done: n > 0, onClick: () => open(s.session) }
          })}
        />
      )}
      <KpiRow>
        {def.kpis.map((k) => (
          <Kpi key={k.label} icon={k.icon} label={k.label} value={rows(k).length} tone={rows(k).length ? TONE[k.tone ?? ''] : undefined} onClick={() => open(k.session)} />
        ))}
      </KpiRow>
      {def.attention && (
        <Card>
          <CardHeader title="Needs your attention" />
          <ul className="m-0 list-none p-0">
            {attention.map((r, i) => (
              <AttentionLine key={i} icon={<TriangleAlert className="size-4 text-bad" />} action={<Button onClick={() => open(def.attention!.session)}>View</Button>}>
                {def.attention!.text(r)}
              </AttentionLine>
            ))}
            {attention.length === 0 && <AttentionLine icon={<CircleCheck className="size-4 text-ok" />}>All clear. {def.attention.empty}</AttentionLine>}
          </ul>
        </Card>
      )}
    </>
  )
}
