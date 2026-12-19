import type { ReactNode } from 'react'

// What each data session shows. `source` is a table or view from db/demo.sql (or the planning
// demo, same columns); field keys are its column names, so there is no mapping layer.
export type FieldType = 'text' | 'number' | 'money' | 'date' | 'status' | 'link'

export interface FieldDef<T = Record<string, unknown>> {
  key: string
  label: string
  type?: FieldType
  link?: string // type 'link': entity whose record the cell opens
  linkKey?: string // type 'link': row field holding that record's key (default: this field)
  render?: (row: T) => ReactNode // custom cell (feature pages)
  filter?: false // no filter box / sort (action columns)
}

/** A sub-grid on the detail page: rows of `entity` whose `field` equals this record's key. */
export interface LinesDef {
  title: string
  entity: string
  field: string
}

export interface EntityDef {
  title?: string // singular; when set, a row opens its own detail tab ('Item FG-1001')
  plural: string
  subtitle: string
  source: string
  key: string // unique per row; also the default order
  label?: string // field shown under the record title on the detail page
  fields: FieldDef[]
  lines?: LinesDef[] // detail tabs; their sessions also fill the Related menu
  actions?: { id: string; label: string }[] // status actions (api send); the API decides which apply to a row
}

const itemLink = (key: string, label: string): FieldDef => ({ key, label, type: 'link', link: 'item' })
const link = (key: string, label: string, entity: string): FieldDef => ({ key, label, type: 'link', link: entity })
const customerLink: FieldDef = { key: 'customer_name', label: 'Customer', type: 'link', link: 'customer', linkKey: 'customer_code' }
const supplierLink: FieldDef = { key: 'supplier_name', label: 'Supplier', type: 'link', link: 'supplier', linkKey: 'supplier_code' }
const status: FieldDef = { key: 'status', label: 'Status', type: 'status' }
const docLines: LinesDef = { title: 'Lines', entity: 'doc_line', field: 'doc_no' }

