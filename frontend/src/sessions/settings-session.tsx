import { useState } from 'react'
import { Save } from 'lucide-react'
import { SETTINGS, type SettingField, type SettingValue } from '@/settings'
import { saveSettings, useSavedSettings } from '@/lib/settings'
import type { SessionDef } from '@/modules/define'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, PageHeader } from '@/components/ui/page'
import { Tag } from '@/components/ui/tag'
import { toast } from '@/components/ui/toast'

/** Generic settings form: groups of fields from src/settings, saved with one button. */
export function SettingsSession({ session }: { session: SessionDef }) {
  const def = SETTINGS[session.id]
  const saved = useSavedSettings(session.id)
  const fields = def.groups.flatMap((g) => g.fields)
  const current = Object.fromEntries(fields.map((f) => [f.key, saved[f.key] ?? f.default]))
  const [draft, setDraft] = useState<Record<string, SettingValue>>({})
  const values = { ...current, ...draft }
  const changed = Object.keys(draft).some((k) => draft[k] !== current[k])

  const save = () => {
    saveSettings(session.id, Object.fromEntries(fields.filter((f) => !f.readOnly).map((f) => [f.key, values[f.key]])))
    setDraft({})
    toast(`${session.title} saved.`)
  }

  return (
    <>
      <PageHeader
        title={session.title}
        subtitle={def.subtitle}
        actions={
          <>
            <Button onClick={() => setDraft({})} disabled={!changed}>Discard changes</Button>
            <Button variant="primary" onClick={save} disabled={!changed}><Save /> Save</Button>
          </>
        }
      />
      <div className="flex max-w-3xl flex-col gap-4">
        {def.groups.map((g) => (
          <Card key={g.title}>
            <CardHeader title={g.title} />
            {g.fields.map((f) => (
              <label key={f.key} className="flex items-center gap-4 border-b border-line2 px-4 py-2.5 last:border-0">
                <span className="flex-1">
                  <span className="flex items-center gap-2 font-medium">
                    {f.label} {f.readOnly && <Tag>Fixed</Tag>}
                  </span>
                  {f.hint && <span className="mt-0.5 block text-xs text-muted">{f.hint}</span>}
                </span>
                <Control field={f} value={values[f.key]} onChange={(v) => setDraft({ ...draft, [f.key]: v })} />
              </label>
            ))}
          </Card>
        ))}
      </div>
    </>
  )
}

function Control({ field: f, value, onChange }: { field: SettingField; value: SettingValue; onChange: (v: SettingValue) => void }) {
  const box = 'h-8 w-64 rounded-lg border border-line bg-surface px-2.5 outline-none focus:border-accent disabled:bg-canvas disabled:text-muted'
  if (f.type === 'toggle')
    return <input type="checkbox" className="size-4 accent-accent" checked={!!value} disabled={f.readOnly} onChange={(e) => onChange(e.target.checked)} />
  if (f.type === 'select')
    return (
      <select className={box} value={String(value)} disabled={f.readOnly} onChange={(e) => onChange(e.target.value)}>
        {f.options?.().map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )
  return (
    <input
      className={box}
      type={f.type === 'number' ? 'number' : 'text'}
      value={String(value)}
      disabled={f.readOnly}
      onChange={(e) => onChange(f.type === 'number' ? Number(e.target.value) : e.target.value)}
    />
  )
}
