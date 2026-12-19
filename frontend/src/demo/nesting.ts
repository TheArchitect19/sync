// How raw material is bought (root CLAUDE.md §6.4). Pure: no state, no UI. All sizes in mm.
// Only whole standard pieces are bought; what is left over goes to stock (and can be returned to the supplier).
// Plates are bought by area: net area ÷ sheet area, rounded up to whole sheets.
// Tubes and sections are bought by length: the real pieces are nested into whole standard bars.

/** Rounds away float noise (103500 × 1.1 = 113850.00000000001). */
export const clean = (n: number) => Math.round(n * 1e6) / 1e6

/** Net area -> whole standard sheets (rounded up: never short). */
export function sheetsFor(net: number, stdLength: number, stdWidth: number) {
  const area = stdLength * stdWidth
  const whole = Math.floor(clean(net / area))
  return clean(net - whole * area) > 0 ? whole + 1 : whole // remainder checked in mm², not in sheets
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
