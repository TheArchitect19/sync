import { useState } from 'react'
import { Search } from 'lucide-react'
import { SESSIONS, moduleOf } from '@/lib/registry'
import { useOpenSession, useWorkspace } from '@/lib/workspace'
import { Kbd } from '@/components/ui/button'
import { cn } from '@/lib/cn'

const ALL = [...SESSIONS.values()]

/** Ctrl/⌘ K: find any session by title, module or group. Empty query shows recent sessions. */
/** Exact title first, then titles that start with / contain the query, then module or group matches. */
const rank = (title: string, needle: string) => {
  const t = title.toLowerCase()
  return t === needle ? 0 : t.startsWith(needle) ? 1 : t.includes(needle) ? 2 : 3
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('')
  const [index, setIndex] = useState(0)
  const { recent } = useWorkspace()
  const open = useOpenSession()

  const needle = q.trim().toLowerCase()
  const results = needle
    ? ALL.filter((s) => `${s.title} ${moduleOf(s).title} ${s.group}`.toLowerCase().includes(needle))
        .sort((a, b) => rank(a.title, needle) - rank(b.title, needle)).slice(0, 10)
    : recent.flatMap((id) => SESSIONS.get(id) ?? [])

  const go = (i: number) => {
    const s = results[i]
    if (!s) return
    open(s.id)
    onClose()
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
    if (e.key === 'Enter') go(index)
    if (e.key === 'ArrowDown') setIndex((i) => Math.min(i + 1, results.length - 1))
    if (e.key === 'ArrowUp') setIndex((i) => Math.max(i - 1, 0))
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-[#0f172a66]" onClick={onClose} />
      <div className="absolute left-1/2 top-[14vh] flex max-h-[70vh] w-[min(560px,calc(100vw-32px))] -translate-x-1/2 flex-col rounded-2xl bg-surface shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-line2 px-4 py-3.5 text-faint">
          <Search className="size-[18px]" />
          <input
            autoFocus
            value={q}
            onChange={(e) => { setQ(e.target.value); setIndex(0) }}
            onKeyDown={onKey}
            placeholder="Open a session: type a name, module or group…"
            className="flex-1 text-[15px] text-ink outline-none"
          />
        </div>
        <div className="overflow-auto p-1.5">
          {!needle && results.length > 0 && <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">Recent</div>}
          {results.map((s, i) => {
            const m = moduleOf(s)
            return (
              <button
                key={s.id}
                onMouseEnter={() => setIndex(i)}
                onClick={() => go(i)}
                className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left', i === index && 'bg-accent-soft')}
              >
                <m.icon className="size-4 text-muted" />
                <span className="flex-1">{s.title}</span>
                <small className="text-faint">{m.title} › {s.group}</small>
              </button>
            )
          })}
          {results.length === 0 && <p className="py-6 text-center text-faint">{needle ? 'No session matches.' : 'Start typing to find a session.'}</p>}
        </div>
        <div className="border-t border-line2 px-4 py-2 text-xs text-faint">
          <Kbd>↑</Kbd> <Kbd>↓</Kbd> move · <Kbd>Enter</Kbd> open · <Kbd>Esc</Kbd> close
        </div>
      </div>
    </div>
  )
}
