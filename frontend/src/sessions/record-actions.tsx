import type { EntityDef } from '@/entities'
import { canSend, send } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'

type Row = Record<string, unknown>

/** The entity's status actions that apply to this row now (detail header), or only the first one (`row` grid cell). */
export function RecordActions({ entity, row, compact }: { entity: EntityDef; row: Row; compact?: boolean }) {
  const actions = (entity.actions ?? []).filter((a) => canSend(entity.source, row, a.id))
  const run = (id: string, label: string) => {
    try {
      const { status, note } = send(entity.source, row, id)
      toast(`${entity.title} ${String(row[entity.key])}: ${label.toLowerCase()} done. It is now ${status}.${note ? ` ${note}` : ''}`)
    } catch (e) {
      toast((e as Error).message)
    }
  }
  return (compact ? actions.slice(0, 1) : actions).map((a, i) => (
    <Button
      key={a.id}
      variant={!compact && i === 0 ? 'primary' : 'secondary'}
      className={compact ? 'h-6 px-2 text-xs' : undefined}
      onClick={(e) => { e.stopPropagation(); run(a.id, a.label) }}
    >
      {a.label}
    </Button>
  ))
}
