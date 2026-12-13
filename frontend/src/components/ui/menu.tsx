import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from './button'

export interface MenuItem {
  label: string
  hint?: string
  onSelect: () => void
}

/** A button with a drop-down list (`Actions ▾`, `Related ▾`). Closes on pick, outside click or Esc. */
export function Menu({ label, items }: { label: ReactNode; items: MenuItem[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <Button onClick={() => setOpen(!open)} disabled={items.length === 0}>
        {label} <ChevronDown />
      </Button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 min-w-56 rounded-lg border border-line bg-surface py-1 shadow-lg">
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              onClick={() => { setOpen(false); it.onSelect() }}
              className="flex w-full items-baseline gap-3 px-3 py-1.5 text-left hover:bg-accent-soft"
            >
              {it.label}
              {it.hint && <span className="ml-auto text-xs text-faint">{it.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
