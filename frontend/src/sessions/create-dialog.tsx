import { useState, type FormEvent } from 'react'
import type { CreateForm } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'

const input = 'h-8 w-full rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none'

/** Add-a-record dialog: the fields come from the API's form; the API checks and saves. */
export function CreateDialog({ form, onClose, onCreated }: { form: CreateForm; onClose: () => void; onCreated: (key: string) => void }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(form.fields.map((f) => [f.key, f.value ?? (f.type === 'select' && f.options?.length === 1 ? f.options[0].value : '')])),
  )
  const [error, setError] = useState('')

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    try {
      const key = form.create(values)
      toast(`${key} added. Re-run MRP to plan it.`)
      onCreated(key)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <Dialog
      title={form.title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => submit()}>{form.save}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {form.fields.map((f) => (
          <label key={f.key} className="grid gap-1 text-xs font-medium text-muted">
            {f.label}
            {f.type === 'select' ? (
              <select className={input} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                <option value="">Choose…</option>
                {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input
                className={input}
                type={f.type}
                min={f.type === 'number' ? 0 : undefined}
                list={f.suggest ? `${f.key}-list` : undefined}
                value={values[f.key]}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
              />
            )}
            {f.suggest && <datalist id={`${f.key}-list`}>{f.suggest.map((s) => <option key={s} value={s} />)}</datalist>}
          </label>
        ))}
        {error && <p className="m-0 rounded-lg bg-bad-soft px-3 py-2 text-bad sm:col-span-2">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}
