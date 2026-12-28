import {
  Boxes, CalendarRange, Factory, Handshake, House, Landmark, ReceiptText, ShieldCheck, ShoppingCart, Warehouse,
} from 'lucide-react'
import { custom, defineModule, list, settings, type ModuleDef } from './define'

// The menu: only what the client uses today (root CLAUDE.md §5). Module -> Group -> Session.
// Plain titles are placeholders until their build step; list(...) sessions show live data.
// The full ERP catalog for later is in full-erp.ts (not in the menu).
export const MODULES: ModuleDef[] = [
  defineModule('home', 'Home', House, 10, {
    Overview: [['Dashboard', custom]],
  }),
  defineModule('sales', 'Sales', Handshake, 6, {
    Orders: [['Quotations', list('quotation', 6)], ['Sales Orders', list('sales_order', 6)]],
    Customers: [['Customers', list('customer')]],
  }),
  defineModule('master', 'Items & Engineering', Boxes, 2, {
    Items: [['Items', list('item')], ['Item Groups', list('item_group')]],
    Engineering: [['Bills of Material', custom]],
  }),
  defineModule('planning', 'Planning', CalendarRange, 6, {
    MRP: [['MRP Run', custom], ['Planned Orders', custom]],
  }),
  defineModule('proc', 'Purchasing', ShoppingCart, 9, {
    Buying: [['Purchase Requisitions', list('requisition', 9)], ['Purchase Orders', list('purchase_order')], ['Purchase Returns', list('purchase_return')]],
    Suppliers: [['Suppliers', list('supplier')], ['Supplier Prices', list('supplier_price')]],
  }),
  defineModule('wh', 'Warehouse', Warehouse, 3, {
    Inbound: [['Goods Receipts', list('goods_receipt', 3)], ['Inspections', list('inspection', 3)]],
    Stock: [['Stock On Hand', list('stock')], ['Transfers', list('transfer')], ['Stock Movements', list('stock_movement', 3)]],
    Setup: [['Warehouses', list('warehouse')]],
  }),
  defineModule('mfg', 'Production', Factory, 5, {
    Production: [['Production Orders', list('production_order')]],
  }),
  defineModule('inv', 'Invoicing', ReceiptText, 7, {
    Sales: [['Sales Invoices', list('sales_invoice', 7)]],
    Purchase: [['Purchase Invoices', list('purchase_invoice', 7)]],
    Setup: [['GST Tax Codes', list('tax_code', 7)], ['Payment Terms', list('payment_term', 7)]],
  }),
  defineModule('fin', 'Finance', Landmark, 8, {
    'General Ledger': [['Chart of Accounts', list('account', 8)], ['Journal Entries', list('journal_entry', 8)], ['Trial Balance', list('trial_balance', 8)]],
    Payables: [['Supplier Ledger', list('supplier_ledger', 8)], ['Payments', list('payment', 8)]],
    Receivables: [['Customer Ledger', list('customer_ledger', 8)], ['Receipts', list('receipt', 8)]],
  }),
  defineModule('admin', 'Administration', ShieldCheck, 9, {
    Approvals: [['Approval Rules', list('approval_rule', 9)], ['Approval Requests', list('approval_request', 9)]],
    Security: [['Users', list('user', 9)], ['Roles', list('role', 9)]],
    Data: [['Data Import', custom]],
    Personal: [['Preferences', settings()]],
  }),
]
