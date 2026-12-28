import { FileQuestion } from 'lucide-react'
import { ENTITIES, type LinesDef } from '@/entities'
import { useApi } from '@/lib/api'
import { listSessionOf } from '@/lib/registry'
import { useOpenSession } from '@/lib/workspace'
import { DataGrid } from '@/components/ui/data-grid'
import { DataState, Empty } from '@/components/ui/page'

type Row = Record<string, unknown>

/** The rows of a detail tab: rows of the child entity whose `field` equals this record's key. */
export function useLineRows(line: LinesDef, record: string) {
  const child = ENTITIES[line.entity]
  const { data, error, loading } = useApi<Row>(child.source, child.key)
  return { child, error, loading, rows: data?.filter((r) => String(r[line.field]) === record) }
}

export function LineCount({ line, record }: { line: LinesDef; record: string }) {
  const { rows } = useLineRows(line, record)
  return rows ? <span className="rounded-full bg-canvas px-1.5 text-xs text-muted">{rows.length}</span> : null
}

/** A detail tab: the child rows in a grid; a row opens its own record when the child has one. */
export function Lines({ line, record }: { line: LinesDef; record: string }) {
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
