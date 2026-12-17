import { useEffect, useMemo, useState } from 'react'
import { Plus, RefreshCw, Search } from 'lucide-react'
import { ENTITIES, type FieldDef } from '@/entities'
import { useApi, useCreateForm } from '@/lib/api'
import { useOpenSession } from '@/lib/workspace'
import type { SessionDef } from '@/modules/define'
import { Button } from '@/components/ui/button'
import { DataGrid } from '@/components/ui/data-grid'
import { DataState, PageHeader } from '@/components/ui/page'
import { CreateDialog } from './create-dialog'
import { RecordActions } from './record-actions'

type Row = Record<string, unknown>

/** Generic list session: everything comes from the entity definition. `search` comes from a Related link. */
export function ListSession({ session, q: search }: { session: SessionDef; q?: string }) {
  const entity = ENTITIES[session.entity!]
  const { data, error, loading, reload } = useApi<Row>(entity.source, entity.key)
  const [q, setQ] = useState(search ?? '')
  const open = useOpenSession()
  const form = useCreateForm(entity.source)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    if (search !== undefined) setQ(search)
  }, [search])

  // A last column with the one-click action for each row (root CLAUDE.md §3.5)
  const fields = useMemo<FieldDef[]>(
    () => (entity.actions ? [...entity.fields, { key: '_action', label: '', filter: false, render: (r) => <RecordActions entity={entity} row={r} compact /> }] : entity.fields),
    [entity],
  )

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return data ?? []
    return (data ?? []).filter((r) => Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(needle)))
  }, [data, q])

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={session.title}
        subtitle={entity.subtitle}
        actions={
          <>
            {reload && (
              <Button onClick={reload} disabled={loading}>
                <RefreshCw /> Refresh
              </Button>
            )}
            {form && (
              <Button variant="primary" onClick={() => setAdding(true)}>
                <Plus /> {form.save}
              </Button>
            )}
          </>
        }
      />
      {adding && form && <CreateDialog form={form} onClose={() => setAdding(false)} onCreated={() => setAdding(false)} />}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex items-center gap-2 border-b border-line2 px-3 py-2">
          <SearchBox value={q} onChange={setQ} placeholder={`Search ${entity.plural.toLowerCase()}…`} />
          <span className="ml-auto text-xs text-faint">
            {entity.title ? `Click a row to open the ${entity.title.toLowerCase()} · ` : ''}Click a header to sort · type below it to filter
          </span>
        </div>
        {error || (loading && !data) ? <DataState loading={loading} error={error} /> : (
          <DataGrid
            fields={fields}
            rows={rows}
            rowKey={entity.key}
            onRowClick={entity.title ? (r) => open(session.id, { record: String(r[entity.key]) }) : undefined}
          />
        )}
      </div>
    </div>
  )
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex h-8 min-w-72 items-center gap-1.5 rounded-lg border border-line px-2.5 text-faint focus-within:border-accent focus-within:ring-3 focus-within:ring-accent-soft">
      <Search className="size-4" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="flex-1 bg-transparent text-ink outline-none" />
    </label>
  )
}
