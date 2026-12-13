import { useSyncExternalStore } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { SESSIONS, listSessionOf } from './registry'

// Per-browser workspace: open tabs, favorites, recents, rail size and which menu folders are open.
// A convenience, so localStorage is fine.
type Workspace = {
  tabs: string[] // tab keys: a session id, or '<session id>:<record key>' for a record's detail tab
  favorites: string[]
  recent: string[]
  railMini: boolean
  openModules: string[]
  closedGroups: string[] // 'module/Group' keys; groups are open by default
}

const KEY = 'syncone.workspace'
const MAX_TABS = 12
const known = (keys: string[] = []) => keys.filter((k) => SESSIONS.has(parseTab(k).sessionId))

/** Tab key for a session, or for one record opened from it. */
export const tabKey = (sessionId: string, record?: string) => (record ? `${sessionId}:${record}` : sessionId)
export function parseTab(key: string) {
  const at = key.indexOf(':')
  return at < 0 ? { sessionId: key } : { sessionId: key.slice(0, at), record: key.slice(at + 1) }
}
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key])

function load(): Workspace {
  let saved: Partial<Workspace> = {}
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Workspace>
  } catch {
    // storage unavailable or corrupt: start fresh
  }
  return {
    tabs: known(saved.tabs),
    favorites: known(saved.favorites),
    recent: known(saved.recent),
    railMini: !!saved.railMini,
    openModules: strings(saved.openModules),
    closedGroups: strings(saved.closedGroups),
  }
}

let state = load()
const listeners = new Set<() => void>()

function set(next: Partial<Workspace>) {
  state = { ...state, ...next }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // storage unavailable (private mode): the workspace still works for this visit
  }
  listeners.forEach((l) => l())
}

export function useWorkspace() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

export const workspace = {
  open(key: string) {
    const tabs = state.tabs.includes(key) ? state.tabs : [...state.tabs, key].slice(-MAX_TABS)
    const { sessionId, record } = parseTab(key)
    set({ tabs, recent: record ? state.recent : [sessionId, ...state.recent.filter((r) => r !== sessionId)].slice(0, 8) })
  },
  close(id: string) {
    set({ tabs: state.tabs.filter((t) => t !== id) })
  },
  toggleFavorite(id: string) {
    set({ favorites: toggle(state.favorites, id) })
  },
  toggleRail() {
    set({ railMini: !state.railMini })
  },
  toggleModule(id: string) {
    set({ openModules: toggle(state.openModules, id) })
  },
  expandModule(id: string) {
    if (!state.openModules.includes(id)) set({ openModules: [...state.openModules, id] })
  },
  toggleGroup(key: string) {
    set({ closedGroups: toggle(state.closedGroups, key) })
  },
}

/** Opens (or focuses) a session tab by navigating to it. `record` opens that record's detail tab; `q` pre-fills a list's search. */
export function useOpenSession() {
  const navigate = useNavigate()
  return (id: string, search: { record?: string; q?: string } = {}) =>
    navigate({ to: '/s/$sessionId', params: { sessionId: id }, search: { id: search.record, q: search.q } })
}

/** Opens a record of an entity in its own tab (link cells, row clicks). */
export function useOpenRecord() {
  const open = useOpenSession()
  return (entity: string, key: string) => {
    const session = listSessionOf(entity)
    if (session) open(session.id, { record: key })
  }
}
