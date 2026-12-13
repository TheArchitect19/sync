import { useSyncExternalStore } from 'react'

// Saved settings values per settings session. No backend yet, so they live in this browser
// (the real API stores them later; only this file changes). Missing values fall back to the config default.
type Values = Record<string, Record<string, string | number | boolean>>

const KEY = 'syncone.settings'
let state: Values = load()
const listeners = new Set<() => void>()

function load(): Values {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Values
  } catch {
    return {}
  }
}

export function saveSettings(sessionId: string, values: Record<string, string | number | boolean>) {
  state = { ...state, [sessionId]: values }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // storage unavailable: kept for this visit only
  }
  listeners.forEach((l) => l())
}

const NONE = {}
export const savedSettings = (sessionId: string): Record<string, string | number | boolean> => state[sessionId] ?? NONE

export function useSavedSettings(sessionId: string) {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => savedSettings(sessionId),
  )
}
