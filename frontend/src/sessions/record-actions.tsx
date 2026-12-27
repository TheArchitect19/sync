import { useState } from 'react'
import type { EntityDef } from '@/entities'
import { actionForm, canSend, send, type CreateForm } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { FormDialog } from './form-dialog'

type Row = Record<string, unknown>

/** The entity's status actions that apply to this row now (detail header), or only the first one (`row` grid cell). */
export function RecordActions({ entity, row, compact }: { entity: EntityDef; row: Row; compact?: boolean }) {
  const [asking, setAsking] = useState<CreateForm | null>(null)
  const actions = (entity.actions ?? []).filter((a) => canSend(entity.source, row, a.id))
  const done = (label: string, status: string, note?: string) =>
    `${entity.title} ${String(row[entity.key])}: ${label.toLowerCase()} done. It is now ${status}.${note ? ` ${note}` : ''}`

  const run = (id: string, label: string) => {
    const form = actionForm(entity.source, row, id)
    if (form) {
      // The action needs input first: the dialog runs it and shows the result
      let result: { status: string; note?: string } = { status: '' }
      return setAsking({
        ...form,
        create: (values) => {
          result = send(entity.source, row, id, values)
          return String(row[entity.key])
        },
        done: () => done(label, result.status, result.note),
      })
    }
    try {
      const { status, note } = send(entity.source, row, id)
      toast(done(label, status, note))
    } catch (e) {
      toast((e as Error).message)
    }
  }

  return (
    <>
      {(compact ? actions.slice(0, 1) : actions).map((a, i) => (
        <Button
          key={a.id}
          variant={!compact && i === 0 ? 'primary' : 'secondary'}
          className={compact ? 'h-6 px-2 text-xs' : undefined}
          onClick={(e) => { e.stopPropagation(); run(a.id, a.label) }}
        >
          {a.label}
        </Button>
      ))}
      {asking && (
        // Keep clicks inside the dialog from reaching a grid row underneath (that would open the record)
        <span onClick={(e) => e.stopPropagation()}>
          <FormDialog form={asking} onClose={() => setAsking(null)} onDone={() => setAsking(null)} />
        </span>
      )}
    </>
  )
}
