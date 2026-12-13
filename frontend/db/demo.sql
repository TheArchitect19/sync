-- SyncOne demo data (invented). Not the product data model: simple tables so the UI can show real rows.
-- Run once with `pnpm db:setup` (uses SYNCONE_DATABASE_URL), or paste into the Supabase SQL editor.
-- Safe to re-run (drops and recreates). The app reads it read-only through server/demo-db.ts;
-- the row level security below also keeps Supabase's public API read-only.

begin;

drop view if exists v_demand, v_bom_lines, v_stock, v_supplier_prices, v_quotations, v_sales_orders,
  v_purchase_requisitions, v_purchase_orders, v_goods_receipts, v_shipments, v_doc_lines;
drop table if exists doc_lines, transfers, shipments, goods_receipts, purchase_orders, purchase_requisitions,
  sales_orders, quotations, supplier_prices, warehouses, demand, bom_lines, stock, customers, suppliers, items cascade;

create table items (
  code           text primary key,
  description    text not null,
  item_type      text not null check (item_type in ('Make', 'Buy')),
  item_group     text,
  uom            text not null default 'EA',
  lead_time_days int  not null default 0
);

create table stock (
  item_code text not null references items (code),
  warehouse text not null,
  on_hand   numeric not null default 0,
  primary key (item_code, warehouse)
);

create table bom_lines (
  id             serial primary key,
  parent_code    text not null references items (code),
  component_code text not null references items (code),
  qty_per        numeric not null check (qty_per > 0),
  unique (parent_code, component_code)
);

create table customers (
  code          text primary key,
  name          text not null,
  city          text,
  state         text,
  payment_terms text,
  status        text not null default 'Active'
);

create table suppliers (
  code          text primary key,
  name          text not null,
  city          text,
  state         text,
  payment_terms text,
  status        text not null default 'Active'
);

create table demand (
  id             text primary key,
  customer_code  text not null references customers (code),
  item_code      text not null references items (code),
  qty            numeric not null check (qty > 0),
  due_date       date not null,
  status         text not null default 'Open',
  sales_order_no text -- the sales order this demand comes from
);

-- Phase 4: order-to-cash and procure-to-pay documents ---------------------------------------------

create table warehouses (
  code text primary key,
  name text not null,
  city text,
  kind text
);

create table supplier_prices (
  id             serial primary key,
  supplier_code  text not null references suppliers (code),
  item_code      text not null references items (code),
  price          numeric not null,
  lead_time_days int not null,
  unique (supplier_code, item_code)
);

create table quotations (
  no            text primary key,
  customer_code text not null references customers (code),
  quote_date    date not null,
  valid_until   date not null,
  status        text not null
);

create table sales_orders (
  no            text primary key,
  customer_code text not null references customers (code),
  quotation_no  text references quotations (no),
  order_date    date not null,
  due_date      date not null,
  status        text not null
);

create table purchase_requisitions (
  no           text primary key,
  item_code    text not null references items (code),
  qty          numeric not null check (qty > 0),
  need_date    date not null,
  requested_by text not null,
  po_no        text,
  status       text not null
);

-- Earlier purchase orders. Orders released from MRP are added in the browser (src/demo/planning.ts).
create table purchase_orders (
  order_no       text primary key,
  supplier_code  text not null references suppliers (code),
  item_code      text not null references items (code),
  qty            numeric not null check (qty > 0),
  price          numeric not null,
  start_date     date not null, -- order date
  due_date       date not null,
  requisition_no text references purchase_requisitions (no),
  status         text not null
);

create table goods_receipts (
  no            text primary key,
  po_no         text not null references purchase_orders (order_no),
  supplier_code text not null references suppliers (code),
  receipt_date  date not null,
  warehouse     text not null references warehouses (code),
  status        text not null
);

create table shipments (
  no             text primary key,
  sales_order_no text not null references sales_orders (no),
  customer_code  text not null references customers (code),
  ship_date      date not null,
  warehouse      text not null references warehouses (code),
  status         text not null
);

create table transfers (
  no             text primary key,
  from_warehouse text not null references warehouses (code),
  to_warehouse   text not null references warehouses (code),
  transfer_date  date not null,
  status         text not null
);

-- Lines of every document above that has lines (doc_no = QT-, SO-, GR-, SH-, TR- number).
create table doc_lines (
  id        serial primary key,
  doc_no    text not null,
  line      int not null,
  item_code text not null references items (code),
  qty       numeric not null check (qty > 0),
  price     numeric, -- none on transfers
  unique (doc_no, line)
);

-- Seed (matches root CLAUDE.md §7) --------------------------------------------------------------

