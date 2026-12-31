import { cn } from '@/lib/cn'

export interface ChipDef {
  id: string
  label: string
  count: number
  bad?: boolean // red count when above 0 (exceptions)
}

/** Quick-filter chips with counts (root CLAUDE.md §3.4): `All 13`, `Make 4`, `Exceptions 1`. */
export function Chips({ chips, value, onChange }: { chips: ChipDef[]; value: string; onChange: (id: string) => void }) {
  return (
    <>
      {chips.map((c) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onChange(c.id)}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium',
            value === c.id ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-muted',
          )}
        >
          {c.label}
          <b className={cn('rounded-full px-1.5', value === c.id ? 'bg-white/20' : c.bad && c.count ? 'bg-bad-soft text-bad' : 'bg-canvas text-ink')}>{c.count}</b>
        </button>
      ))}
    </>
  )
}
