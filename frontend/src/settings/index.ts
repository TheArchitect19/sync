import { SESSIONS } from '@/lib/registry'

// Settings sessions drawn by SettingsSession (root CLAUDE.md §4): groups of fields.
// `readOnly` fields describe how the demo engine works today; they become editable when the rule does.
export type SettingValue = string | number | boolean

export interface SettingField {
  key: string
  label: string
  type: 'text' | 'number' | 'select' | 'toggle'
  default: SettingValue
  options?: () => { value: string; label: string }[]
  hint?: string
  readOnly?: boolean
}

export interface SettingsDef {
  subtitle: string
  groups: { title: string; fields: SettingField[] }[]
}

const opts = (...values: string[]) => () => values.map((v) => ({ value: v, label: v }))
const builtSessions = () => [...SESSIONS.values()].filter((s) => s.type !== 'placeholder').map((s) => ({ value: s.id, label: s.title }))

export const SETTINGS: Record<string, SettingsDef> = {
  'planning.planning-parameters': {
    subtitle: 'How MRP turns demand into planned orders. Fixed rules show the current demo behaviour.',
    groups: [
      {
        title: 'Order sizing',
        fields: [
          { key: 'lotSizing', label: 'Lot sizing', type: 'select', default: 'Lot-for-lot', options: opts('Lot-for-lot'), readOnly: true, hint: 'Order exactly the net requirement. Other methods come later.' },
          { key: 'safetyStock', label: 'Use safety stock', type: 'toggle', default: false, readOnly: true, hint: 'Added as an item planning parameter in a later phase.' },
          { key: 'minOrderQty', label: 'Use minimum order quantity', type: 'toggle', default: false, readOnly: true, hint: 'Added as an item planning parameter in a later phase.' },
        ],
      },
      {
        title: 'Supply and dates',
        fields: [
          { key: 'releasedAsSupply', label: 'Released orders count as supply', type: 'toggle', default: true, readOnly: true, hint: 'A re-run replaces only unreleased planned orders.' },
          { key: 'planningDate', label: 'Planning date', type: 'text', default: 'Today', readOnly: true, hint: 'Orders that should have started before this date become exceptions.' },
          { key: 'leadTimeDays', label: 'Lead times count', type: 'select', default: 'Calendar days', options: opts('Calendar days'), readOnly: true, hint: 'Working calendars come with Common › Calendars.' },
        ],
      },
    ],
  },
  'options.preferences': {
    subtitle: 'Your personal settings, saved in this browser.',
    groups: [
      {
        title: 'Start',
        fields: [
          { key: 'startSession', label: 'Start session', type: 'select', default: 'planning.planning-cockpit', options: builtSessions, hint: 'Opens when you go to the home page.' },
        ],
      },
      {
        title: 'Formats',
        fields: [
          { key: 'language', label: 'Language', type: 'select', default: 'English', options: opts('English'), readOnly: true },
          { key: 'dateFormat', label: 'Date format', type: 'select', default: 'dd-Mon-yyyy', options: opts('dd-Mon-yyyy'), readOnly: true, hint: 'For example 15-Jan-2027.' },
          { key: 'numberFormat', label: 'Number format', type: 'select', default: 'Indian (1,00,000)', options: opts('Indian (1,00,000)'), readOnly: true },
        ],
      },
    ],
  },
}
