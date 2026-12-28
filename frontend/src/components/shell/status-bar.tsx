import { NOT_CONFIGURED } from '@/lib/db'
import { usePlanning } from '@/demo/planning'
import { Kbd } from '@/components/ui/button'

export function StatusBar({ openCount }: { openCount: number }) {
  const { runs, stale, status, error, source } = usePlanning()
  const data =
    status === 'ready' && source === 'sample' ? { tone: 'text-warn', text: 'Sample data (database not reachable)' }
    : status === 'ready' ? { tone: 'text-ok', text: 'Demo data connected' }
    : error === NOT_CONFIGURED ? { tone: 'text-warn', text: 'Demo data not connected' }
    : error ? { tone: 'text-bad', text: 'Demo data error' }
    : { tone: '', text: 'Connecting…' }
  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 overflow-hidden whitespace-nowrap border-t border-line bg-canvas px-3 text-xs text-muted">
      <span className={data.tone} title={error}>● {data.text}</span>
      <span>Plant 1000 · Main Plant</span>
      <span>Plan MAIN</span>
      <span className={stale ? 'text-warn' : ''}>
        Last MRP: {runs[0] ? `${runs[0].id} ${runs[0].at.slice(11)}${stale ? ' (out of date)' : ''}` : 'not run'}
      </span>
      <span className="flex-1" />
      <span>
        {openCount} session{openCount === 1 ? '' : 's'} open
      </span>
      <span className="hidden sm:inline">
        <Kbd>Ctrl</Kbd> <Kbd>K</Kbd> jump to anything
      </span>
    </footer>
  )
}
