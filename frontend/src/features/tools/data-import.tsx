import { useState } from 'react'
import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { read, utils, writeFile } from 'xlsx'
import { FORMATS, checkBom, checkDemand, checkStock, sheetRows, type Checked, type ImportKind, type Raw } from '@/demo/import'
import { planning, usePlanning } from '@/demo/planning'
import { explodeBom, topLevelParents } from '@/demo/bom'
import type { BomLine, Demand, Item, StockLine } from '@/demo/mrp'
import { useOpenSession } from '@/lib/workspace'
import { Button } from '@/components/ui/button'
import { Tag } from '@/components/ui/tag'
import { DataState, PageHeader } from '@/components/ui/page'
import { toast } from '@/components/ui/toast'
import { cn } from '@/lib/cn'

type Loaded = { name: string; rows: Checked<unknown>[] }
type Inputs = { items: Item[]; bom: BomLine[]; stock: StockLine[]; demand: Demand[] }

const TARGET: Record<ImportKind, string> = { bom: 'mfg.bills-of-material', demand: 'planning.customer-demand', stock: 'wh.stock-on-hand' }

function check(kind: ImportKind, raw: Raw[], s: Inputs): Checked<unknown>[] {
  return kind === 'bom' ? checkBom(raw, s) : kind === 'demand' ? checkDemand(raw, s) : checkStock(raw, s)
}

/** Current data in the upload format, so the template doubles as a working sample. */
function templateRows(kind: ImportKind, s: Inputs): (string | number)[][] {
  const itemOf = new Map(s.items.map((i) => [i.code, i]))
  if (kind === 'demand') return s.demand.map((d) => [d.id, d.customer_name, d.item_code, d.qty, d.due_date])
  if (kind === 'stock') return s.stock.map((x) => [x.item_code, x.warehouse, x.on_hand])
  const blank = (v: unknown) => (v === null || v === undefined ? '' : (v as string | number))
  return topLevelParents(s.bom).flatMap((fg) => {
    const top = itemOf.get(fg)
    const head = [fg, top?.description ?? '']
    return [
      [...head, 0, '', '', '', '', '', '', '', '', '', '', '', '', '', top?.lead_time_days ?? ''],
      ...explodeBom(s.bom, fg).map((l) => {
        const m = l.material ? itemOf.get(l.material) : undefined
        const own = itemOf.get(l.component_code)
        return [
          ...head, l.level, l.component_code, blank(l.description ?? own?.description), blank(l.material), blank(l.thickness), blank(l.width),
          blank(l.length), l.qty_per, blank(l.wastage), blank(m?.std_length), blank(m?.std_width), blank(m?.std_thickness),
          blank(l.cut_allowance), l.material ? '' : blank(own?.lead_time_days),
        ]
      }),
    ]
  })
}

