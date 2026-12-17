import { Factory, ShoppingCart, TriangleAlert, CircleCheck } from 'lucide-react'
import type { PlannedOrder } from '@/demo/mrp'
import { RecordLink } from '@/components/ui/data-grid'
import { fmtNum } from '@/lib/format'
import { Tag } from '@/components/ui/tag'

export function KindTag({ kind }: { kind: PlannedOrder['kind'] }) {
  return kind === 'Production' ? (
    <Tag>
      <Factory className="size-3" /> Make
    </Tag>
  ) : (
    <Tag>
      <ShoppingCart className="size-3" /> Buy
    </Tag>
  )
}

export function OrderStatus({ order }: { order: PlannedOrder }) {
  if (order.status !== 'Planned')
    return (
      <span className="inline-flex items-center gap-2">
        <Tag tone="ok">
          <CircleCheck className="size-3" /> {order.status}
        </Tag>
        <span className="font-mono text-[11.5px] text-faint">{order.order_no}</span>
      </span>
    )
  if (order.exception)
    return (
      <Tag tone="bad">
        <TriangleAlert className="size-3" /> Late start
      </Tag>
    )
  return <Tag tone="info">Planned</Tag>
}

/** What a planned purchase buys: "9 × 4000×1500 + 1 × 4000×874 cut". */
export function buyText(o: PlannedOrder) {
  return (o.buy ?? []).map((p) => `${fmtNum(p.count)} × ${[p.length, p.width].filter(Boolean).map(fmtNum).join('×')}${p.cut ? ' cut' : ''}`).join(' + ')
}

export function ItemCell({ code, description }: { code: string; description: string }) {
  return (
    <span className="flex items-baseline gap-2">
      <b><RecordLink entity="item" id={code} text={code} /></b>
      <span className="text-muted">{description}</span>
    </span>
  )
}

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
