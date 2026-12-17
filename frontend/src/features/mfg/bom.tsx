import { useMemo, useState } from 'react'
import { ListTree, Rows3, Upload } from 'lucide-react'
import { explodeBom, onHandByItem, topLevelParents, type BomViewLine, type TreeRow } from '@/demo/bom'
import type { Item, StockLine } from '@/demo/mrp'
import { ENTITIES, type FieldDef } from '@/entities'
import { useApi } from '@/lib/api'
import { fmtNum } from '@/lib/format'
import { useOpenSession } from '@/lib/workspace'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/button'
import { DataGrid, RecordLink } from '@/components/ui/data-grid'
import { Card, CardHeader, DataState, Empty, PageHeader } from '@/components/ui/page'
import { Tag } from '@/components/ui/tag'

/** Bills of Material: pick a finished good, see its full structure as an indented tree (or every line flat). */
export function BillsOfMaterial() {
  const bom = useApi<BomViewLine>('v_bom_lines', 'id')
  const items = useApi<Item>('items', 'code')
  const stock = useApi<StockLine>('v_stock', 'id')
  const [picked, setPicked] = useState<string | null>(null)
  const [flat, setFlat] = useState(false)
  const open = useOpenSession()

  const fgs = useMemo(() => topLevelParents(bom.data ?? []), [bom.data])
  const fg = picked && fgs.includes(picked) ? picked : fgs[0]
  const rows = useMemo(() => (fg ? explodeBom(bom.data ?? [], fg) : []), [bom.data, fg])
  const onHand = useMemo(() => onHandByItem(stock.data ?? []), [stock.data])
  const item = (code: string) => items.data?.find((i) => i.code === code)

  const fields: FieldDef<TreeRow>[] = [
    { key: 'level', label: 'Level', type: 'number' },
    { key: 'component_code', label: 'Item no', render: (r) => <TreeCell row={r} /> },
    { key: 'component_description', label: 'Section / desc' },
    { key: 'component_type', label: 'Type', render: (r) => <Tag>{r.component_type}</Tag> },
    { key: 'material', label: 'Parts', render: (r) => r.material && <RecordLink entity="item" id={r.material} text={r.material} /> },
    { key: 'thickness', label: 'Thickness', type: 'number' },
    { key: 'width', label: 'Width', type: 'number' },
    { key: 'length', label: 'Length (mm)', type: 'number' },
    { key: 'qty_per', label: 'Qty', type: 'number' },
    { key: 'total', label: `Pieces per ${fg ?? 'FG'}`, type: 'number' },
    { key: 'landed_per_fg', label: 'Landed per FG', type: 'number' },
    { key: 'wastage', label: 'Wastage', type: 'number' },
    { key: 'net_per_fg', label: 'Net per FG', type: 'number' },
    { key: 'uom', label: 'UoM' },
    { key: 'std_size', label: 'Std size (L × W × T)', render: (r) => r.std_length && [r.std_length, r.std_width ?? '–', r.std_thickness ?? '–'].join(' × ') },
    { key: 'on_hand', label: 'On hand', type: 'number', render: (r) => fmtNum(onHand.get(r.component_code) ?? 0) },
  ]

  const header = (
    <PageHeader
      title="Bills of Material"
      subtitle="Product structures. MRP uses these to work out which components each finished good needs."
      actions={
        <>
          <Button onClick={() => setFlat(!flat)}>{flat ? <><ListTree /> Tree view</> : <><Rows3 /> All lines</>}</Button>
          <Button variant="primary" onClick={() => open('tools.data-import')}><Upload /> Upload BOM</Button>
        </>
      }
    />
  )

  if (bom.error || !bom.data) return <>{header}<DataState loading={bom.loading} error={bom.error} /></>
  if (flat)
    return (
      <>
        {header}
        <Card className="flex max-h-[75vh] flex-col overflow-hidden">
          <DataGrid fields={ENTITIES.bom.fields} rows={bom.data as unknown as Record<string, unknown>[]} rowKey="id" />
        </Card>
      </>
    )
  if (!fg)
    return (
      <>
        {header}
        <Empty icon={ListTree} title="No bills of material yet">
          <p className="m-0">Upload a BOM file in Data Import to see each finished good's structure here.</p>
        </Empty>
      </>
    )

  const top = item(fg)
  return (
    <>
      {header}
      <div className="flex items-start gap-3">
        <Card className="w-60 shrink-0 p-1.5">
          {fgs.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setPicked(code)}
              className={cn('flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left', code === fg ? 'bg-accent-soft' : 'hover:bg-canvas')}
            >
              <b>{code}</b>
              <span className="text-xs text-muted">{item(code)?.description}</span>
            </button>
          ))}
        </Card>
        <Card className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <CardHeader title={`${fg} · ${top?.description ?? ''}`}>
            <Tag tone="ok">Active</Tag>
            <span className="ml-auto"><RecordLink entity="item" id={fg} text="Open item" /></span>
          </CardHeader>
          <div className="flex gap-8 border-b border-line2 px-4 py-2.5">
            <Stat label="Components" value={rows.length} />
            <Stat label="Levels" value={Math.max(0, ...rows.map((r) => r.level))} />
            <Stat label="Own lead time" value={`${top?.lead_time_days ?? '—'} days`} />
            <Stat label="On hand" value={`${fmtNum(onHand.get(fg) ?? 0)} ${top?.uom ?? ''}`} />
          </div>
          <DataGrid fields={fields} rows={rows} rowKey="id" plain />
        </Card>
      </div>
    </>
  )
}

function TreeCell({ row }: { row: TreeRow }) {
  return (
    <span className="text-faint" style={{ paddingLeft: (row.level - 1) * 20 }}>
      {row.level > 1 && '└ '}
      <RecordLink entity="item" id={row.component_code} text={row.component_code} />
    </span>
  )
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <div className="text-xs text-faint">{label}</div>
      <b className="text-[15px]">{value}</b>
    </div>
  )
}
