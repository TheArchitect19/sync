import type { ComponentType } from 'react'
import { Cockpit } from './planning/cockpit'
import { MrpRun } from './planning/mrp-run'
import { PlannedOrders } from './planning/planned-orders'
import { DataImport } from './tools/data-import'
import { BillsOfMaterial } from './mfg/bom'

/** Sessions with their own page (type 'custom' in src/modules). */
export const CUSTOM_SESSIONS: Record<string, ComponentType> = {
  'home.dashboard': Cockpit,
  'planning.mrp-run': MrpRun,
  'planning.planned-orders': PlannedOrders,
  'admin.data-import': DataImport,
  'master.bills-of-material': BillsOfMaterial,
}
