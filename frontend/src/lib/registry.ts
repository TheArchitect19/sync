import { MODULES } from '@/modules'
import { FULL_ERP_MODULES } from '@/modules/full-erp'
import type { ModuleDef, SessionDef } from '@/modules/define'

/** Every session in the menu, by id. Router, menu, tabs and command palette all read this. */
export const SESSIONS = new Map<string, SessionDef>(
  MODULES.flatMap((m) => m.groups.flatMap((g) => g.sessions)).map((s) => [s.id, s]),
)

export const moduleOf = (s: SessionDef): ModuleDef => MODULES.find((m) => m.id === s.module)!

export const HOME = 'home.dashboard'

/** The list session that shows an entity; its record tabs open under it. */
export const listSessionOf = (entity: string) => [...SESSIONS.values()].find((s) => s.type === 'list' && s.entity === entity)

const ALL_LIST_ENTITIES = new Set(FULL_ERP_MODULES.flatMap((m) => m.groups.flatMap((g) => g.sessions.flatMap((s) => (s.type === 'list' && s.entity ? [s.entity] : [])))))

/** An entity whose list session is not in the menu (full-erp.ts only): its detail tabs are hidden too. */
export const isHiddenEntity = (entity: string) => ALL_LIST_ENTITIES.has(entity) && !listSessionOf(entity)
