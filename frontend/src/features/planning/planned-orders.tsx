import { useState } from 'react'
import { CircleCheck, ListChecks, Play, RefreshCw } from 'lucide-react'
import type { FieldDef } from '@/entities'
import type { PlannedOrder } from '@/demo/mrp'
import { planning, usePlanning } from '@/demo/planning'
import { fmtDate, fmtNum } from '@/lib/format'
import { useOpenSession } from '@/lib/workspace'
import { Button } from '@/components/ui/button'
import { DataGrid } from '@/components/ui/data-grid'
import { DataState, Empty, PageHeader } from '@/components/ui/page'
import { toast } from '@/components/ui/toast'
import { SearchBox } from '@/sessions/list-session'
import { cn } from '@/lib/cn'
import { ItemCell, KindTag, OrderStatus, StaleBanner, buyText } from './parts'
import { OrderPanel } from './order-panel'

type Chip = 'all' | 'Production' | 'Purchase' | 'exceptions' | 'released'
const CHIPS: [Chip, string][] = [['all', 'All'], ['Production', 'Make'], ['Purchase', 'Buy'], ['exceptions', 'Exceptions'], ['released', 'Released']]

const matches = (o: PlannedOrder, chip: Chip) =>
  chip === 'all' ||
  (chip === 'released' ? o.status !== 'Planned' : o.status === 'Planned' && (chip === 'exceptions' ? !!o.exception : o.kind === chip))

/** Planned Orders: quick filters, bulk or one-click release, and a "why?" side panel. */
export function PlannedOrders() {
  const s = usePlanning()
  const open = useOpenSession()
  const [chip, setChip] = useState<Chip>('all')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [focus, setFocus] = useState<string | null>(null)

  const release = (ids: string[]) => {
    const n = planning.release(ids)
    setSelected(new Set())
    toast(`Released ${n.Production} production and ${n.Purchase} purchase order(s), one per supplier${n.Waiting ? `; ${n.Waiting} wait for approval (Approval Requests)` : ''}. See Production / Purchase Orders.`)
  }

  const fields: FieldDef<PlannedOrder>[] = [
    { key: 'id', label: 'Planned order' },
    { key: 'item_code', label: 'Item', render: (o) => <ItemCell code={o.item_code} description={o.description} /> },
    { key: 'kind', label: 'Type', render: (o) => <KindTag order={o} /> },
    { key: 'level', label: 'Level', type: 'number', render: (o) => (o.kind === 'Production' ? o.level : '') },
    { key: 'gross', label: 'Required', type: 'number' },
    { key: 'from_stock', label: 'From stock', type: 'number', render: (o) => (o.from_stock ? `−${fmtNum(o.from_stock)}` : '0') },
    { key: 'qty', label: 'To make / buy', type: 'number', render: (o) => <><b>{fmtNum(o.qty)}</b> <span className="text-[11px] text-faint">{o.uom}</span></> },
    { key: 'buy', label: 'Sheets / bars (mm)', render: (o) => (o.std_count ? `${fmtNum(o.std_count)} to cut from` : buyText(o)) },
    { key: 'supplier_name', label: 'Supplier' },
    { key: 'start_date', label: 'Order / start by', type: 'date', render: (o) => <span className={cn(o.exception && o.status === 'Planned' && 'font-semibold text-bad')}>{fmtDate(o.start_date)}</span> },
    { key: 'due_date', label: 'Needed by', type: 'date' },
    { key: 'peg', label: 'For' },
    { key: 'status', label: 'Status', render: (o) => <OrderStatus order={o} /> },
    {
      key: 'action', label: '', filter: false,
      render: (o) => o.status === 'Planned' && (
        <Button className="h-6 px-2 text-xs" onClick={(e) => { e.stopPropagation(); release([o.id]) }}>Release</Button>
      ),
    },
  ]

  if (s.status !== 'ready') return <DataState loading={s.status !== 'error'} error={s.error} />
  if (!s.orders.length)
    return (
      <>
        <PageHeader title="Planned Orders" subtitle="Suggestions created by MRP" />
        <div className="rounded-xl border border-line bg-surface">
          <Empty icon={ListChecks} title="No planned orders yet">
            <p className="m-0">Run MRP to turn your demand into production and purchase suggestions.</p>
            <Button variant="primary" onClick={() => open('planning.mrp-run')}><Play /> Run MRP now</Button>
          </Empty>
        </div>
      </>
    )

  const needle = q.trim().toLowerCase()
  const rows = s.orders.filter((o) => matches(o, chip) && `${o.id} ${o.item_code} ${o.description} ${o.peg}`.toLowerCase().includes(needle))
  const last = s.runs[0]

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Planned Orders"
        subtitle={`${last.id} · ${last.at} · Plan MAIN · Plates by sheet layout, tubes by nesting`}
        actions={<Button onClick={() => open('planning.mrp-run')}><RefreshCw /> Re-run MRP</Button>}
      />
      <StaleBanner why={s.stale} onRun={() => open('planning.mrp-run')} />
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface">
          {selected.size > 0 ? (
            <div className="flex min-h-12 items-center gap-2 border-b border-[#d4defc] bg-accent-soft px-3 py-2">
              <b className="mr-1.5 text-accent">{selected.size} selected</b>
              <Button variant="primary" onClick={() => release([...selected])}><CircleCheck /> Release {selected.size}</Button>
              <Button onClick={() => toast('Reschedule: coming in a later phase')}>Reschedule</Button>
              <Button variant="ghost" onClick={() => setSelected(new Set())}>Clear selection</Button>
            </div>
          ) : (
            <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-line2 px-3 py-2">
              <SearchBox value={q} onChange={setQ} placeholder="Search order, item, description, demand…" />
              {CHIPS.map(([id, label]) => {
                const n = s.orders.filter((o) => matches(o, id)).length
                return (
                  <button
                    key={id}
                    onClick={() => setChip(id)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium',
                      chip === id ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-muted',
                    )}
                  >
                    {label}
                    <b className={cn('rounded-full px-1.5', chip === id ? 'bg-white/20' : id === 'exceptions' && n ? 'bg-bad-soft text-bad' : 'bg-canvas text-ink')}>{n}</b>
                  </button>
                )
              })}
              <span className="ml-auto text-xs text-faint">Tick rows to release several at once</span>
            </div>
          )}
          <DataGrid
            fields={fields}
            rows={rows}
            rowKey="id"
            selection={{ selected, onChange: setSelected, canSelect: (o) => o.status === 'Planned' }}
            focused={focus}
            onRowClick={(o) => setFocus(o.id)}
            dim={(o) => o.status !== 'Planned'}
          />
        </div>
        <OrderPanel
          order={s.orders.find((o) => o.id === focus)}
          orders={s.orders}
          demand={s.demand}
          items={s.items}
          onRelease={(id) => release([id])}
          onClose={() => setFocus(null)}
          onOpenBom={() => open('master.bills-of-material')}
        />
      </div>
    </div>
  )
}
