import { Factory, Scissors, ShoppingCart, TriangleAlert, CircleCheck } from 'lucide-react'
import type { PlannedOrder } from '@/demo/mrp'
import { RecordLink } from '@/components/ui/data-grid'
import { fmtNum } from '@/lib/format'
import { Tag } from '@/components/ui/tag'

export function KindTag({ order }: { order: PlannedOrder }) {
  if (order.operation === 'Cutting')
    return (
      <Tag>
        <Scissors className="size-3" /> Cut
      </Tag>
    )
  return order.kind === 'Production' ? (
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
        <Tag tone={order.status === 'Awaiting approval' ? 'warn' : 'ok'}>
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

/** What a planned purchase buys: "14 × 3000×1250". */
export function buyText(o: PlannedOrder) {
  return (o.buy ?? []).map((p) => `${fmtNum(p.count)} × ${[p.length, p.width].filter(Boolean).map(fmtNum).join('×')}`).join(' + ')
}

export function ItemCell({ code, description }: { code: string; description: string }) {
  return (
    <span className="flex items-baseline gap-2">
      <b><RecordLink entity="item" id={code} text={code} /></b>
      <span className="text-muted">{description}</span>
    </span>
  )
}

