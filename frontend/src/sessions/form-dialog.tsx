import { useState, type FormEvent } from 'react'
import type { CreateForm } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'

const input = 'h-8 w-full rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink focus:border-accent focus:outline-none'

/** A form from the API (new record, or the input of an action): the fields come from the API, which checks and saves. */
export function FormDialog({ form, onClose, onDone }: { form: CreateForm; onClose: () => void; onDone: (key: string) => void }) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(form.fields.map((f) => [f.key, f.value ?? (f.type === 'select' && f.options?.length === 1 ? f.options[0].value : '')])),
  )
  const [error, setError] = useState('')
  const put = (key: string, value: string) => setValues({ ...values, [key]: value })

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    try {
      const key = form.create(values)
      toast(form.done ? form.done(key) : `${key} added. Re-run MRP to plan it.`)
      onDone(key)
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
      {form.intro && <p className="m-0 mb-3 text-muted">{form.intro}</p>}
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {form.fields.map((f) =>
          f.type === 'checkbox' ? (
            <label key={f.key} className="flex items-start gap-2.5 rounded-lg border border-line px-3 py-2.5 sm:col-span-2">
              <input type="checkbox" className="mt-0.5 size-4 accent-accent" checked={values[f.key] === 'yes'} onChange={(e) => put(f.key, e.target.checked ? 'yes' : '')} />
              <span>
                <span className="font-medium">{f.label}</span>
                {f.hint && <span className="block text-xs text-faint">{f.hint}</span>}
              </span>
            </label>
          ) : (
            <label key={f.key} className="grid gap-1 text-xs font-medium text-muted">
              {f.label}
              {f.type === 'select' ? (
                <select className={input} value={values[f.key]} onChange={(e) => put(f.key, e.target.value)}>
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
                  onChange={(e) => put(f.key, e.target.value)}
                />
              )}
              {f.hint && <span className="font-normal text-faint">{f.hint}</span>}
              {f.suggest && <datalist id={`${f.key}-list`}>{f.suggest.map((s) => <option key={s} value={s} />)}</datalist>}
            </label>
          ),
        )}
        {error && <p className="m-0 rounded-lg bg-bad-soft px-3 py-2 text-bad sm:col-span-2">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}