insert into items (code, description, item_type, item_group, uom, lead_time_days) values
  ('FG-1001', 'Control Panel Assembly',  'Make', 'Finished goods', 'EA',  5),
  ('FG-1002', 'Control Panel Lite',      'Make', 'Finished goods', 'EA',  4),
  ('SA-200',  'PCB Sub-Assembly',        'Make', 'Sub-assemblies', 'EA',  4),
  ('RM-301',  'Enclosure, ABS Grey',     'Buy',  'Mechanical',     'EA', 10),
  ('RM-302',  'Wiring Harness 12-pin',   'Buy',  'Electrical',     'EA',  7),
  ('RM-303',  'Screw M3x8, SS',          'Buy',  'Hardware',       'EA',  3),
  ('RM-304',  'LCD Display 4.3"',        'Buy',  'Electronics',    'EA', 21),
  ('RM-401',  'Bare PCB, 4-layer',       'Buy',  'Electronics',    'EA', 14),
  ('RM-402',  'Microcontroller, 32-bit', 'Buy',  'Electronics',    'EA', 30),
  ('RM-403',  'Resistor Kit',            'Buy',  'Electronics',    'KIT', 5);

insert into stock (item_code, warehouse, on_hand) values
  ('FG-1001', 'WH-MAIN', 10), ('FG-1002', 'WH-MAIN', 0), ('SA-200', 'WH-MAIN', 5),
  ('RM-301', 'WH-MAIN', 12), ('RM-302', 'WH-MAIN', 30), ('RM-303', 'WH-MAIN', 500),
  ('RM-304', 'WH-MAIN', 0), ('RM-401', 'WH-MAIN', 0), ('RM-402', 'WH-MAIN', 20), ('RM-403', 'WH-MAIN', 40);

insert into bom_lines (parent_code, component_code, qty_per) values
  ('FG-1001', 'SA-200', 1), ('FG-1001', 'RM-301', 1), ('FG-1001', 'RM-302', 2), ('FG-1001', 'RM-303', 8), ('FG-1001', 'RM-304', 1),
  ('SA-200',  'RM-401', 1), ('SA-200',  'RM-402', 1), ('SA-200',  'RM-403', 1),
  ('FG-1002', 'SA-200', 1), ('FG-1002', 'RM-301', 1), ('FG-1002', 'RM-302', 1), ('FG-1002', 'RM-303', 6);

insert into customers (code, name, city, state, payment_terms) values
  ('C-1001', 'Apex Controls',       'Bengaluru', 'Karnataka',   'Net 30'),
  ('C-1002', 'Northline Systems',   'Pune',      'Maharashtra', 'Net 45'),
  ('C-1003', 'Meridian Automation', 'Chennai',   'Tamil Nadu',  'Net 30'),
  ('C-1004', 'Bluepeak Energy',     'Hyderabad', 'Telangana',   'Net 60');

insert into suppliers (code, name, city, state, payment_terms) values
  ('S-2001', 'Aster Polymers',          'Ahmedabad', 'Gujarat',     'Net 30'),
  ('S-2002', 'Corelink Cables',         'Noida',     'Uttar Pradesh', 'Net 45'),
  ('S-2003', 'Fastline Hardware',       'Ludhiana',  'Punjab',      'Net 30'),
  ('S-2004', 'Brightview Displays',     'Chennai',   'Tamil Nadu',  'Net 60'),
  ('S-2005', 'Layerworks PCB',          'Bengaluru', 'Karnataka',   'Net 30'),
  ('S-2006', 'Silicon Bay Components',  'Mumbai',    'Maharashtra', 'Advance');

insert into warehouses (code, name, city, kind) values
  ('WH-MAIN', 'Main Store',      'Bengaluru', 'Stores'),
  ('WH-FG',   'Finished Goods',  'Bengaluru', 'Finished goods'),
  ('WH-QC',   'Quality Hold',    'Bengaluru', 'Quarantine');

insert into supplier_prices (supplier_code, item_code, price, lead_time_days) values
  ('S-2001', 'RM-301', 420, 10), ('S-2002', 'RM-302', 185, 7), ('S-2003', 'RM-303', 2.5, 3),
  ('S-2004', 'RM-304', 1650, 21), ('S-2005', 'RM-401', 780, 14), ('S-2006', 'RM-402', 310, 30),
  ('S-2006', 'RM-403', 95, 5), ('S-2002', 'RM-403', 102, 6);

-- Order-to-cash: quotation -> sales order -> demand (planning) -> shipment
insert into quotations (no, customer_code, quote_date, valid_until, status) values
  ('QT-26-00027', 'C-1004', '2026-09-15', '2026-10-15', 'Lost'),
  ('QT-26-00029', 'C-1003', '2026-10-02', '2026-10-31', 'Accepted'),
  ('QT-26-00031', 'C-1001', '2026-11-18', '2026-12-18', 'Accepted'),
  ('QT-26-00032', 'C-1002', '2026-11-20', '2026-12-20', 'Accepted'),
  ('QT-26-00034', 'C-1004', '2026-12-05', '2027-01-05', 'Sent'),
  ('QT-26-00035', 'C-1003', '2026-12-10', '2027-01-10', 'Draft');

