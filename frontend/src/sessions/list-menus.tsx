import type { EntityDef } from '@/entities'
import { isHiddenEntity, listSessionOf } from '@/lib/registry'
import { useOpenSession } from '@/lib/workspace'
import type { SessionDef } from '@/modules/define'
import { Menu } from '@/components/ui/menu'
import { exportRows } from './bulk-bar'

type Row = Record<string, unknown>

/** `Actions ▾` (process steps that make these records, export) and `Related ▾` (linked sessions) on a list header. */
export function ListMenus({ session, entity, rows }: { session: SessionDef; entity: EntityDef; rows: Row[] }) {
  const open = useOpenSession()
  const actions = [
    ...(entity.process ?? []).map((p) => ({ label: p.label, onSelect: () => open(p.session) })),
    { label: 'Export to CSV', hint: `${rows.length} rows shown`, onSelect: () => exportRows(entity, rows) },
  ]
  // Sessions of the records these rows link to (link columns) and contain (detail tabs)
  const linked = [...(entity.lines ?? []).map((l) => l.entity), ...entity.fields.flatMap((f) => (f.link ? [f.link] : []))]
  const related = [...new Map(
    linked.filter((e) => !isHiddenEntity(e)).flatMap((e) => listSessionOf(e) ?? []).filter((s) => s.id !== session.id).map((s) => [s.id, s]),
  ).values()]

  return (
    <>
      <Menu label="Actions" items={actions} />
      <Menu label="Related" items={related.map((s) => ({ label: s.title, onSelect: () => open(s.id) }))} />
    </>
  )
}
