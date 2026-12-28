import type { LinesDef, TileDef } from '@/entities'
import { fmtMoney, fmtNum } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useLineRows } from './record-lines'

type Row = Record<string, unknown>

const TONE = { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad', info: 'text-info' }

/** The record's numbers at a glance. Each tile counts (or adds up) the rows of one tab; a click opens that tab. */
export function OverviewTiles({ tiles, lines, row, record, onOpen }: {
  tiles: TileDef[]
  lines: LinesDef[]
  row: Row
  record: string
  onOpen: (tab: number) => void
}) {
  const shown = tiles.flatMap((t) => {
    const tab = lines.findIndex((l) => l.title === t.lines)
    return tab < 0 ? [] : [{ tile: t, tab }]
  })
  if (!shown.length) return null
  return (
    <div className="mb-3 grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2.5">
      {shown.map(({ tile, tab }) => (
        <Tile key={tile.label} tile={tile} line={lines[tab]} row={row} record={record} onClick={() => onOpen(tab)} />
      ))}
    </div>
  )
}

function Tile({ tile, line, row, record, onClick }: { tile: TileDef; line: LinesDef; row: Row; record: string; onClick: () => void }) {
  const { rows } = useLineRows(line, record)
  const picked = rows?.filter((r) => Object.entries(tile.where ?? {}).every(([k, vs]) => vs.includes(String(r[k]))))
  const value = picked && (tile.sum ? picked.reduce((n, r) => n + (Number(r[tile.sum!]) || 0), 0) : picked.length)
  const unit = tile.unit ? String(row[tile.unit] ?? '') : ''
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Open ${line.title}`}
      className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left hover:border-accent hover:bg-accent-soft"
    >
      <div className="text-xs text-muted">{tile.label}</div>
      <div className={cn('mt-0.5 text-xl font-semibold', value ? tile.tone && TONE[tile.tone] : 'text-faint')}>
        {value === undefined ? '—' : tile.money ? fmtMoney(value) : fmtNum(value)}
        {unit && value !== undefined ? <small className="ml-1 text-xs font-normal text-faint">{unit}</small> : null}
      </div>
    </button>
  )
}
