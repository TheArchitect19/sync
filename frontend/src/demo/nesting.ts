// How raw material is bought (root CLAUDE.md §6.4). Pure: no state, no UI. All sizes in mm.
// Plates are bought by area: whole standard sheets plus one sheet cut to the remaining width.
// Tubes and sections are bought by length: the real pieces are nested into standard bars.

/** Rounds away float noise (103500 × 1.1 = 113850.00000000001). */
export const clean = (n: number) => Math.round(n * 1e6) / 1e6

export interface Sheets { full: number; cutWidth: number } // cutWidth 0 = no cut sheet

/** Net area -> whole standard sheets + one sheet of standard length cut to the width still needed (rounded up). */
export function splitArea(net: number, stdLength: number, stdWidth: number): Sheets {
  const area = stdLength * stdWidth
  const full = Math.floor(clean(net / area))
  const rest = clean(net - full * area)
  const cutWidth = rest > 0 ? Math.ceil(clean(rest / stdLength)) : 0
  return cutWidth >= stdWidth ? { full: full + 1, cutWidth: 0 } : { full, cutWidth }
}

export interface Bar { length: number; cuts: number[]; stock: boolean } // stock = a bar already on hand
export interface Pattern { count: number; length: number; cuts: { length: number; count: number }[]; used: number; offcut: number; cut: boolean }
export interface Nesting {
  fromStock: number // mm of stock bars used
  full: number // new standard bars to buy
  cutLength: number // one more bar cut to exactly what it uses (0 = none)
  patterns: Pattern[] // how the new bars are cut
  offcut: number // mm left over in the full bars
}

const used = (b: Bar) => b.cuts.reduce((n, c) => n + c, 0)

/**
 * First-fit decreasing: longest piece first, into the first bar with room (stock bars first),
 * else a new standard bar. The least-used new bar is bought cut to its used length, so it has no offcut.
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
  const last = fresh.reduce<Bar | undefined>((min, b) => (!min || used(b) < used(min) ? b : min), undefined)
  const cutLength = last && used(last) < stdLength ? used(last) : 0
  const full = fresh.filter((b) => !(cutLength && b === last))

  const groups = new Map<string, Pattern>()
  for (const b of full) {
    const key = b.cuts.join(',')
    const g = groups.get(key)
    if (g) g.count++
    else groups.set(key, { count: 1, length: stdLength, cuts: count(b.cuts), used: used(b), offcut: clean(stdLength - used(b)), cut: false })
  }
  const patterns = [...groups.values()].sort((a, b) => b.count - a.count)
  if (cutLength && last) patterns.push({ count: 1, length: cutLength, cuts: count(last.cuts), used: cutLength, offcut: 0, cut: true })

  return {
    fromStock: clean(bars.filter((b) => b.stock).reduce((n, b) => n + used(b), 0)),
    full: full.length,
    cutLength,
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
