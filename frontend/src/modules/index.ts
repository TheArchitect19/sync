import {
  BadgeCheck, CalendarRange, Database, Factory, FolderKanban, Globe, Handshake, Landmark, Layers, ListChecks,
  PackagePlus, ReceiptText, ShoppingCart, SlidersHorizontal, Truck, Warehouse, Workflow, Wrench, Hammer,
} from 'lucide-react'
import { custom, dashboard, defineModule, list, settings, type ModuleDef } from './define'
import { forDemo } from './demo'

// The whole ERP menu: Module -> Group -> Session (root CLAUDE.md §5).
// Plain titles are placeholders until their phase; list(...) sessions show live data.
export const ALL_MODULES: ModuleDef[] = [
  defineModule('process', 'Process', Workflow, 5, {
    Workflows: ['My Tasks', 'Workflow Definitions', 'Running Workflows'],
    Approvals: ['Approval Requests', 'Approval History'],
    Monitor: ['Process Monitor', 'Event Log'],
  }),
  defineModule('rules', 'Rules', ListChecks, 5, {
    'Business Rules': ['Validation Rules', 'Field Defaults', 'Alert Rules'],
    'Approval Rules': ['Approval Matrix', 'Spend Limits'],
    Numbering: ['Number Series'],
    'Pricing Rules': ['Price Rules', 'Discount Rules'],
  }),
  defineModule('master', 'Master Data', Database, 4, {
    Items: [['Items', list('item')], 'Item Groups', 'Units of Measure', 'UoM Conversions'],
    'Business Partners': [['Customers', list('customer')], ['Suppliers', list('supplier')], 'Contacts', 'Addresses'],
    Organization: ['Companies', 'Sites & Plants', 'Departments', 'Employees'],
  }),
  defineModule('crm', 'CRM', Handshake, 5, {
    Pipeline: ['CRM Dashboard', 'Leads', 'Opportunities'],
    Engagement: ['Activities', 'Campaigns'],
    Accounts: ['Accounts', 'Contacts'],
  }),
  defineModule('sales', 'Sales', ShoppingCart, 4, {
    Overview: [['Sales Dashboard', dashboard(4)]],
    Orders: [['Quotations', list('quotation', 4)], ['Sales Orders', list('sales_order', 4)], 'Sales Contracts', 'Sales Returns'],
    Pricing: ['Price Lists', 'Discounts'],
    Settings: ['Sales Parameters'],
  }),
  defineModule('project', 'Project', FolderKanban, 5, {
    Projects: ['Projects', 'WBS & Tasks', 'Milestones'],
    Control: ['Project Budgets', 'Project Costs', 'Timesheets'],
    Overview: ['Project Dashboard'],
  }),
  defineModule('planning', 'Planning', CalendarRange, 5, {
    Overview: [['Planning Cockpit', custom]],
    Demand: [['Customer Demand', list('demand')], 'Demand Forecast'],
    MRP: [['MRP Run', custom], ['Planned Orders', custom], 'Exception Messages', 'Pegging Explorer'],
    'Master Schedule': ['Master Production Schedule'],
    Capacity: ['Resource Load'],
    Settings: ['Item Planning Data', ['Planning Parameters', settings()]],
  }),
  defineModule('mfg', 'Manufacturing', Factory, 5, {
    Engineering: [['Bills of Material', custom], 'Routings', 'Operations', 'Work Centers', 'Engineering Changes'],
    Production: [['Production Orders', list('production_order')], 'Dispatch List', 'Material Issue', 'Production Reporting'],
    Overview: [['Production Dashboard', dashboard()]],
  }),
  defineModule('proc', 'Procurement', PackagePlus, 4, {
    Overview: [['Procurement Dashboard', dashboard()]],
    Buying: [['Purchase Requisitions', list('requisition', 4)], 'RFQs', ['Purchase Orders', list('purchase_order')], ['Purchase Returns', list('purchase_return')], 'Purchase Contracts'],
    Suppliers: [['Supplier Price Lists', list('supplier_price', 4)], 'Supplier Performance'],
    Settings: ['Procurement Parameters'],
  }),
  defineModule('wh', 'Warehousing', Warehouse, 4, {
    Stock: [['Stock On Hand', list('stock')], 'Stock Transactions', 'Lots & Serials'],
    Inbound: [['Goods Receipts', list('goods_receipt', 4)], 'Put-away'],
    Outbound: ['Pick Lists', ['Shipments', list('shipment', 4)]],
    Internal: [['Transfers', list('transfer', 4)], 'Cycle Counts', 'Stock Adjustments'],
    Setup: [['Warehouses', list('warehouse', 4)], 'Locations'],
  }),
  defineModule('freight', 'Freight', Truck, 5, {
    Transport: ['Loads', 'Shipments in Transit', 'Tracking'],
    Carriers: ['Carriers', 'Freight Rates', 'Routes'],
    Costs: ['Freight Costs'],
  }),
  defineModule('service', 'Service', Wrench, 5, {
    'Customer Service': ['Installed Base', 'Service Contracts', 'Service Orders', 'Warranty Claims'],
    Maintenance: ['Maintenance Plans', 'Maintenance Orders'],
    Resources: ['Technicians'],
  }),
  defineModule('quality', 'Quality', BadgeCheck, 5, {
    Inspection: ['Inspection Plans', 'Inspections'],
    Issues: ['Non-conformances', 'Corrective Actions (CAPA)'],
    Assets: ['Calibration', 'Certificates'],
    Overview: ['Quality Dashboard'],
  }),
  defineModule('fin', 'Financials', Landmark, 5, {
    'General Ledger': ['Chart of Accounts', 'Journal Entries', 'Trial Balance'],
    Payables: ['Supplier Ledger', 'Payments'],
    Receivables: ['Customer Ledger', 'Receipts'],
    'Cash & Bank': ['Bank Accounts', 'Bank Reconciliation'],
    Assets: ['Fixed Assets', 'Depreciation Run'],
    Costing: ['Cost Centers', 'Standard Costs'],
    Close: ['Budgets', 'Period Close', 'Financial Reports'],
  }),
  defineModule('inv', 'Invoicing', ReceiptText, 5, {
    Sales: ['Sales Invoices', 'Credit Notes'],
    Purchase: ['Purchase Invoices', 'Debit Notes'],
    Batches: ['Invoice Batches'],
    Settings: ['Payment Terms'],
  }),
  defineModule('loc', 'Localization', Globe, 5, {
    India: ['GST Tax Codes', 'GST Registrations', 'E-Invoice (IRN)', 'E-Way Bills', 'GST Returns'],
    General: ['Countries', 'Tax Settings', 'Languages'],
  }),
  defineModule('common', 'Common', Layers, 5, {
    Reference: ['Currencies', 'Exchange Rates', 'Calendars', 'Holidays', 'Payment Methods'],
    Records: ['Documents & Attachments', 'Notes', 'Audit Trail'],
  }),
  defineModule('tools', 'Tools', Hammer, 5, {
    Data: [['Data Import', custom], 'Data Export'],
    Automation: ['Job Scheduler', 'Integrations'],
    Security: ['Users', 'Roles', 'Permissions'],
    Customize: ['Column Layouts', 'Report Designer'],
  }),
  defineModule('options', 'Options', SlidersHorizontal, 6, {
    Personal: [['Preferences', settings()], 'Favorites', 'Notifications', 'Keyboard Shortcuts', 'About'],
  }),
]

/** What the app shows: all modules, or only the client-demo sessions (modules/demo.ts). */
export const MODULES = forDemo(ALL_MODULES)
