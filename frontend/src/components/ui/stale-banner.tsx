import { TriangleAlert } from 'lucide-react'

/** Out-of-date banner (root CLAUDE.md §3.4): MRP inputs changed after the last run. `why` null shows nothing. */
export function StaleBanner({ why, onRun }: { why: string | null; onRun: () => void }) {
  if (!why) return null
  return (
    <div className="mb-3 flex items-center gap-2 rounded-xl bg-warn-soft px-3 py-2 text-warn">
      <TriangleAlert className="size-4" />
      Inputs changed since the last MRP run ({why}). Results may be out of date.
      <button onClick={onRun} className="ml-auto rounded-lg border border-line bg-surface px-2.5 py-1 font-medium text-ink">
        Re-run MRP
      </button>
    </div>
  )
}
