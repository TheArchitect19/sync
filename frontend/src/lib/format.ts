const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** ISO date (yyyy-mm-dd…) -> dd-Mon-yyyy */
export function fmtDate(value: unknown) {
  if (!value) return ''
  const [y, m, d] = String(value).slice(0, 10).split('-')
  return `${d}-${MON[Number(m) - 1]}-${y}`
}

export function fmtNum(value: unknown) {
  return value == null || value === '' ? '' : Number(value).toLocaleString('en-IN')
}

const CURRENCY = 'INR' // from config later (root CLAUDE.md §3.2)
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: CURRENCY, maximumFractionDigits: 2 })

/** Amount in the company currency; absent stays absent (never 0). */
export function fmtMoney(value: unknown) {
  return value == null || value === '' ? '' : money.format(Number(value))
}
