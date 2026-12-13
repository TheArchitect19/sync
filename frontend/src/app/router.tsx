import { createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router'
import { AppShell } from '@/components/shell/app-shell'
import { HOME, SESSIONS } from '@/lib/registry'
import { savedSettings } from '@/lib/settings'

// One dynamic route serves every session (root CLAUDE.md §4): /s/<module>.<session>
const rootRoute = createRootRoute({ component: AppShell })

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    const start = String(savedSettings('options.preferences').startSession ?? '') // Options › Preferences
    throw redirect({ to: '/s/$sessionId', params: { sessionId: SESSIONS.has(start) ? start : HOME } })
  },
})

// ?id= opens one record of the session's entity in its own tab; ?q= pre-fills a list's search.
type SessionSearch = { id?: string; q?: string }
const text = (v: unknown) => (typeof v === 'number' ? String(v) : typeof v === 'string' && v ? v : undefined)

const sessionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/s/$sessionId',
  validateSearch: (s: Record<string, unknown>): SessionSearch => ({ id: text(s.id), q: text(s.q) }),
})

export const router = createRouter({ routeTree: rootRoute.addChildren([indexRoute, sessionRoute]) })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
