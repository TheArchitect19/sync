import type { ReactNode } from 'react'
import { ChevronRight, ExternalLink, MousePointerClick, X } from 'lucide-react'
import type { EntityDef } from '@/entities'
import { statusHelp } from '@/entities/status-help'
import { isHiddenEntity } from '@/lib/registry'
import { Button, IconButton } from '@/components/ui/button'
import { Cell } from '@/components/ui/data-grid'
import { StatusTag } from '@/components/ui/tag'
import { RecordActions } from './record-actions'
import { LineCount } from './record-lines'

type Row = Record<string, unknown>

const box = 'hidden w-[340px] shrink-0 flex-col overflow-y-auto rounded-xl border border-line bg-surface min-[1150px]:flex'

/** Side panel for the focused row (root CLAUDE.md §3.4): what it is, why it has its status, the next step, its links. */
export function RecordPanel({ entity, row, canAct, onOpen, onClose }: {
  entity: EntityDef; row?: Row; canAct: boolean; onOpen?: () => void; onClose: () => void
}) {
  const noun = (entity.title ?? entity.plural).toLowerCase()
  if (!row)
    return (
      <aside className={box}>
        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center text-muted">
          <MousePointerClick className="size-7 text-faint" />
          <b className="text-ink">Click a row to see it here</b>
          <p className="m-0">What the {noun} is, why it has its status, what to do next and what it links to.{onOpen ? ' Double-click opens it in its own tab.' : ''}</p>
        </div>
      </aside>
    )

  const key = String(row[entity.key])
  const status = entity.fields.some((f) => f.key === 'status') && row.status ? String(row.status) : undefined
  const why = status && statusHelp(entity.source, status)
  const skip = new Set([entity.key, entity.label, 'status'])
  const details = entity.fields.filter((f) => !skip.has(f.key) && !f.render && row[f.key] !== undefined && row[f.key] !== null && row[f.key] !== '')
  const lines = (entity.lines ?? []).filter((l) => !isHiddenEntity(l.entity))

  return (
    <aside className={box}>
      <div className="flex items-start gap-2 border-b border-line2 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-faint">{entity.title ?? entity.plural}</div>
          <div className="truncate text-[15px] font-semibold">{key}</div>
          {entity.label && row[entity.label] ? <div className="truncate text-muted">{String(row[entity.label])}</div> : null}
        </div>
        {status && <StatusTag value={status} />}
        <IconButton onClick={onClose} title="Close"><X /></IconButton>
      </div>

      {why && <Section title="Why this status?"><p className="m-0 text-muted">{why}</p></Section>}

      {entity.actions && (
        <Section title="Next step">
          {canAct
            ? <div className="flex flex-wrap gap-2"><RecordActions entity={entity} row={row} /></div>
            : <p className="m-0 text-muted">Nothing to do on it now{status ? ` while it is ${status}` : ''}.</p>}
        </Section>
      )}

      <Section title="Details">
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
          {details.map((f) => (
            <div key={f.key} className="contents">
              <dt className="text-faint">{f.label}</dt>
              <dd className="m-0 text-right font-medium"><Cell field={f} row={row} /></dd>
            </div>
          ))}
        </dl>
      </Section>

      {lines.length > 0 && onOpen && (
        <Section title="Linked records">
          {lines.map((l) => (
            <button key={l.title} type="button" onClick={onOpen} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-accent-soft">
              <span className="flex-1">{l.title}</span>
              <LineCount line={l} record={key} />
              <ChevronRight className="size-4 text-faint" />
            </button>
          ))}
        </Section>
      )}

      {onOpen && (
        <div className="mt-auto border-t border-line2 p-3">
          <Button className="w-full justify-center" onClick={onOpen}><ExternalLink /> Open {entity.title} {key}</Button>
        </div>
      )}
    </aside>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-line2 px-4 py-3">
      <h3 className="m-0 mb-2 text-xs font-semibold uppercase tracking-wide text-faint">{title}</h3>
      {children}
    </section>
  )
}