/** Data Import: pick a format, drop an Excel/CSV file, review every row, import. */
export function DataImport() {
  const s = usePlanning()
  const open = useOpenSession()
  const [kind, setKind] = useState<ImportKind>('bom')
  const [upload, setUpload] = useState<Loaded | null>(null)
  const format = FORMATS[kind]

  const readFile = async (file: File) => {
    const book = read(await file.arrayBuffer(), { cellDates: true })
    const aoa = utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, defval: '', raw: false, dateNF: 'yyyy-mm-dd' })
    setUpload({ name: file.name, rows: check(kind, sheetRows(aoa, format.columns), s) })
  }

  const downloadTemplate = () => {
    const sheet = utils.aoa_to_sheet([format.columns, ...templateRows(kind, s)])
    const book = utils.book_new()
    utils.book_append_sheet(book, sheet, format.label)
    writeFile(book, `syncone-${kind}-template.xlsx`)
  }

  const doImport = () => {
    const records = upload!.rows.map((r) => r.record)
    if (kind === 'bom') planning.importBom(records as Parameters<typeof planning.importBom>[0])
    if (kind === 'demand') planning.importDemand(records as Demand[])
    if (kind === 'stock') planning.importStock(records as StockLine[])
    toast(`${format.label}: ${records.length} rows imported`)
    setUpload(null)
    open(TARGET[kind])
  }

  const loadSample = () => {
    planning.loadSample()
    toast('Sample loaded: SR130 Beam BOM and demand DEM-001 × 500. Run MRP next.')
    open('planning.planning-cockpit')
  }

  if (s.status !== 'ready') return <DataState loading={s.status !== 'error'} error={s.error} />
  const errors = upload?.rows.filter((r) => r.error).length ?? 0

  return (
    <>
      <PageHeader
        title="Data Import"
        subtitle="Load Excel or CSV files into SyncOne. Every row is checked before anything changes."
        actions={<Button onClick={loadSample}><FileSpreadsheet /> Load sample data</Button>}
      />

      <div className="mb-3 inline-flex rounded-lg border border-line bg-canvas p-0.5">
        {(Object.keys(FORMATS) as ImportKind[]).map((k) => (
          <button
            key={k}
            onClick={() => { setKind(k); setUpload(null) }}
            className={cn('rounded-md px-3 py-1', k === kind ? 'bg-surface font-semibold shadow-sm' : 'text-muted')}
          >
            {FORMATS[k].label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-line bg-surface p-4">
        {!upload ? (
          <>
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) readFile(f) }}
              className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-[#c9d3ea] bg-[#fafbff] p-8 text-center"
            >
              <Upload className="size-7 text-accent" />
              <b>Drop your {format.label} file here, or click to browse</b>
              <span className="text-xs text-muted">Excel (.xlsx, .xls) or CSV · first sheet · title rows above the column titles are skipped</span>
              <input type="file" hidden accept=".xlsx,.xls,.csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = '' }} />
            </label>
            <p className="mb-0 mt-3 text-xs text-muted">
              Columns: <b>{format.columns.join(' · ')}</b>
            </p>
            <p className="mb-0 mt-1 text-xs text-muted">{format.effect}</p>
            <Button className="mt-3" onClick={downloadTemplate}>
              <Download /> Download template (filled with current data)
            </Button>
          </>
        ) : (
          <>
            <div className="mb-3 flex items-center gap-2.5 rounded-lg border border-line px-3 py-2">
              <FileSpreadsheet className="size-5 text-ok" />
              <div className="flex-1">
                <b>{upload.name}</b>
                <div className="text-xs text-faint">
                  {upload.rows.length} rows read · {errors} with errors
                </div>
              </div>
              {errors ? <Tag tone="bad">Fix {errors} row(s) and upload again</Tag> : <Tag tone="ok">Ready to import</Tag>}
            </div>
            <div className="max-h-[52vh] overflow-auto rounded-lg border border-line2">
              <table className="w-full border-collapse">
                <thead className="sticky top-0">
                  <tr>
                    {['Row', ...format.columns, 'Check'].map((c) => (
                      <th key={c} className="whitespace-nowrap border-b border-line bg-[#f8f9fb] px-3 py-2 text-left text-xs font-semibold text-muted">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {upload.rows.map((r) => (
                    <tr key={r.line} className={cn(r.error && 'bg-bad-soft/50')}>
                      <td className="border-b border-line2 px-3 py-1 text-faint">{r.line}</td>
                      {r.cells.map((c, i) => (
                        <td key={i} className="whitespace-nowrap border-b border-line2 px-3 py-1">{c}</td>
                      ))}
                      <td className="border-b border-line2 px-3 py-1">{r.error ? <span className="text-bad">{r.error}</span> : <Tag tone="ok">✓ Valid</Tag>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button onClick={() => setUpload(null)}>Cancel</Button>
              <Button variant="primary" disabled={errors > 0 || upload.rows.length === 0} onClick={doImport}>
                Import {upload.rows.length} rows
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
