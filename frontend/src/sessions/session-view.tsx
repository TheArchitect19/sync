import { SESSIONS } from '@/lib/registry'
import { CUSTOM_SESSIONS } from '@/features'
import { DashboardSession } from './dashboard-session'
import { DetailSession } from './detail-session'
import { ListSession } from './list-session'
import { PlaceholderSession } from './placeholder-session'
import { SettingsSession } from './settings-session'

/** Picks the page for a tab: a record's detail, or the session's page by its type. */
export function SessionView({ sessionId, record, q }: { sessionId: string; record?: string; q?: string }) {
  const session = SESSIONS.get(sessionId)!
  const Custom = CUSTOM_SESSIONS[sessionId]
  if (record && session.entity) return <DetailSession session={session} record={record} />
  if (session.type === 'custom' && Custom) return <Custom />
  if (session.type === 'list') return <ListSession session={session} q={q} />
  if (session.type === 'dashboard') return <DashboardSession session={session} />
  if (session.type === 'settings') return <SettingsSession session={session} />
  return <PlaceholderSession session={session} />
}
