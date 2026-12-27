// The client's sample, in the same layout as the upload files (root CLAUDE.md §7). "Load sample data" runs these
// rows through the normal upload checks. Standard sizes, suppliers and prices are test values until the client
// gives real ones; they match db/demo.sql.
import type { Customer, Supplier } from './planning'
import type { SupplierPrice } from './mrp'

const fg = ['SR130', 'Beam']
export const SAMPLE_BOM: unknown[][] = [
  ['FG', 'FG desc', 'Level', 'Item no', 'Section/desc', 'Parts', 'Thickness', 'Width', 'Length in mm', 'Qty', 'Wastage', 'Std length', 'Std width', 'Std thickness', 'Cut allowance', 'Lead time (days)'],
  [...fg, 0, '', '', '', '', '', '', '', '', '', '', '', '', 5],
  [...fg, 1, 'a2295', 'TSR200x100x4.0', 'TSR200x100x4.0', 4, 1, 3825, 1, 0, 12000, '', 4, 0],
  [...fg, 1, 'a2450', 'TSR200x100x4.0', 'TSR200x100x4.0', 4, 1, 242, 2, 0, 12000, '', 4, 0],
  [...fg, 1, 'pl2938', 'pl12*207', 'pl12', 12, 207, 250, 1, 0.1, 3000, 1250, 12, 0],
  [...fg, 1, 'pl2939', 'pl12*135', 'pl12', 12, 135, 207, 1, 0.1, 3000, 1250, 12, 0],
  [...fg, 1, 'pl2940', 'pl10*54', 'pl10', 10, 54, 135, 1, 0.1, 3000, 1250, 10, 0],
  [...fg, 1, 'pl2941', 'pl12*120', 'pl12', 12, 120, 207, 1, 0.1, 3000, 1250, 12, 0],
  [...fg, 1, 'pl2943', 'pl8*207', 'pl8', 8, 207, 250, 2, 0.1, 3000, 1250, 8, 0],
]

export const SAMPLE_DEMAND: unknown[][] = [
  ['Demand ID', 'Customer', 'FG Code', 'Quantity', 'Due date'],
  ['DEM-001', 'Apex Controls', 'SR130', 500, '2027-02-15'],
]

export const SAMPLE_SUPPLIERS: Supplier[] = [
  { code: 'S-2001', name: 'Test Plate Supplier', city: 'Pune', state: 'Maharashtra', payment_terms: 'Net 30' },
  { code: 'S-2002', name: 'Test Tube Supplier', city: 'Raipur', state: 'Chhattisgarh', payment_terms: 'Net 45' },
]

export const SAMPLE_CUSTOMERS: Customer[] = [
  { code: 'C-1001', name: 'Apex Controls', city: 'Nashik', state: 'Maharashtra', payment_terms: 'Net 30' },
]

/** Weight of one standard piece, kg: test values for steel at 7850 kg/m³ (same as db/demo.sql). */
export const SAMPLE_WEIGHTS: Record<string, number> = { pl12: 353.25, pl10: 294.375, pl8: 235.5, 'TSR200x100x4.0': 220 }

const price = (supplier: Supplier, item_code: string, p: number, lead_time_days: number): SupplierPrice =>
  ({ supplier_code: supplier.code, supplier_name: supplier.name, item_code, price: p, lead_time_days })
export const SAMPLE_PRICES: SupplierPrice[] = [
  price(SAMPLE_SUPPLIERS[0], 'pl8', 26500, 10), price(SAMPLE_SUPPLIERS[1], 'TSR200x100x4.0', 21800, 7),
  price(SAMPLE_SUPPLIERS[0], 'pl10', 33000, 10), price(SAMPLE_SUPPLIERS[0], 'pl12', 39500, 10),
]