insert into sales_orders (no, customer_code, quotation_no, order_date, due_date, status) values
  ('SO-26-00008', 'C-1003', 'QT-26-00029', '2026-10-06', '2026-10-20', 'Shipped'),
  ('SO-26-00012', 'C-1001', 'QT-26-00031', '2026-11-25', '2027-01-15', 'Confirmed'),
  ('SO-26-00013', 'C-1002', 'QT-26-00032', '2026-11-28', '2027-01-25', 'Confirmed');

insert into demand (id, customer_code, item_code, qty, due_date, sales_order_no) values
  ('DEM-001', 'C-1001', 'FG-1001', 50, '2027-01-15', 'SO-26-00012'),
  ('DEM-002', 'C-1002', 'FG-1002', 20, '2027-01-25', 'SO-26-00013');

insert into shipments (no, sales_order_no, customer_code, ship_date, warehouse, status) values
  ('SH-26-00004', 'SO-26-00008', 'C-1003', '2026-10-19', 'WH-FG', 'Shipped'),
  ('SH-26-00006', 'SO-26-00012', 'C-1001', '2027-01-14', 'WH-FG', 'Planned');

-- Procure-to-pay: requisition -> purchase order -> goods receipt
insert into purchase_requisitions (no, item_code, qty, need_date, requested_by, po_no, status) values
  ('PR-26-00015', 'RM-303', 1000, '2026-12-11', 'Stores',      'PO-26-00003', 'Ordered'),
  ('PR-26-00019', 'RM-302',   50, '2027-01-10', 'Maintenance', null,          'Draft'),
  ('PR-26-00020', 'RM-403',   20, '2027-01-05', 'R&D lab',     null,          'Approved');

-- Received or not needed by the demo demand, so the MRP result (CLAUDE.md §7) is unchanged.
insert into purchase_orders (order_no, supplier_code, item_code, qty, price, start_date, due_date, requisition_no, status) values
  ('PO-26-00001', 'S-2005', 'RM-401',   40, 780, '2026-09-01', '2026-09-15', null,          'Received'),
  ('PO-26-00002', 'S-2006', 'RM-402',   60, 310, '2026-08-20', '2026-09-19', null,          'Received'),
  ('PO-26-00003', 'S-2003', 'RM-303', 1000, 2.5, '2026-12-08', '2026-12-11', 'PR-26-00015', 'Open');

insert into goods_receipts (no, po_no, supplier_code, receipt_date, warehouse, status) values
  ('GR-26-00007', 'PO-26-00001', 'S-2005', '2026-09-14', 'WH-MAIN', 'Posted'),
  ('GR-26-00008', 'PO-26-00002', 'S-2006', '2026-09-18', 'WH-MAIN', 'Posted'),
  ('GR-26-00011', 'PO-26-00003', 'S-2003', '2026-12-11', 'WH-MAIN', 'Draft');

insert into transfers (no, from_warehouse, to_warehouse, transfer_date, status) values
  ('TR-26-00003', 'WH-MAIN', 'WH-QC', '2026-11-30', 'Received'),
  ('TR-26-00004', 'WH-MAIN', 'WH-FG', '2026-12-12', 'Draft');

insert into doc_lines (doc_no, line, item_code, qty, price) values
  ('QT-26-00027', 1, 'FG-1002', 30, 13200),
  ('QT-26-00029', 1, 'FG-1001',  6, 18500),
  ('QT-26-00031', 1, 'FG-1001', 50, 18500),
  ('QT-26-00032', 1, 'FG-1002', 20, 12900),
  ('QT-26-00034', 1, 'FG-1002', 40, 12900), ('QT-26-00034', 2, 'RM-302', 40, 240),
  ('QT-26-00035', 1, 'FG-1001', 12, 18500),
  ('SO-26-00008', 1, 'FG-1001',  6, 18500),
  ('SO-26-00012', 1, 'FG-1001', 50, 18500),
  ('SO-26-00013', 1, 'FG-1002', 20, 12900),
  ('SH-26-00004', 1, 'FG-1001',  6, 18500),
  ('SH-26-00006', 1, 'FG-1001', 50, 18500),
  ('GR-26-00007', 1, 'RM-401',  40, 780),
  ('GR-26-00008', 1, 'RM-402',  60, 310),
  ('GR-26-00011', 1, 'RM-303', 1000, 2.5),
  ('TR-26-00003', 1, 'RM-301',  2, null),
  ('TR-26-00004', 1, 'FG-1001', 10, null);

