import type { LucideIcon } from 'lucide-react'

// custom = its own page in src/features; dashboard / settings = config in src/dashboards / src/settings
export type SessionType = 'list' | 'dashboard' | 'settings' | 'custom' | 'placeholder'

export interface SessionDef {
  id: string // '<module>.<slug>', e.g. 'planning.customer-demand'
  title: string
  type: SessionType
  entity?: string // list: entity id from src/entities
  phase: number // build phase (root CLAUDE.md §8)
  module: string
  group: string
}

export interface ModuleDef {
  id: string
  title: string
  icon: LucideIcon
  groups: { title: string; sessions: SessionDef[] }[]
}

/** 'Title' = placeholder in the module's phase; ['Title', { … }] overrides type / entity / phase. */
type SessionSpec = string | [string, Partial<Pick<SessionDef, 'type' | 'entity' | 'phase'>>]

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function defineModule(
  id: string,
  title: string,
  icon: LucideIcon,
  phase: number,
  groups: Record<string, SessionSpec[]>,
): ModuleDef {
  return {
    id,
    title,
    icon,
    groups: Object.entries(groups).map(([group, specs]) => ({
      title: group,
      sessions: specs.map((spec) => {
        const [t, o] = typeof spec === 'string' ? [spec, {}] : spec
        return { id: `${id}.${slug(t)}`, title: t, type: o.type ?? 'placeholder', entity: o.entity, phase: o.phase ?? phase, module: id, group }
      }),
    })),
  }
}

/** A session that already shows live data from an entity. */
export const list = (entity: string, phase = 3) => ({ type: 'list' as const, entity, phase })

/** A session with its own page (registered in src/features/index.ts). */
export const custom = { type: 'custom' as const, phase: 3 }

/** A module dashboard drawn from config (src/dashboards). */
export const dashboard = (phase = 3) => ({ type: 'dashboard' as const, phase })

/** A grouped settings form drawn from config (src/settings). */
export const settings = (phase = 3) => ({ type: 'settings' as const, phase })
