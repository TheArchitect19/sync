import { useState, type ReactNode } from 'react'
import { FileQuestion } from 'lucide-react'
import { ENTITIES, type EntityDef, type FieldDef, type LinesDef } from '@/entities'
import { useApi } from '@/lib/api'
import { isHiddenEntity, listSessionOf } from '@/lib/registry'
import { useOpenSession } from '@/lib/workspace'
import { cn } from '@/lib/cn'
import type { SessionDef } from '@/modules/define'
import { Cell, DataGrid } from '@/components/ui/data-grid'
import { Menu } from '@/components/ui/menu'
import { DataState, Empty, PageHeader } from '@/components/ui/page'
import { StatusTag } from '@/components/ui/tag'
import { RecordActions } from './record-actions'

type Row = Record<string, unknown>

/** One record in its own tab: key fields, then a tab per sub-grid (entity `lines`). All from config. */
export function DetailSession({ session, record }: { session: SessionDef; record: string }) {
  const entity = ENTITIES[session.entity!]
  const { data, error, loading } = useApi<Row>(entity.source, entity.key)
  const [tab, setTab] = useState(-1) // -1 = General
  const open = useOpenSession()

  if (error || (loading && !data)) return <DataState loading={loading} error={error} />
  const row = data?.find((r) => String(r[entity.key]) === record)
  if (!row)
    return (
      <Empty icon={FileQuestion} title={`${entity.title} ${record} was not found`}>
        <p className="m-0">It may have been replaced by a new upload or MRP run. Open {session.title} to pick another one.</p>
      </Empty>
    )

  const status = entity.fields.find((f) => f.type === 'status' && f.key === 'status')
  const lines = (entity.lines ?? []).filter((l) => !isHiddenEntity(l.entity))
  const related = [...new Set(lines.map((l) => listSessionOf(l.entity)).filter((s) => s !== undefined))]

  return (
    <>
      <PageHeader
        title={`${entity.title} ${record}`}
        subtitle={entity.label ? String(row[entity.label] ?? '') : undefined}
        actions={
          <>
            {status && row.status ? <span className="self-center"><StatusTag value={String(row.status)} /></span> : null}
            <RecordActions entity={entity} row={row} />
            <Menu label="Related" items={related.map((s) => ({ label: s.title, hint: `filtered on ${record}`, onSelect: () => open(s.id, { q: record }) }))} />
          </>
        }
      />
      <div className="flex gap-0.5 border-b border-line">
        <TabButton on={tab === -1} onClick={() => setTab(-1)}>General</TabButton>
        {lines.map((l, i) => (
          <TabButton key={l.title} on={tab === i} onClick={() => setTab(i)}>
            {l.title} <LineCount line={l} record={record} />
          </TabButton>
        ))}
      </div>
      <div className="mt-3">{tab === -1 ? <General entity={entity} row={row} /> : <Lines line={lines[tab]} record={record} />}</div>
    </>
  )
}

function TabButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2', on ? 'border-accent font-semibold text-ink' : 'border-transparent text-muted hover:text-ink')}
    >
      {children}
    </button>
  )
}

function General({ entity, row }: { entity: EntityDef; row: Row }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-6 gap-y-3 rounded-xl border border-line px-4 py-3.5">
      {entity.fields.map((f) => (
        <div key={f.key}>
          <div className="text-xs text-faint">{f.label}</div>
          <div className="mt-0.5 font-medium">
            <FieldValue field={f} row={row} />
          </div>
        </div>
      ))}
    </div>
  )
}

function FieldValue({ field, row }: { field: FieldDef; row: Row }) {
  const v = row[field.key]
  if (v === undefined || v === null || v === '') return <span className="text-faint">—</span>
  return <Cell field={field} row={row} />
}

function useLineRows(line: LinesDef, record: string) {
  const child = ENTITIES[line.entity]
  const { data, error, loading } = useApi<Row>(child.source, child.key)
  return { child, error, loading, rows: data?.filter((r) => String(r[line.field]) === record) }
}

function LineCount({ line, record }: { line: LinesDef; record: string }) {
  const { rows } = useLineRows(line, record)
  return rows ? <span className="rounded-full bg-canvas px-1.5 text-xs text-muted">{rows.length}</span> : null
}

function Lines({ line, record }: { line: LinesDef; record: string }) {
  const { child, rows, error, loading } = useLineRows(line, record)
  const open = useOpenSession()
  const session = listSessionOf(line.entity)
  if (error || !rows) return <DataState loading={loading} error={error} />
  if (rows.length === 0)
    return (
      <Empty icon={FileQuestion} title={`No ${line.title.toLowerCase()} for ${record}`}>
        <p className="m-0">{child.subtitle}</p>
      </Empty>
    )
  return (
    <div className="flex max-h-[60vh] flex-col overflow-hidden rounded-xl border border-line">
      <DataGrid
        fields={child.fields.filter((f) => f.key !== line.field)}
        rows={rows}
        rowKey={child.key}
        onRowClick={child.title && session ? (r) => open(session.id, { record: String(r[child.key]) }) : undefined}
      />
    </div>
  )
}
