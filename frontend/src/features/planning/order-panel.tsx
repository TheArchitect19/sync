import { CircleCheck, Info, Layers, TriangleAlert, X } from 'lucide-react'
import type { Demand, Item, PlannedOrder } from '@/demo/mrp'
import { fmtDate, fmtNum } from '@/lib/format'
import { Button, IconButton } from '@/components/ui/button'
import { OrderStatus } from './parts'
import { HowBought, PartLines } from './why-parts'

const aside = 'hidden w-[340px] shrink-0 flex-col gap-2.5 overflow-auto rounded-xl border border-line bg-surface p-4 xl:flex'
const heading = 'mt-2 text-[11px] font-semibold uppercase tracking-wider text-faint'

/** Side panel: why the order exists, its timeline and what it is for. */
export function OrderPanel({ order, orders, demand, items, onRelease, onClose, onOpenBom }: {
  order?: PlannedOrder
  orders: PlannedOrder[]
  demand: Demand[]
  items: Item[]
  onRelease: (id: string) => void
  onClose: () => void
  onOpenBom: () => void
}) {
  if (!order)
    return (
      <aside className={`${aside} items-center justify-center text-center text-faint`}>
        <Info className="size-7" />
        <b className="text-ink">Why was this planned?</b>
        <p className="m-0">Select a line to see the calculation, the timeline and what the order is for.</p>
      </aside>
    )

  // Pegging chain: this order -> parent planned orders -> customer demand (a purchase serves several orders: follow the first)
  const chain: string[] = []
  if (order.kind === 'Purchase') chain.push(`Material for ${order.peg}`)
  for (let peg: string | undefined = order.peg.split(', ')[0]; peg; ) {
    const parent = orders.find((o) => o.id === peg)
    if (parent) {
      chain.push(`${parent.id} · make ${parent.item_code} × ${fmtNum(parent.qty)}`)
      peg = parent.peg
    } else {
      const d = demand.find((x) => x.id === peg)
      chain.push(d ? `${d.id} · ${d.customer_name} needs ${d.item_code} × ${fmtNum(d.qty)} by ${fmtDate(d.due_date)}` : peg)
      peg = undefined
    }
  }
  const late = order.status === 'Planned' && !!order.exception
  const verb = order.operation === 'Cutting' ? 'cut' : order.kind === 'Production' ? 'produce' : 'buy'

  return (
    <aside className={aside}>
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <small className="text-faint">
            {order.id} · Planned {order.kind.toLowerCase()}
          </small>
          <h3 className="my-0.5 text-base font-semibold">{order.description}</h3>
          <span className="font-mono text-xs text-muted">{order.item_code}</span>
        </div>
        <IconButton title="Close" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      <div>
        <OrderStatus order={order} />
      </div>

      <div className={heading}>Why this order?</div>
      <div className="overflow-hidden rounded-lg border border-line2">
        <Row label="Required" value={`${fmtNum(order.gross)} ${order.uom}`} />
        <Row label="Taken from stock" value={`− ${fmtNum(order.from_stock)}`} />
        <div className="flex justify-between bg-accent-soft px-3 py-2 font-semibold text-accent">
          <span>To {verb}</span>
          <span>
            {fmtNum(order.qty)} {order.uom}
          </span>
        </div>
      </div>
      {order.kind === 'Production' ? (
        <>
          <div className={heading}>{order.operation === 'Cutting' ? `Parts cut from ${order.item_code} (Actual)` : 'Parts and sub-assemblies used'}</div>
          <PartLines order={order} />
          {order.std_count !== undefined && <Row label="Whole sheets / bars to cut from" value={fmtNum(order.std_count)} />}
        </>
      ) : (
        <>
          <div className={heading}>What the supplier is asked for</div>
          <HowBought order={order} material={items.find((i) => i.code === order.item_code)} />
        </>
      )}

      <div className={heading}>Timeline</div>
      <div className="flex items-center gap-2">
        <div>
          <small className="block text-faint">{order.kind === 'Production' ? 'Start' : 'Order by'}</small>
          <b className={late ? 'text-bad' : ''}>{fmtDate(order.start_date)}</b>
        </div>
        <div className="grid h-6 flex-1 place-items-center rounded-md bg-[repeating-linear-gradient(90deg,var(--color-accent-soft)_0_8px,#dde6ff_8px_16px)] text-[11px] font-semibold text-accent">
          {order.lead_time_days} days lead time
        </div>
        <div>
          <small className="block text-faint">Needed by</small>
          <b>{fmtDate(order.due_date)}</b>
        </div>
      </div>
      {late && (
        <div className="flex items-center gap-2 rounded-lg bg-bad-soft px-3 py-2 text-bad">
          <TriangleAlert className="size-4 shrink-0" /> {order.exception}. Expedite the supplier or move the due date.
        </div>
      )}

      <div className={heading}>What it is for</div>
      <ol className="m-0 pl-5 text-muted">
        {chain.map((c) => (
          <li key={c} className="my-1">
            {c}
          </li>
        ))}
      </ol>

      <div className="mt-auto flex flex-wrap gap-2 pt-2">
        {order.status === 'Planned' ? (
          <Button variant="primary" onClick={() => onRelease(order.id)}>
            <CircleCheck /> Release {order.kind.toLowerCase()} order
          </Button>
        ) : (
          <span className="text-ok">Released as {order.order_no}</span>
        )}
        <Button onClick={onOpenBom}>
          <Layers /> View BOM
        </Button>
      </div>
    </aside>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-line2 px-3 py-2">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}
