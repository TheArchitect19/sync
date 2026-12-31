import { useEffect, useMemo, useState } from 'react'
import { act, allowed, useDocumentChanges, withChanges } from '@/demo/documents'
import { PLANNING_SOURCES, act as planningAct, actionForm as planningActionForm, canAct as planningCanAct, planningForm, planningRows, usePlanning, type CreateForm } from '@/demo/planning'
import { NOT_CONFIGURED, fetchRows } from './db'

// The one entry point for screens. Planning data comes from the in-browser MRP demo (src/demo),
// everything else straight from the read-only demo tables (server/demo-db.ts). Later the real API replaces this.
export { NOT_CONFIGURED }

type Row = Record<string, unknown>

/** Status actions on a record of a source (entity `actions`): may it run now, and run it (new status + where to see the effect). */
export const canSend = (source: string, row: Row, action: string) =>
  PLANNING_SOURCES.has(source) ? planningCanAct(source, row, action) : allowed(source, row, action)
export const send = (source: string, row: Row, action: string, values?: Record<string, string>): { status: string; note?: string } =>
  PLANNING_SOURCES.has(source) ? planningAct(source, row, action, values) : { status: act(source, row, action) }

/** The form an action asks for first (e.g. Inspection required on a goods receipt), or undefined when it runs at once. */
export const actionForm = (source: string, row: Row, action: string) =>
  PLANNING_SOURCES.has(source) ? planningActionForm(source, row, action) : undefined

/** Why the last MRP run is out of date (inputs changed since), or null when it is current. */
export const useMrpStale = (enabled = true) => usePlanning(enabled).stale

/** The form for adding a record to a source, or undefined when the source cannot be added to. `create` returns the new key. */
export type { CreateForm }
export function useCreateForm(source: string): CreateForm | undefined {
  const local = PLANNING_SOURCES.has(source)
  const s = usePlanning(local)
  return local && s.status === 'ready' ? planningForm(s, source) : undefined
}

type Result<T> = { data?: T[]; error?: string; loading: boolean; reload?: () => void }

function useRemote<T>(path: string | null, orderBy?: string): Result<T> {
  const [result, setResult] = useState<Result<T>>({ loading: true })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!path) return
    let live = true
    setResult((r) => ({ ...r, loading: true }))
    fetchRows<T>(path, orderBy).then(
      (data) => live && setResult({ data, loading: false }),
      (e: Error) => live && setResult({ error: e.message, loading: false }),
    )
    return () => {
      live = false
    }
  }, [path, orderBy, tick])

  return { ...result, reload: () => setTick((t) => t + 1) }
}

/** Every row of a table/view. `path` null waits. Demo-planning sources have no reload (refresh would drop uploads). */
export function useApi<T>(path: string | null, orderBy?: string): Result<T> {
  const local = path !== null && PLANNING_SOURCES.has(path)
  const remote = useRemote<T>(local ? null : path, orderBy)
  const s = usePlanning(local)
  const changes = useDocumentChanges()
  const raw = local ? (planningRows(s, path) as T[] | undefined) : remote.data
  const data = useMemo(() => raw && path ? withChanges(changes, path, raw as Record<string, unknown>[]) as T[] : raw, [raw, path, changes])
  if (!local) return { ...remote, data }
  return { data, error: s.error, loading: s.status !== 'ready' && s.status !== 'error' }
}

/** Several tables/views at once (dashboards). `data` is keyed by path and set once every path has loaded. */
export function useApiAll(paths: string[]): { data?: Record<string, Row[]>; error?: string; loading: boolean } {
  const local = paths.filter((p) => PLANNING_SOURCES.has(p))
  const remotePaths = paths.filter((p) => !PLANNING_SOURCES.has(p)).join('|')
  const [remote, setRemote] = useState<{ data?: Record<string, Row[]>; error?: string }>({})
  const s = usePlanning(local.length > 0)
  const changes = useDocumentChanges()

  useEffect(() => {
    let live = true
    const list = remotePaths ? remotePaths.split('|') : []
    Promise.all(list.map((p) => fetchRows<Row>(p))).then(
      (rows) => live && setRemote({ data: Object.fromEntries(list.map((p, i) => [p, rows[i]])) }),
      (e: Error) => live && setRemote({ error: e.message }),
    )
    return () => {
      live = false
    }
  }, [remotePaths])

  const localReady = local.length === 0 || s.status === 'ready'
  const error = remote.error ?? (local.length ? s.error : undefined)
  if (error) return { error, loading: false }
  if (!remote.data || !localReady) return { loading: true }
  const all = { ...remote.data, ...Object.fromEntries(local.map((p) => [p, planningRows(s, p) ?? []])) }
  return { data: Object.fromEntries(Object.entries(all).map(([p, rows]) => [p, withChanges(changes, p, rows)])), loading: false }
}