export const ENTITIES: Record<string, EntityDef> = {
  item: {
    title: 'Item',
    plural: 'Items',
    subtitle: 'Everything you make or buy, with unit and lead time.',
    source: 'items',
    key: 'code',
    label: 'description',
    lines: [
      { title: 'Components', entity: 'bom', field: 'parent_code' },
      { title: 'Where used', entity: 'bom', field: 'component_code' },
      { title: 'Parts cut from it', entity: 'bom', field: 'material' },
      { title: 'Stock', entity: 'stock', field: 'item_code' },
      { title: 'Demand', entity: 'demand', field: 'item_code' },
      { title: 'Production orders', entity: 'production_order', field: 'item_code' },
      { title: 'Purchase order lines', entity: 'purchase_order_line', field: 'item_code' },
      { title: 'Suppliers', entity: 'supplier_price', field: 'item_code' },
      { title: 'Requisitions', entity: 'requisition', field: 'item_code' },
    ],
    fields: [
      { key: 'code', label: 'Item' },
      { key: 'description', label: 'Description' },
      { key: 'item_type', label: 'Make / Buy', type: 'status' },
      { key: 'item_group', label: 'Item group' },
      { key: 'uom', label: 'UoM' },
      { key: 'lead_time_days', label: 'Lead time (days)', type: 'number' },
      { key: 'std_length', label: 'Std length (mm)', type: 'number' },
      { key: 'std_width', label: 'Std width (mm)', type: 'number' },
      { key: 'std_thickness', label: 'Std thickness (mm)', type: 'number' },
      { key: 'std_weight_kg', label: 'Std piece weight (kg)', type: 'number' },
    ],
  },
  customer: {
    title: 'Customer',
    plural: 'Customers',
    subtitle: 'Companies you sell to.',
    source: 'customers',
    key: 'code',
    label: 'name',
    lines: [
      { title: 'Quotations', entity: 'quotation', field: 'customer_code' },
      { title: 'Sales orders', entity: 'sales_order', field: 'customer_code' },
      { title: 'Demand', entity: 'demand', field: 'customer_code' },
      { title: 'Shipments', entity: 'shipment', field: 'customer_code' },
    ],
    fields: [
      { key: 'code', label: 'Customer' },
      { key: 'name', label: 'Name' },
      { key: 'city', label: 'City' },
      { key: 'state', label: 'State' },
      { key: 'payment_terms', label: 'Payment terms' },
      { key: 'status', label: 'Status', type: 'status' },
    ],
  },
  supplier: {
    title: 'Supplier',
    plural: 'Suppliers',
    subtitle: 'Companies you buy from.',
    source: 'suppliers',
    key: 'code',
    label: 'name',
    lines: [
      { title: 'Price list', entity: 'supplier_price', field: 'supplier_code' },
      { title: 'Purchase orders', entity: 'purchase_order', field: 'supplier_code' },
      { title: 'Goods receipts', entity: 'goods_receipt', field: 'supplier_code' },
    ],
    fields: [
      { key: 'code', label: 'Supplier' },
      { key: 'name', label: 'Name' },
      { key: 'city', label: 'City' },
      { key: 'state', label: 'State' },
      { key: 'payment_terms', label: 'Payment terms' },
      { key: 'status', label: 'Status', type: 'status' },
    ],
  },
  bom: {
    plural: 'BOM lines',
    subtitle: 'Which components each finished good or sub-assembly needs.',
    source: 'v_bom_lines',
    key: 'id',
    fields: [
      itemLink('parent_code', 'Parent'),
      itemLink('component_code', 'Item no'),
      { key: 'component_description', label: 'Section / desc' },
      { key: 'component_type', label: 'Type', type: 'status' },
      itemLink('material', 'Parts (raw material)'),
      { key: 'thickness', label: 'Thickness', type: 'number' },
      { key: 'width', label: 'Width', type: 'number' },
      { key: 'length', label: 'Length (mm)', type: 'number' },
      { key: 'qty_per', label: 'Qty', type: 'number' },
      { key: 'landed_per_fg', label: 'Landed qty per FG', type: 'number' },
      { key: 'net_per_fg', label: 'Net qty per FG', type: 'number' },
      { key: 'uom', label: 'UoM' },
      { key: 'cut_allowance', label: 'Cut allowance (mm)', type: 'number' },
      { key: 'std_length', label: 'Std length', type: 'number' },
      { key: 'std_width', label: 'Std width', type: 'number' },
      { key: 'std_thickness', label: 'Std thickness', type: 'number' },
    ],
  },
  stock: {
    plural: 'Stock lines',
    subtitle: 'Quantity on hand per item and warehouse.',
    source: 'v_stock',
    key: 'id',
    fields: [
      itemLink('item_code', 'Item'),
      { key: 'description', label: 'Description' },
      { key: 'item_type', label: 'Make / Buy', type: 'status' },
      link('warehouse', 'Warehouse', 'warehouse'),
      { key: 'on_hand', label: 'On hand', type: 'number' },
      { key: 'uom', label: 'UoM' },
      { key: 'std_pieces', label: 'In standard pieces', type: 'number' },
    ],
  },
  demand: {
    title: 'Demand',
    plural: 'Demand lines',
    subtitle: 'What customers need and by when. MRP plans backwards from these dates.',
    source: 'v_demand',
    key: 'id',
    label: 'item_description',
    fields: [
      { key: 'id', label: 'Demand' },
      { key: 'customer_name', label: 'Customer', type: 'link', link: 'customer', linkKey: 'customer_code' },
      itemLink('item_code', 'Finished good'),
      { key: 'item_description', label: 'Description' },
      { key: 'qty', label: 'Quantity', type: 'number' },
      { key: 'uom', label: 'UoM' },
      { key: 'due_date', label: 'Due date', type: 'date' },
      link('sales_order_no', 'Sales order', 'sales_order'),
      status,
    ],
  },
  production_order: {
    title: 'Production order',
    plural: 'Production orders',
    subtitle: 'Firm production orders released from planned orders, one per BOM level. Complete one when it is made: its material leaves stock and the made item enters it.',
    source: 'production_orders',
    key: 'order_no',
    label: 'description',
    lines: [{ title: 'Parts and material', entity: 'production_order_line', field: 'order_no' }],
    actions: [{ id: 'complete', label: 'Complete' }, { id: 'close', label: 'Close' }],
    fields: [
      { key: 'order_no', label: 'Order' },
      itemLink('item_code', 'Item'),
      { key: 'description', label: 'Description' },
      { key: 'level', label: 'Level', type: 'number' },
      { key: 'qty', label: 'Quantity', type: 'number' },
      { key: 'uom', label: 'UoM' },
      { key: 'start_date', label: 'Start', type: 'date' },
      { key: 'due_date', label: 'Due', type: 'date' },
      { key: 'planned_order', label: 'From planned order' },
      { key: 'peg', label: 'For' },
      status,
    ],
  },
  production_order_line: {
    plural: 'Production order lines',
    subtitle: 'Each part of the order: pieces, and the raw material to cut them (Actual). Estimate and Scrap are filled in while the order is processed.',
    source: 'production_order_lines',
    key: 'id',
    fields: [
      link('order_no', 'Order', 'production_order'),
      itemLink('part', 'Item no'),
      { key: 'description', label: 'Section / desc' },
      itemLink('material', 'Raw material'),
      { key: 'thickness', label: 'Thickness', type: 'number' },
      { key: 'width', label: 'Width', type: 'number' },
      { key: 'length', label: 'Length (mm)', type: 'number' },
      { key: 'qty_per', label: 'Qty per', type: 'number' },
      { key: 'pieces', label: 'Pieces', type: 'number' },
      { key: 'from_stock', label: 'Pieces from stock', type: 'number' },
      { key: 'net_per_fg', label: 'Net qty per FG', type: 'number' },
      { key: 'actual', label: 'Actual', type: 'number' },
      { key: 'uom', label: 'UoM' },
      { key: 'estimate', label: 'Estimate', type: 'number' },
      { key: 'scrap', label: 'Scrap', type: 'number' },
    ],
  },

  // Order-to-cash (root CLAUDE.md §4): quotation -> sales order -> demand -> shipment
  quotation: {
    title: 'Quotation',
    plural: 'Quotations',
    subtitle: 'Offers sent to customers. An accepted quotation becomes a sales order.',
    source: 'v_quotations',
    key: 'no',
    label: 'customer_name',
    lines: [docLines, { title: 'Sales orders', entity: 'sales_order', field: 'quotation_no' }],
    actions: [{ id: 'send', label: 'Send to customer' }, { id: 'accept', label: 'Mark accepted' }, { id: 'lose', label: 'Mark lost' }],
    fields: [
      { key: 'no', label: 'Quotation' },
      customerLink,
      { key: 'quote_date', label: 'Date', type: 'date' },
      { key: 'valid_until', label: 'Valid until', type: 'date' },
      { key: 'amount', label: 'Amount', type: 'money' },
      status,
    ],
  },
  sales_order: {
    title: 'Sales order',
    plural: 'Sales orders',
    subtitle: 'What customers ordered. Each open order is demand for planning.',
    source: 'v_sales_orders',
    key: 'no',
    label: 'customer_name',
    lines: [docLines, { title: 'Demand', entity: 'demand', field: 'sales_order_no' }, { title: 'Shipments', entity: 'shipment', field: 'sales_order_no' }],
    actions: [{ id: 'close', label: 'Close order' }],
    fields: [
      { key: 'no', label: 'Sales order' },
      customerLink,
      link('quotation_no', 'Quotation', 'quotation'),
      { key: 'order_date', label: 'Order date', type: 'date' },
      { key: 'due_date', label: 'Due date', type: 'date' },
      { key: 'amount', label: 'Amount', type: 'money' },
      status,
    ],
  },
  shipment: {
    title: 'Shipment',
    plural: 'Shipments',
    subtitle: 'Goods picked and sent to customers against sales orders.',
    source: 'v_shipments',
    key: 'no',
    label: 'customer_name',
    lines: [docLines],
    actions: [{ id: 'pick', label: 'Confirm picked' }, { id: 'ship', label: 'Ship' }],
    fields: [
      { key: 'no', label: 'Shipment' },
      link('sales_order_no', 'Sales order', 'sales_order'),
      customerLink,
      { key: 'ship_date', label: 'Ship date', type: 'date' },
      link('warehouse', 'From warehouse', 'warehouse'),
      status,
    ],
  },

  // Procure-to-pay: requisition / MRP -> purchase order -> goods receipt
  requisition: {
    title: 'Requisition',
    plural: 'Purchase requisitions',
    subtitle: 'Requests to buy. An approved requisition is turned into a purchase order.',
    source: 'v_purchase_requisitions',
    key: 'no',
    label: 'description',
    actions: [{ id: 'approve', label: 'Approve' }, { id: 'reject', label: 'Reject' }],
    fields: [
      { key: 'no', label: 'Requisition' },
      itemLink('item_code', 'Item'),
      { key: 'description', label: 'Description' },
      { key: 'qty', label: 'Quantity', type: 'number' },
      { key: 'uom', label: 'UoM' },
      { key: 'need_date', label: 'Needed by', type: 'date' },
      { key: 'requested_by', label: 'Requested by' },
      link('po_no', 'Purchase order', 'purchase_order'),
      status,
    ],
  },
  purchase_order: {
    title: 'Purchase order',
    plural: 'Purchase orders',
    subtitle: 'Orders released from MRP: one per supplier, a line per standard size (only whole pieces are bought). Open one to download it as PDF.',
    source: 'purchase_orders',
    key: 'order_no',
    label: 'supplier_name',
    lines: [
      { title: 'Lines', entity: 'purchase_order_line', field: 'order_no' },
      { title: 'Goods receipts', entity: 'goods_receipt', field: 'po_no' },
      { title: 'Returns', entity: 'purchase_return', field: 'po_no' },
    ],
    actions: [{ id: 'receive', label: 'Receive (GRN)' }, { id: 'return', label: 'Return leftover' }, { id: 'pdf', label: 'Download PDF' }],
    fields: [
      { key: 'order_no', label: 'Order' },
      supplierLink,
      { key: 'materials', label: 'Materials' },
      { key: 'lines_count', label: 'Lines', type: 'number' },
      { key: 'amount', label: 'Amount', type: 'money' },
      { key: 'start_date', label: 'Order date', type: 'date' },
      { key: 'due_date', label: 'Deliver by', type: 'date' },
      { key: 'planned_order', label: 'From planned orders' },
      status,
    ],
  },
  purchase_order_line: {
    plural: 'Purchase order lines',
    subtitle: 'What the supplier delivers: whole standard pieces. Sizes in mm.',
    source: 'purchase_order_lines',
    key: 'id',
    fields: [
      link('order_no', 'Order', 'purchase_order'),
      { key: 'line', label: '#', type: 'number' },
      itemLink('item_code', 'Material'),
      { key: 'size', label: 'Size' },
      { key: 'thickness', label: 'Thickness', type: 'number' },
      { key: 'width', label: 'Width', type: 'number' },
      { key: 'length', label: 'Length', type: 'number' },
      { key: 'count', label: 'Nos', type: 'number' },
      { key: 'measure', label: 'Total', type: 'number' },
      { key: 'uom', label: 'UoM' },
      { key: 'weight_kg', label: 'Weight (kg)', type: 'number' },
      { key: 'price', label: 'Rate / std piece', type: 'money' },
      { key: 'amount', label: 'Amount', type: 'money' },
      { key: 'due_date', label: 'Needed by', type: 'date' },
    ],
  },
  purchase_return: {
    title: 'Purchase return',
    plural: 'Purchase returns',
    subtitle: 'Leftover material sent back to the supplier. Made from a received purchase order with "Return leftover"; "Send back" takes it out of stock.',
    source: 'purchase_returns',
    key: 'order_no',
    label: 'supplier_name',
    lines: [{ title: 'Lines', entity: 'purchase_return_line', field: 'order_no' }],
    actions: [{ id: 'ship', label: 'Send back' }],
    fields: [
      { key: 'order_no', label: 'Return' },
      link('po_no', 'Purchase order', 'purchase_order'),
      supplierLink,
      { key: 'materials', label: 'Materials' },
      { key: 'lines_count', label: 'Lines', type: 'number' },
      { key: 'amount', label: 'Value', type: 'money' },
      { key: 'return_date', label: 'Return date', type: 'date' },
      status,
    ],
  },
  purchase_return_line: {
    plural: 'Purchase return lines',
    subtitle: 'Material going back: mm² for plates, mm for tubes.',
    source: 'purchase_return_lines',
    key: 'id',
    fields: [
      link('order_no', 'Return', 'purchase_return'),
      { key: 'line', label: '#', type: 'number' },
      itemLink('item_code', 'Material'),
      { key: 'description', label: 'Description' },
      { key: 'qty', label: 'Quantity', type: 'number' },
      { key: 'uom', label: 'UoM' },
      { key: 'std_pieces', label: 'In standard pieces', type: 'number' },
      { key: 'price', label: 'Rate / std piece', type: 'money' },
      { key: 'amount', label: 'Value', type: 'money' },
    ],
  },
  supplier_price: {
    plural: 'Supplier prices',
    subtitle: 'What each supplier charges per item, and how long they take. MRP orders from the cheapest.',
    source: 'v_supplier_prices',
    key: 'id',
    fields: [
      supplierLink,
      itemLink('item_code', 'Item'),
      { key: 'description', label: 'Description' },
      { key: 'price', label: 'Price', type: 'money' },
      { key: 'uom', label: 'Per' },
      { key: 'lead_time_days', label: 'Lead time (days)', type: 'number' },
    ],
  },
  goods_receipt: {
    title: 'Goods receipt',
    plural: 'Goods receipts',
    subtitle: 'Deliveries received from suppliers against purchase orders (GRN). Each one added its material to stock (mm² for plates, mm for tubes).',
    source: 'v_goods_receipts',
    key: 'no',
    label: 'supplier_name',
    fields: [
      { key: 'no', label: 'Receipt' },
      link('po_no', 'Purchase order', 'purchase_order'),
      supplierLink,
      { key: 'materials', label: 'Materials' },
      { key: 'receipt_date', label: 'Received on', type: 'date' },
      link('warehouse', 'Warehouse', 'warehouse'),
      status,
    ],
  },

  // Warehousing
  transfer: {
    title: 'Transfer',
    plural: 'Transfers',
    subtitle: 'Stock moved between warehouses.',
    source: 'transfers',
    key: 'no',
    lines: [docLines],
    actions: [{ id: 'dispatch', label: 'Dispatch' }, { id: 'receive', label: 'Receive' }],
    fields: [
      { key: 'no', label: 'Transfer' },
      link('from_warehouse', 'From', 'warehouse'),
      link('to_warehouse', 'To', 'warehouse'),
      { key: 'transfer_date', label: 'Date', type: 'date' },
      status,
    ],
  },
  warehouse: {
    title: 'Warehouse',
    plural: 'Warehouses',
    subtitle: 'Where stock is kept.',
    source: 'warehouses',
    key: 'code',
    label: 'name',
    lines: [
      { title: 'Stock', entity: 'stock', field: 'warehouse' },
      { title: 'Goods receipts', entity: 'goods_receipt', field: 'warehouse' },
      { title: 'Shipments', entity: 'shipment', field: 'warehouse' },
      { title: 'Transfers out', entity: 'transfer', field: 'from_warehouse' },
      { title: 'Transfers in', entity: 'transfer', field: 'to_warehouse' },
    ],
    fields: [
      { key: 'code', label: 'Warehouse' },
      { key: 'name', label: 'Name' },
      { key: 'city', label: 'City' },
      { key: 'kind', label: 'Kind' },
    ],
  },

  // The lines of any document above (detail tab only, no session of its own)
  doc_line: {
    plural: 'Lines',
    subtitle: 'The items on this document.',
    source: 'v_doc_lines',
    key: 'id',
    fields: [
      { key: 'line', label: 'Line', type: 'number' },
      itemLink('item_code', 'Item'),
      { key: 'description', label: 'Description' },
      { key: 'qty', label: 'Quantity', type: 'number' },
      { key: 'uom', label: 'UoM' },
      { key: 'price', label: 'Price', type: 'money' },
      { key: 'amount', label: 'Amount', type: 'money' },
    ],
  },
}
