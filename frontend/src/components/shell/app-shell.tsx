import { useEffect, useState } from 'react'
import { useParams, useSearch } from '@tanstack/react-router'
import { SearchX } from 'lucide-react'
import { HOME, SESSIONS } from '@/lib/registry'
import { parseTab, tabKey, useWorkspace, workspace } from '@/lib/workspace'
import { SessionView } from '@/sessions/session-view'
import { Empty } from '@/components/ui/page'
import { Toaster } from '@/components/ui/toast'
import { TopBar } from './top-bar'
import { ModuleRail } from './module-rail'
import { SessionTabs } from './session-tabs'
import { StatusBar } from './status-bar'
import { CommandPalette } from './command-palette'

/** Top bar, module rail, session tabs, status bar. Open tabs stay mounted so they keep their state. */
export function AppShell() {
  const { sessionId = HOME } = useParams({ strict: false })
  const { id: record, q } = useSearch({ strict: false })
  const session = SESSIONS.get(sessionId)
  const active = tabKey(sessionId, record)
  const { tabs: savedTabs } = useWorkspace()
  const [palette, setPalette] = useState(false)

  useEffect(() => {
    if (!session) return
    workspace.open(active)
    workspace.expandModule(session.module)
  }, [session, active])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The URL's session is shown even before the effect above has added its tab.
  const tabs = !session || savedTabs.includes(active) ? savedTabs : [...savedTabs, active]

  return (
    <div className="flex h-screen flex-col">
      <TopBar onSearch={() => setPalette(true)} />
      <div className="flex min-h-0 flex-1">
        <ModuleRail active={sessionId} />
        <main className="flex min-w-0 flex-1 flex-col">
          <SessionTabs tabs={tabs} active={active} onOpenMore={() => setPalette(true)} />
          <div className="min-h-0 flex-1 bg-surface">
            {!session && (
              <Empty icon={SearchX} title="Session not found">
                <p className="m-0">“{sessionId}” is not in the menu. Use the module rail or Ctrl K to find a session.</p>
              </Empty>
            )}
            {tabs.map((key) => (
              <div key={key} hidden={key !== active} className="h-full overflow-auto px-5 py-4">
                <SessionView {...parseTab(key)} q={key === active ? q : undefined} />
              </div>
            ))}
          </div>
          <StatusBar openCount={tabs.length} />
        </main>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      <Toaster />
    </div>
  )
}
