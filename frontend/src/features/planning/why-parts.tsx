import type { Item, PlannedOrder } from '@/demo/mrp'
import { fmtNum } from '@/lib/format'

const box = 'overflow-hidden rounded-lg border border-line2 text-[12.5px]'
const row = 'flex justify-between gap-3 border-b border-line2 px-3 py-1.5 last:border-0'

/** Production order: every part, the pieces and the raw material to cut them (Actual). */
export function PartLines({ order }: { order: PlannedOrder }) {
  return (
    <div className={box}>
      {(order.lines ?? []).map((l) => (
        <div key={l.part} className={row}>
          <span>
            <b>{l.part}</b> · {fmtNum(l.pieces)} pcs
            {l.from_stock > 0 && <span className="text-faint"> ({fmtNum(l.from_stock)} cut already)</span>}
            <br />
            <small className="text-faint">{l.material ? `${l.material} · ${[l.length, l.width].filter((x) => x && x !== 1).join(' × ')}` : 'sub-assembly'}</small>
          </span>
          <b className="text-right">
            {fmtNum(l.actual)} <small className="font-normal text-faint">{l.uom}</small>
          </b>
        </div>
      ))}
    </div>
  )
}

/** Planned purchase: how the net quantity becomes what the supplier is asked for. */
export function HowBought({ order, material }: { order: PlannedOrder; material?: Item }) {
  const bought = (order.buy ?? []).reduce((n, p) => n + p.count * p.length * (p.width ?? 1), 0)
  if (order.patterns)
    return (
      <div className={box}>
        <div className={`${row} bg-canvas text-muted`}>Pieces nested into {fmtNum(material?.std_length)} mm bars, longest first</div>
        {order.patterns.map((p, i) => (
          <div key={i} className={row}>
            <span>
              <b>{fmtNum(p.count)} × {p.cut ? `${fmtNum(p.length)} mm cut` : `${fmtNum(p.length)} mm`}</b>
              <br />
              <small className="text-faint">{p.cuts.map((c) => `${c.count} × ${fmtNum(c.length)}`).join(' + ')}</small>
            </span>
            <span className={p.offcut ? 'text-warn' : 'text-ok'}>{p.offcut ? `offcut ${fmtNum(p.offcut)}` : 'no offcut'}</span>
          </div>
        ))}
        <div className={row}>
          <span>Offcut in the full bars</span>
          <b>{fmtNum(order.offcut)} mm ({fmtNum(Math.round(((order.offcut ?? 0) / bought) * 1000) / 10)}%)</b>
        </div>
      </div>
    )
  const sheet = Number(material?.std_length) * Number(material?.std_width)
  return (
    <div className={box}>
      <div className={row}>
        <span>Standard sheet</span>
        <b>{fmtNum(material?.std_length)} × {fmtNum(material?.std_width)} = {fmtNum(sheet)} mm²</b>
      </div>
      <div className={row}>
        <span>Net ÷ sheet</span>
        <b>{fmtNum(Math.round((order.qty / sheet) * 10000) / 10000)} sheets</b>
      </div>
      {(order.buy ?? []).map((p, i) => (
        <div key={i} className={row}>
          <span>{p.cut ? 'Cut sheet (width rounded up)' : 'Full sheets'}</span>
          <b>{fmtNum(p.count)} × {fmtNum(p.length)} × {fmtNum(p.width)}</b>
        </div>
      ))}
      <div className={row}>
        <span>Bought vs net</span>
        <b>+{fmtNum(Math.round(bought - order.qty))} mm²</b>
      </div>
    </div>
  )
}
