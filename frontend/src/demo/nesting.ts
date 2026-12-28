// How raw material is bought (root CLAUDE.md §6.4). Pure: no state, no UI. All sizes in mm.
// Only whole standard pieces are bought; what is left over goes to stock (and can be returned to the supplier).
// Plates are bought by layout: each part is laid out on the sheet in a straight grid with no gap, and the
// sheets each part needs are added up per material (the client's method, with a 0 mm gap).
// Tubes and sections are bought by length: the real pieces are nested into whole standard bars.

/** Rounds away float noise (103500 × 1.1 = 113850.00000000001). */
export const clean = (n: number) => Math.round(n * 1e6) / 1e6

export interface PlatePart { part: string; length: number; width: number; pieces: number } // sizes include cut allowance
export interface SheetLayout extends PlatePart { across: number; down: number; perSheet: number; sheets: number }

/**
 * Whole pieces on one sheet, no gap: a straight grid, tried both ways round; the better one wins.
 * `across` runs along the sheet length, `down` along its width.
 */
export function gridFit(length: number, width: number, stdLength: number, stdWidth: number) {
  const fit = (a: number, b: number) => ({ across: Math.floor(stdLength / a), down: Math.floor(stdWidth / b) })
  const [x, y] = [fit(length, width), fit(width, length)]
  return x.across * x.down >= y.across * y.down ? x : y
}

/**
 * Sheets each part needs (pieces ÷ pieces per sheet) and their total for the material. The part-filled last
 * sheets of different parts share sheets, so only the total is rounded up (by the caller, after stock).
 */
export function plateLayouts(parts: PlatePart[], stdLength: number, stdWidth: number) {
  const layouts: SheetLayout[] = parts.map((p) => {
    const { across, down } = gridFit(p.length, p.width, stdLength, stdWidth)
    const perSheet = across * down
    return { ...p, across, down, perSheet, sheets: perSheet ? p.pieces / perSheet : Infinity }
  })
  return { layouts, sheets: clean(layouts.reduce((n, l) => n + l.sheets, 0)) }
}

export interface Bar { length: number; cuts: number[]; stock: boolean } // stock = a bar already on hand
export interface Pattern { count: number; length: number; cuts: { length: number; count: number }[]; used: number; offcut: number }
export interface Nesting {
  fromStock: number // mm of stock bars used
  full: number // new standard bars to buy
  patterns: Pattern[] // how the new bars are cut
  offcut: number // mm left over in the new bars (goes to stock)
}

const used = (b: Bar) => b.cuts.reduce((n, c) => n + c, 0)

/**
 * First-fit decreasing: longest piece first, into the first bar with room (stock bars first),
 * else a new standard bar.
 */
export function nestLengths(pieces: number[], stdLength: number, stockBars: number[] = []): Nesting {
  const bars: Bar[] = stockBars.filter((l) => l > 0).map((length) => ({ length, cuts: [], stock: true }))
  const left: number[] = bars.map((b) => b.length)
  for (const p of [...pieces].sort((a, b) => b - a)) {
    let i = left.findIndex((l) => l >= p)
    if (i < 0) {
      bars.push({ length: stdLength, cuts: [], stock: false })
      left.push(stdLength)
      i = bars.length - 1
    }
    bars[i].cuts.push(p)
    left[i] = clean(left[i] - p)
  }

  const fresh = bars.filter((b) => !b.stock)
  const groups = new Map<string, Pattern>()
  for (const b of fresh) {
    const key = b.cuts.join(',')
    const g = groups.get(key)
    if (g) g.count++
    else groups.set(key, { count: 1, length: stdLength, cuts: count(b.cuts), used: used(b), offcut: clean(stdLength - used(b)) })
  }
  const patterns = [...groups.values()].sort((a, b) => b.count - a.count)

  return {
    fromStock: clean(bars.filter((b) => b.stock).reduce((n, b) => n + used(b), 0)),
    full: fresh.length,
    patterns,
    offcut: clean(patterns.reduce((n, p) => n + p.count * p.offcut, 0)),
  }
}

/** [3825, 3825, 242] -> [{3825 × 2}, {242 × 1}] */
function count(cuts: number[]) {
  const m = new Map<number, number>()
  cuts.forEach((c) => m.set(c, (m.get(c) ?? 0) + 1))
  return [...m].map(([length, n]) => ({ length, count: n }))
}
