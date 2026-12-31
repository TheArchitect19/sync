import { Download } from 'lucide-react'
import type { EntityDef } from '@/entities'
import { actionForm, canSend, send } from '@/lib/api'
import { downloadCsv, toCsv } from '@/lib/csv'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'

type Row = Record<string, unknown>

/** Rows a status action can run on at once: it applies now and asks nothing first. */
export const bulkRows = (entity: EntityDef, id: string, rows: Row[]) =>
  rows.filter((r) => canSend(entity.source, r, id) && !actionForm(entity.source, r, id))

/** Downloads rows as a CSV file with the entity's columns. */
export function exportRows(entity: EntityDef, rows: Row[]) {
  downloadCsv(entity.plural.replace(/\s+/g, '-').toLowerCase(), toCsv(entity.fields.filter((f) => !f.render), rows))
  toast(`Exported ${rows.length} ${entity.plural.toLowerCase()} to a CSV file (see your downloads).`)
}

/** Replaces the toolbar while rows are ticked (root CLAUDE.md §3.4): `3 selected · [Release 3] · Export · Clear`. */
export function BulkBar({ entity, rows, onClear }: { entity: EntityDef; rows: Row[]; onClear: () => void }) {
  const groups = (entity.actions ?? [])
    .filter((a) => a.bulk !== false)
    .map((a) => ({ ...a, rows: bulkRows(entity, a.id, rows) }))
    .filter((g) => g.rows.length > 0)
  const noun = (n: number) => (n === 1 && entity.title ? entity.title : entity.plural).toLowerCase()

  const run = (g: (typeof groups)[number]) => {
    const failed: string[] = []
    for (const r of g.rows) {
      try {
        send(entity.source, r, g.id)
      } catch (e) {
        failed.push(`${String(r[entity.key])}: ${(e as Error).message}`)
      }
    }
    const ok = g.rows.length - failed.length
    toast(`${g.label} done for ${ok} ${noun(ok)}.${failed.length ? ` ${failed.length} could not: ${failed[0]}` : ''}`)
    onClear()
  }

  return (
    <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-[#d4defc] bg-accent-soft px-3 py-2">
      <b className="mr-1.5 text-accent">{rows.length} selected</b>
      {groups.map((g, i) => (
        <Button key={g.id} variant={i === 0 ? 'primary' : 'secondary'} onClick={() => run(g)}>
          {g.label} {g.rows.length}
        </Button>
      ))}
      <Button onClick={() => exportRows(entity, rows)}><Download /> Export</Button>
      <Button variant="ghost" onClick={onClear}>Clear selection</Button>
      {groups.length === 0 && <span className="text-xs text-muted">No action applies to all of these at once: open a record to act on it.</span>}
    </div>
  )
}
