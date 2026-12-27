// The client's sample, in the same layout as the upload files (root CLAUDE.md §7). "Load sample data" runs these
// rows through the normal upload checks. Standard sizes, suppliers and prices are test values until the client
// gives real ones; they match db/demo.sql.
import type { Customer, Supplier } from './planning'
import type { SupplierPrice } from './mrp'
import type { Company, PaymentTerm, TaxCode } from './invoices'
import type { Account } from './ledger'
import type { ApprovalRule, Role, User } from './approvals'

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

/** Invoicing setup (same as db/demo.sql). HSN / GST tax code per item are not in the BOM file. */
export const SAMPLE_COMPANY: Company = { name: 'SyncOne Demo Fabricators', state: 'Karnataka', gstin: '29AAACS0000A1Z5' }
export const SAMPLE_TAX_CODES: TaxCode[] = [
  { code: 'GST18', description: 'GST 18% (steel structures, plates, tubes)', rate: 18 }, { code: 'GST12', description: 'GST 12%', rate: 12 },
  { code: 'GST5', description: 'GST 5%', rate: 5 }, { code: 'GST0', description: 'Nil rated', rate: 0 },
]
export const SAMPLE_TERMS: PaymentTerm[] = [
  { code: 'Immediate', description: 'Due on the invoice date', days: 0 }, { code: 'Net 30', description: '30 days from the invoice date', days: 30 },
  { code: 'Net 45', description: '45 days from the invoice date', days: 45 }, { code: 'Net 60', description: '60 days from the invoice date', days: 60 },
]
/** Users, roles and approval rules (same as db/demo.sql; people are invented). */
export const SAMPLE_ROLES: Role[] = [
  { code: 'ADMIN', name: 'Administrator', description: 'Users, roles and setup' },
  { code: 'DIRECTOR', name: 'Director', description: 'Approves large purchases' },
  { code: 'PURCHASE', name: 'Purchase manager', description: 'Buys material, approves purchase orders' },
  { code: 'PLANNER', name: 'Planner', description: 'Runs MRP and releases orders' },
  { code: 'STORES', name: 'Stores', description: 'Goods receipts, inspections, transfers' },
]
export const SAMPLE_USERS: User[] = [
  { code: 'U-01', name: 'Asha Rao', email: 'asha.rao@example.com', role: 'DIRECTOR' },
  { code: 'U-02', name: 'Vikram Shah', email: 'vikram.shah@example.com', role: 'PURCHASE' },
  { code: 'U-03', name: 'Neha Iyer', email: 'neha.iyer@example.com', role: 'PLANNER' },
  { code: 'U-04', name: 'Rahul Das', email: 'rahul.das@example.com', role: 'STORES' },
  { code: 'U-05', name: 'Meera Pillai', email: 'meera.pillai@example.com', role: 'ADMIN' },
]
export const SAMPLE_RULES: ApprovalRule[] = [
  { code: 'AP-01', doc_type: 'Purchase order', min_amount: 500000, role: 'PURCHASE', status: 'Active' },
  { code: 'AP-02', doc_type: 'Purchase order', min_amount: 2500000, role: 'DIRECTOR', status: 'Active' },
]

/** Chart of accounts (same as db/demo.sql). */
export const SAMPLE_ACCOUNTS: Account[] = [
  { code: '1100', name: 'Bank', type: 'Asset', role: 'bank' },
  { code: '1200', name: 'Trade receivables', type: 'Asset', role: 'receivables' },
  { code: '1410', name: 'Input CGST', type: 'Asset', role: 'cgst_input' },
  { code: '1420', name: 'Input SGST', type: 'Asset', role: 'sgst_input' },
  { code: '1430', name: 'Input IGST', type: 'Asset', role: 'igst_input' },
  { code: '2100', name: 'Trade payables', type: 'Liability', role: 'payables' },
  { code: '2210', name: 'Output CGST', type: 'Liability', role: 'cgst_output' },
  { code: '2220', name: 'Output SGST', type: 'Liability', role: 'sgst_output' },
  { code: '2230', name: 'Output IGST', type: 'Liability', role: 'igst_output' },
  { code: '3000', name: 'Capital', type: 'Equity' },
  { code: '4000', name: 'Sales: fabricated structures', type: 'Income', role: 'sales' },
  { code: '5000', name: 'Purchases: raw material', type: 'Expense', role: 'purchases' },
]
export const SAMPLE_ITEM_TAX: Record<string, { hsn: string; tax_code: string }> = {
  SR130: { hsn: '7308', tax_code: 'GST18' }, 'TSR200x100x4.0': { hsn: '7306', tax_code: 'GST18' },
  pl12: { hsn: '7208', tax_code: 'GST18' }, pl10: { hsn: '7208', tax_code: 'GST18' }, pl8: { hsn: '7208', tax_code: 'GST18' },
}

const price = (supplier: Supplier, item_code: string, p: number, lead_time_days: number): SupplierPrice =>
  ({ supplier_code: supplier.code, supplier_name: supplier.name, item_code, price: p, lead_time_days })
export const SAMPLE_PRICES: SupplierPrice[] = [
  price(SAMPLE_SUPPLIERS[0], 'pl8', 26500, 10), price(SAMPLE_SUPPLIERS[1], 'TSR200x100x4.0', 21800, 7),
  price(SAMPLE_SUPPLIERS[0], 'pl10', 33000, 10), price(SAMPLE_SUPPLIERS[0], 'pl12', 39500, 10),
]
