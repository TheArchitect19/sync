import type { ReactNode } from 'react'
import { DatabaseZap, Loader2, TriangleAlert, type LucideIcon } from 'lucide-react'
import { NOT_CONFIGURED } from '@/lib/db'
import { cn } from '@/lib/cn'

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end gap-3">
      <div>
        <h1 className="m-0 text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="ml-auto flex gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-xl border border-line bg-surface', className)}>{children}</div>
}

export function CardHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-line2 px-4 py-2.5">
      <h3 className="m-0 text-[15px] font-semibold">{title}</h3>
      {children}
    </div>
  )
}

/** Centered message for empty, loading and error states. Always says what to do next. */
export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center text-muted">
      <Icon className="size-7 text-faint" />
      <h2 className="m-0 text-[15px] font-semibold text-ink">{title}</h2>
      {children}
    </div>
  )
}

/** Loading / not connected / failed. Renders nothing once data is ready. */
export function DataState({ loading, error }: { loading: boolean; error?: string }) {
  if (error === NOT_CONFIGURED)
    return (
      <Empty icon={DatabaseZap} title="Demo data is not connected yet">
        <p className="m-0 max-w-md">
          Put the database connection string in <b>SYNCONE_DATABASE_URL</b> in <code>frontend/.env.local</code>, run{' '}
          <code>pnpm db:setup</code> once to create the demo tables, then restart <code>pnpm dev</code>.
        </p>
      </Empty>
    )
  if (error)
    return (
      <Empty icon={TriangleAlert} title="Could not load data">
        <p className="m-0">{error}</p>
      </Empty>
    )
  if (loading) return <Empty icon={Loader2} title="Loading…" />
  return null
}
