import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Inbox, Plus, RefreshCw, Search } from 'lucide-react'
import { ENTITIES, type FieldDef } from '@/entities'
import { canSend, useApi, useCreateForm, useMrpStale } from '@/lib/api'
import { useOpenSession } from '@/lib/workspace'
import type { SessionDef } from '@/modules/define'
import { Button } from '@/components/ui/button'
import { Chips, type ChipDef } from '@/components/ui/chips'
import { DataGrid } from '@/components/ui/data-grid'
import { DataState, Empty, PageHeader } from '@/components/ui/page'
import { StaleBanner } from '@/components/ui/stale-banner'
import { BulkBar, bulkRows } from './bulk-bar'
import { FormDialog } from './form-dialog'
import { ListMenus } from './list-menus'
import { RecordActions } from './record-actions'
import { RecordPanel } from './record-panel'

type Row = Record<string, unknown>

/** Generic list session (root CLAUDE.md §3.4): chips, bulk bar, grid and side panel, all from the entity. `search` comes from a Related link. */
export function ListSession({ session, q: search }: { session: SessionDef; q?: string }) {
  const entity = ENTITIES[session.entity!]
  const { data, error, loading, reload } = useApi<Row>(entity.source, entity.key)
  const [q, setQ] = useState(search ?? '')
  const [chip, setChip] = useState('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [focus, setFocus] = useState<string | null>(null)
  const open = useOpenSession()
  const form = useCreateForm(entity.source)
  const [adding, setAdding] = useState(false)
  const wide = useWide()
  const stale = useMrpStale(!!entity.mrp)

  useEffect(() => {
    if (search !== undefined) setQ(search)
  }, [search])

  const all = useMemo(() => data ?? [], [data])
  const keyOf = (r: Row) => String(r[entity.key])
  // Which rows have something to do now: drives the "To do" chip, dimming, ticking and the panel's next step
  const todo = useMemo(
    () => new Set(all.filter((r) => entity.actions?.some((a) => canSend(entity.source, r, a.id))).map((r) => String(r[entity.key]))),
    [all, entity],
  )
  const chips = useMemo(() => chipsOf(all, !!entity.fields.some((f) => f.key === 'status'), entity.actions ? todo.size : undefined), [all, entity, todo])
  const bulk = (entity.actions ?? []).filter((a) => a.bulk !== false)

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return all.filter((r) =>
      (chip === 'all' || (chip === 'todo' ? todo.has(String(r[entity.key])) : String(r.status) === chip)) &&
      (!needle || Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(needle))))
  }, [all, q, chip, todo, entity])

  // A last column with the one-click action for each row (root CLAUDE.md §3.5)
  const fields = useMemo<FieldDef[]>(
    () => (entity.actions ? [...entity.fields, { key: '_action', label: '', filter: false, render: (r) => <RecordActions entity={entity} row={r} compact /> }] : entity.fields),
    [entity],
  )

  const openRow = entity.title ? (r: Row) => open(session.id, { record: keyOf(r) }) : undefined
  const focused = all.find((r) => keyOf(r) === focus)
  const picked = all.filter((r) => selected.has(keyOf(r)))

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={session.title}
        subtitle={entity.subtitle}
        actions={
          <>
            {reload && <Button onClick={reload} disabled={loading}><RefreshCw /> Refresh</Button>}
            {form && <Button variant="primary" onClick={() => setAdding(true)}><Plus /> {form.save}</Button>}
            <ListMenus session={session} entity={entity} rows={rows} />
          </>
        }
      />
      {entity.mrp && <StaleBanner why={stale} onRun={() => open('planning.mrp-run')} />}
      {adding && form && <FormDialog form={form} onClose={() => setAdding(false)} onDone={() => setAdding(false)} />}
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface">
          {picked.length > 0 ? (
            <BulkBar entity={entity} rows={picked} onClear={() => setSelected(new Set())} />
          ) : (
            <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-line2 px-3 py-2">
              <SearchBox value={q} onChange={setQ} placeholder={`Search ${entity.plural.toLowerCase()}…`} />
              {all.length > 0 && <Chips chips={chips} value={chip} onChange={setChip} />}
              <span className="ml-auto text-xs text-faint">
                {bulk.length ? 'Tick rows to act on several · ' : ''}Click a row for details{openRow ? ', double-click to open it' : ''}
              </span>
            </div>
          )}
          {error || (loading && !data) ? <DataState loading={loading} error={error} /> : all.length === 0 ? (
            <Empty icon={Inbox} title={`No ${entity.plural.toLowerCase()} yet`}>
              <p className="m-0 max-w-md">{entity.empty?.text ?? entity.subtitle}</p>
              {form ? <Button variant="primary" onClick={() => setAdding(true)}><Plus /> {form.save}</Button>
                : entity.empty?.session && <Button variant="primary" onClick={() => open(entity.empty!.session!)}>{entity.empty.label}</Button>}
            </Empty>
          ) : (
            <DataGrid
              fields={fields}
              rows={rows}
              rowKey={entity.key}
              selection={bulk.length ? { selected, onChange: setSelected, canSelect: (r) => bulk.some((a) => bulkRows(entity, a.id, [r]).length > 0) } : undefined}
              focused={focus}
              onRowClick={wide ? (r) => setFocus(keyOf(r)) : openRow}
              onRowDoubleClick={openRow}
              dim={entity.actions ? (r) => !todo.has(keyOf(r)) : undefined}
            />
          )}
        </div>
        <RecordPanel
          entity={entity}
          row={focused}
          canAct={!!focused && todo.has(keyOf(focused))}
          onOpen={focused && openRow ? () => openRow(focused) : undefined}
          onClose={() => setFocus(null)}
        />
      </div>
    </div>
  )
}

/** All, To do (rows with an action open) and one chip per status, in the order they appear. */
function chipsOf(rows: Row[], hasStatus: boolean, todo?: number): ChipDef[] {
  const chips: ChipDef[] = [{ id: 'all', label: 'All', count: rows.length }]
  if (todo !== undefined) chips.push({ id: 'todo', label: 'To do', count: todo })
  if (!hasStatus) return chips
  const counts = new Map<string, number>()
  for (const r of rows) if (r.status) counts.set(String(r.status), (counts.get(String(r.status)) ?? 0) + 1)
  return [...chips, ...[...counts].map(([s, n]) => ({ id: s, label: s, count: n, bad: ['Blocked', 'Rejected', 'Late', 'Error'].includes(s) }))]
}

/** The side panel shows from 1150 px; below that a row click opens the record instead. */
const WIDE = '(min-width: 1150px)'
function useWide() {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(WIDE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => matchMedia(WIDE).matches,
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
