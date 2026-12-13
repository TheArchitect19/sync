import { Plus, X } from 'lucide-react'
import { ENTITIES } from '@/entities'
import { HOME, SESSIONS, moduleOf } from '@/lib/registry'
import { parseTab, useOpenSession, workspace } from '@/lib/workspace'
import { cn } from '@/lib/cn'

/** One tab per open session or record. Closing the active tab focuses its neighbour. */
export function SessionTabs({ tabs, active, onOpenMore }: { tabs: string[]; active: string; onOpenMore: () => void }) {
  const openSession = useOpenSession()
  const open = (key: string) => {
    const { sessionId, record } = parseTab(key)
    openSession(sessionId, { record })
  }

  const close = (id: string) => {
    const rest = tabs.filter((t) => t !== id)
    workspace.close(id)
    if (id === active) open(rest[Math.min(tabs.indexOf(id), rest.length - 1)] ?? HOME)
  }

  return (
    <div className="flex shrink-0 items-end gap-0.5 overflow-x-auto border-b border-line bg-canvas px-3 pt-1.5">
      {tabs.map((id) => {
        const { sessionId, record } = parseTab(id)
        const s = SESSIONS.get(sessionId)!
        const Icon = moduleOf(s).icon
        const title = record ? `${ENTITIES[s.entity!]?.title ?? s.title} ${record}` : s.title
        const on = id === active
        return (
          <div
            key={id}
            onClick={() => open(id)}
            onAuxClick={(e) => e.button === 1 && close(id)}
            className={cn(
              'flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-t-lg border border-b-0 py-1.5 pl-3 pr-1.5',
              on ? '-mb-px border-line bg-surface font-semibold shadow-[inset_0_2px_0_var(--color-accent)]' : 'border-transparent text-muted hover:bg-white/60',
            )}
          >
            <Icon className="size-[15px]" />
            {title}
            <button
              title="Close"
              onClick={(e) => { e.stopPropagation(); close(id) }}
              className="grid size-5 place-items-center rounded text-faint hover:bg-line hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )
      })}
      <button onClick={onOpenMore} className="mb-0.5 flex h-7 items-center gap-1 whitespace-nowrap rounded-md px-2 text-muted hover:bg-surface">
        <Plus className="size-4" /> Open
      </button>
    </div>
  )
}
