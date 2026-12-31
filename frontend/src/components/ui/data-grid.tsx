import { useMemo, useState } from 'react'
import type { FieldDef } from '@/entities'
import { fmtDate, fmtMoney, fmtNum } from '@/lib/format'
import { cn } from '@/lib/cn'
import { listSessionOf } from '@/lib/registry'
import { useOpenRecord } from '@/lib/workspace'
import { StatusTag } from './tag'

const valueOf = (row: object, key: string) => (row as Record<string, unknown>)[key]
const text = (f: FieldDef<never>, v: unknown) => (f.type === 'date' ? fmtDate(v) : String(v ?? ''))
const right = (f: FieldDef<never>) => f.type === 'number' || f.type === 'money'

function compare(a: unknown, b: unknown) {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true })
}

/** One value formatted by its field type (grid cells, detail fields). */
export function Cell<T>({ field, row }: { field: FieldDef<T>; row: T }) {
  if (field.render) return <>{field.render(row)}</>
  const value = valueOf(row as object, field.key)
  if (field.type === 'status') return value ? <StatusTag value={String(value)} /> : null
  if (field.type === 'number') return <>{fmtNum(value)}</>
  if (field.type === 'money') return <>{fmtMoney(value)}</>
  if (field.type === 'link') return <RecordLink entity={field.link!} id={valueOf(row as object, field.linkKey ?? field.key)} text={String(value ?? '')} />
  return <>{text(field as FieldDef<never>, value)}</>
}

/** Another entity's key: opens that record in its own tab. Plain text when the record has no key. */
export function RecordLink({ entity, id, text }: { entity: string; id: unknown; text: string }) {
  const openRecord = useOpenRecord()
  if (id === undefined || id === null || id === '' || !listSessionOf(entity)) return <>{text}</>
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); openRecord(entity, String(id)) }}
      className="font-[inherit] text-accent hover:underline"
    >
      {text}
    </button>
  )
}

interface GridProps<T> {
  fields: FieldDef<T>[]
  rows: T[]
  rowKey: string
  /** Checkbox column. Only rows passing `canSelect` can be ticked. */
  selection?: { selected: Set<string>; onChange: (next: Set<string>) => void; canSelect?: (row: T) => boolean }
  focused?: string | null
  onRowClick?: (row: T) => void
  onRowDoubleClick?: (row: T) => void
  dim?: (row: T) => boolean
  /** No sorting or filter row (row order matters, e.g. a BOM tree). */
  plain?: boolean
}

/** The one grid (root CLAUDE.md §3.5): click a header to sort, type in the filter row to filter. */
export function DataGrid<T extends object>({ fields, rows, rowKey, selection, focused, onRowClick, onRowDoubleClick, dim, plain }: GridProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const [filters, setFilters] = useState<Record<string, string>>({})
  const keyOf = (r: T) => String(valueOf(r, rowKey))

  const shown = useMemo(() => {
    const list = rows.filter((r) =>
      fields.every((f) => !filters[f.key] || text(f as FieldDef<never>, valueOf(r, f.key)).toLowerCase().includes(filters[f.key].toLowerCase())),
    )
    return sort ? [...list].sort((a, b) => compare(valueOf(a, sort.key), valueOf(b, sort.key)) * sort.dir) : list
  }, [rows, fields, filters, sort])

  const pickable = selection ? shown.filter((r) => !selection.canSelect || selection.canSelect(r)).map(keyOf) : []
  const allPicked = pickable.length > 0 && pickable.every((k) => selection!.selected.has(k))
  const toggle = (k: string) => {
    const next = new Set(selection!.selected)
    if (next.has(k)) next.delete(k)
    else next.add(k)
    selection!.onChange(next)
  }

  const head = 'whitespace-nowrap border-b border-line bg-[#f8f9fb] px-3 py-2 text-xs font-semibold text-muted'
  const box = 'size-4 accent-accent align-middle'

  return (
    <>
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 z-10">
            <tr>
              {selection && (
                <th className={cn(head, 'w-9')}>
                  <input type="checkbox" className={box} checked={allPicked} onChange={() => selection.onChange(new Set(allPicked ? [] : pickable))} />
                </th>
              )}
              {fields.map((f) => (
                <th
                  key={f.key}
                  onClick={() => !plain && f.filter !== false && setSort((s) => ({ key: f.key, dir: s?.key === f.key && s.dir === 1 ? -1 : 1 }))}
                  className={cn(head, !plain && f.filter !== false && 'cursor-pointer select-none hover:text-ink', right(f as FieldDef<never>) ? 'text-right' : 'text-left')}
                >
                  {f.label}
                  {sort?.key === f.key && (sort.dir === 1 ? ' ↑' : ' ↓')}
                </th>
              ))}
            </tr>
            {!plain && <tr>
              {selection && <th className="border-b border-line bg-surface" />}
              {fields.map((f) => (
                <th key={f.key} className="border-b border-line bg-surface px-1.5 py-1">
                  {f.filter !== false && (
                    <input
                      value={filters[f.key] ?? ''}
                      onChange={(e) => setFilters({ ...filters, [f.key]: e.target.value })}
                      placeholder="Filter"
                      className="h-6 w-full min-w-16 rounded-md border border-line2 bg-canvas px-2 text-xs font-normal outline-none focus:border-accent focus:bg-surface"
                    />
                  )}
                </th>
              ))}
            </tr>}
          </thead>
          <tbody>
            {shown.map((r) => {
              const k = keyOf(r)
              const picked = selection?.selected.has(k)
              return (
                <tr
                  key={k}
                  onClick={() => onRowClick?.(r)}
                  onDoubleClick={() => onRowDoubleClick?.(r)}
                  className={cn(
                    onRowClick && 'cursor-pointer',
                    picked ? 'bg-accent-soft' : focused === k ? 'bg-[#eef3ff]' : 'hover:bg-[#f7f9fd]',
                    dim?.(r) && 'text-faint',
                  )}
                >
                  {selection && (
                    <td className={cn('border-b border-line2 px-3 py-1', focused === k && 'shadow-[inset_3px_0_0_var(--color-accent)]')} onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className={box} checked={!!picked} disabled={selection.canSelect && !selection.canSelect(r)} onChange={() => toggle(k)} />
                    </td>
                  )}
                  {fields.map((f, i) => (
                    <td key={f.key} className={cn('whitespace-nowrap border-b border-line2 px-3 py-1', right(f as FieldDef<never>) && 'text-right', i === 0 && 'font-semibold', i === 0 && !selection && focused === k && 'shadow-[inset_3px_0_0_var(--color-accent)]')}>
                      <Cell field={f} row={r} />
                    </td>
                  ))}
                </tr>
              )
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={fields.length + (selection ? 1 : 0)} className="px-3 py-10 text-center text-faint">
                  No records match the filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="border-t border-line2 px-3.5 py-1.5 text-xs text-faint">
        {shown.length} of {rows.length} records{selection && selection.selected.size > 0 && ` · ${selection.selected.size} selected`}
      </div>
    </>
  )
}