-- Read views: joins done here so the UI only formats --------------------------------------------

create view v_stock with (security_invoker = true) as
  select s.item_code || '@' || s.warehouse as id, s.item_code, i.description, i.item_type, s.warehouse, s.on_hand, i.uom
  from stock s join items i on i.code = s.item_code;

create view v_bom_lines with (security_invoker = true) as
  select b.id, b.parent_code, p.description as parent_description, b.component_code,
         c.description as component_description, b.qty_per, c.uom, c.item_type as component_type, c.lead_time_days
  from bom_lines b
  join items p on p.code = b.parent_code
  join items c on c.code = b.component_code;

create view v_demand with (security_invoker = true) as
  select d.id, d.customer_code, cu.name as customer_name, d.item_code, i.description as item_description,
         d.qty, i.uom, d.due_date, d.status, d.sales_order_no
  from demand d
  join customers cu on cu.code = d.customer_code
  join items i on i.code = d.item_code;

create view v_supplier_prices with (security_invoker = true) as
  select p.id, p.supplier_code, s.name as supplier_name, p.item_code, i.description, p.price, i.uom, p.lead_time_days
  from supplier_prices p
  join suppliers s on s.code = p.supplier_code
  join items i on i.code = p.item_code;

create view v_doc_lines with (security_invoker = true) as
  select l.id, l.doc_no, l.line, l.item_code, i.description, l.qty, i.uom, l.price, l.qty * l.price as amount
  from doc_lines l join items i on i.code = l.item_code;

create view v_quotations with (security_invoker = true) as
  select q.no, q.customer_code, c.name as customer_name, q.quote_date, q.valid_until,
         (select sum(l.qty * l.price) from doc_lines l where l.doc_no = q.no) as amount, q.status
  from quotations q join customers c on c.code = q.customer_code;

create view v_sales_orders with (security_invoker = true) as
  select o.no, o.customer_code, c.name as customer_name, o.quotation_no, o.order_date, o.due_date,
         (select sum(l.qty * l.price) from doc_lines l where l.doc_no = o.no) as amount, o.status
  from sales_orders o join customers c on c.code = o.customer_code;

create view v_purchase_requisitions with (security_invoker = true) as
  select r.no, r.item_code, i.description, r.qty, i.uom, r.need_date, r.requested_by, r.po_no, r.status
  from purchase_requisitions r join items i on i.code = r.item_code;

-- Same columns as the orders released from MRP (src/demo/planning.ts), so both show in one list.
create view v_purchase_orders with (security_invoker = true) as
  select o.order_no, o.supplier_code, s.name as supplier_name, o.item_code, i.description, o.qty, i.uom, o.price,
         o.qty * o.price as amount, o.start_date, o.due_date, o.requisition_no,
         null::text as planned_order, null::text as peg, o.status
  from purchase_orders o
  join suppliers s on s.code = o.supplier_code
  join items i on i.code = o.item_code;

create view v_goods_receipts with (security_invoker = true) as
  select g.no, g.po_no, g.supplier_code, s.name as supplier_name, g.receipt_date, g.warehouse, g.status
  from goods_receipts g join suppliers s on s.code = g.supplier_code;

create view v_shipments with (security_invoker = true) as
  select h.no, h.sales_order_no, h.customer_code, c.name as customer_name, h.ship_date, h.warehouse, h.status
  from shipments h join customers c on c.code = h.customer_code;

-- Read-only access for the browser ----------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['items', 'stock', 'bom_lines', 'customers', 'suppliers', 'demand', 'warehouses',
    'supplier_prices', 'quotations', 'sales_orders', 'purchase_requisitions', 'purchase_orders', 'goods_receipts',
    'shipments', 'transfers', 'doc_lines']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "demo read" on %I for select to anon, authenticated using (true)', t);
  end loop;
  foreach t in array array['v_stock', 'v_bom_lines', 'v_demand', 'v_supplier_prices', 'v_doc_lines', 'v_quotations',
    'v_sales_orders', 'v_purchase_requisitions', 'v_purchase_orders', 'v_goods_receipts', 'v_shipments']
  loop
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select on %I to anon, authenticated', t);
  end loop;
end $$;

revoke all on items, stock, bom_lines, customers, suppliers, demand, warehouses, supplier_prices, quotations, sales_orders,
  purchase_requisitions, purchase_orders, goods_receipts, shipments, transfers, doc_lines from anon, authenticated;
grant select on items, stock, bom_lines, customers, suppliers, demand, warehouses, supplier_prices, quotations, sales_orders,
  purchase_requisitions, purchase_orders, goods_receipts, shipments, transfers, doc_lines to anon, authenticated;

commit;
