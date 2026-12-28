import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'

// Building blocks every module dashboard shares (root CLAUDE.md §3.6): process strip, KPI tile, attention line.

export interface Step {
  title: string
  meta: string
  done: boolean
  onClick: () => void
}

/** Numbered steps; the first one not done is marked NEXT STEP. */
export function StepStrip({ steps }: { steps: Step[] }) {
  const next = steps.findIndex((s) => !s.done)
  return (
    <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
      {steps.map((step, i) => {
        const state = step.done ? 'done' : i === next ? 'next' : 'todo'
        return (
          <button
            key={step.title}
            onClick={step.onClick}
            className={cn(
              'relative flex flex-col gap-1 rounded-xl border bg-surface p-3.5 text-left hover:border-[#c5cde0]',
              state === 'next' ? 'border-accent ring-3 ring-accent-soft' : 'border-line',
            )}
          >
            {state === 'next' && <em className="absolute right-3 top-3.5 text-[11px] font-bold not-italic text-accent">NEXT STEP</em>}
            <span
              className={cn(
                'mb-1.5 grid size-6 place-items-center rounded-full text-xs font-bold',
                state === 'done' ? 'bg-ok-soft text-ok' : state === 'next' ? 'bg-accent text-white' : 'bg-canvas text-muted',
              )}
            >
              {state === 'done' ? '✓' : i + 1}
            </span>
            <b className="text-sm">{step.title}</b>
            <span className="text-xs text-muted">{step.meta}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Kpi({ icon: Icon, label, value, tone, onClick }: { icon: LucideIcon; label: string; value: number | string; tone?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-xl border border-line bg-surface px-4 py-3 text-left hover:border-[#c5cde0]">
      <span className="flex items-center gap-1.5 text-xs text-muted">
        <Icon className="size-4" /> {label}
      </span>
      <b className={cn('mt-1 block text-[26px] font-semibold tracking-tight', tone)}>{value}</b>
    </button>
  )
}

export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="mb-4 grid grid-cols-2 gap-2.5 xl:grid-cols-4">{children}</div>
}

/** One row in "Needs your attention" / "Recent activity". */
export function AttentionLine({ icon, action, children }: { icon: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 border-b border-line2 px-4 py-2 last:border-0">
      {icon}
      <span className="flex-1">{children}</span>
      {action}
    </li>
  )
}
