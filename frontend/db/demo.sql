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
  uom            text not null default 'EA', -- raw material: mm² (plate, by area) or mm (tube, by length)
  lead_time_days int  not null default 0,
  std_length     numeric, -- raw material: the size the supplier sells (mm), from the BOM upload
  std_width      numeric,
  std_thickness  numeric,
  std_weight_kg  numeric  -- weight of one standard piece; empty until the client gives it
);

-- on_hand: pieces for finished goods and parts, total mm² for plates, total mm for tubes
create table stock (
  item_code text not null references items (code),
  warehouse text not null,
  on_hand   numeric not null default 0,
  primary key (item_code, warehouse)
);

-- One row of the client's BOM sheet. With `material`: a part cut from it; without: a sub-assembly.
create table bom_lines (
  id             serial primary key,
  parent_code    text not null references items (code),
  component_code text not null references items (code),
  qty_per        numeric not null check (qty_per > 0),
  description    text,
  material       text references items (code),
  thickness      numeric,
  width          numeric, -- empty or 1 = tube / section (by length)
  length         numeric,
  wastage        numeric not null default 0, -- 0.1 = 10%
  cut_allowance  numeric not null default 0, -- mm per cut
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

-- Seed (matches root CLAUDE.md §7: the client's SR130 beam) ---------------------------------------
-- Standard sizes and prices are test values until the client gives real ones.

insert into items (code, description, item_type, item_group, uom, lead_time_days, std_length, std_width, std_thickness) values
  ('SR130',          'Beam',               'Make', 'Finished goods', 'EA',  5, null,  null, null),
  ('a2295',          'TSR200x100x4.0',     'Make', 'Parts',          'EA',  0, null,  null, null),
  ('a2450',          'TSR200x100x4.0',     'Make', 'Parts',          'EA',  0, null,  null, null),
  ('pl2938',         'pl12*207',           'Make', 'Parts',          'EA',  0, null,  null, null),
  ('pl2939',         'pl12*135',           'Make', 'Parts',          'EA',  0, null,  null, null),
  ('pl2940',         'pl10*54',            'Make', 'Parts',          'EA',  0, null,  null, null),
  ('pl2941',         'pl12*120',           'Make', 'Parts',          'EA',  0, null,  null, null),
  ('pl2943',         'pl8*207',            'Make', 'Parts',          'EA',  0, null,  null, null),
  ('TSR200x100x4.0', 'Tube 200x100x4.0',   'Buy',  'Tubes',          'mm',  0, 12000, null, 4),
  ('pl12',           'Plate 12 mm',        'Buy',  'Plates',         'mm²', 0, 3000,  1250, 12),
  ('pl10',           'Plate 10 mm',        'Buy',  'Plates',         'mm²', 0, 3000,  1250, 10),
  ('pl8',            'Plate 8 mm',         'Buy',  'Plates',         'mm²', 0, 3000,  1250, 8);

insert into stock (item_code, warehouse, on_hand) values
  ('SR130', 'WH-MAIN', 0), ('TSR200x100x4.0', 'WH-MAIN', 0), ('pl12', 'WH-MAIN', 0), ('pl10', 'WH-MAIN', 0), ('pl8', 'WH-MAIN', 0);

insert into bom_lines (parent_code, component_code, qty_per, description, material, thickness, width, length, wastage) values
  ('SR130', 'a2295',  1, 'TSR200x100x4.0', 'TSR200x100x4.0',  4,   1, 3825, 0),
  ('SR130', 'a2450',  2, 'TSR200x100x4.0', 'TSR200x100x4.0',  4,   1,  242, 0),
  ('SR130', 'pl2938', 1, 'pl12*207',       'pl12',           12, 207,  250, 0.1),
  ('SR130', 'pl2939', 1, 'pl12*135',       'pl12',           12, 135,  207, 0.1),
  ('SR130', 'pl2940', 1, 'pl10*54',        'pl10',           10,  54,  135, 0.1),
  ('SR130', 'pl2941', 1, 'pl12*120',       'pl12',           12, 120,  207, 0.1),
  ('SR130', 'pl2943', 2, 'pl8*207',        'pl8',             8, 207,  250, 0.1);

insert into customers (code, name, city, state, payment_terms) values
  ('C-1001', 'Apex Controls',       'Bengaluru', 'Karnataka',   'Net 30'),
  ('C-1002', 'Northline Systems',   'Pune',      'Maharashtra', 'Net 45'),
  ('C-1003', 'Meridian Automation', 'Chennai',   'Tamil Nadu',  'Net 30'),
  ('C-1004', 'Bluepeak Energy',     'Hyderabad', 'Telangana',   'Net 60');

insert into suppliers (code, name, city, state, payment_terms) values
  ('S-2001', 'Test Plate Supplier', 'Pune',   'Maharashtra',  'Net 30'),
  ('S-2002', 'Test Tube Supplier',  'Raipur', 'Chhattisgarh', 'Net 45');

insert into warehouses (code, name, city, kind) values
  ('WH-MAIN', 'Main Store',      'Bengaluru', 'Stores'),
  ('WH-SHOP', 'Shop Floor',      'Bengaluru', 'Production'),
  ('WH-FG',   'Finished Goods',  'Bengaluru', 'Finished goods'),
  ('WH-QC',   'Quality Hold',    'Bengaluru', 'Quarantine');

-- price = per standard piece (one sheet / one bar); a cut piece is charged pro rata
insert into supplier_prices (supplier_code, item_code, price, lead_time_days) values
  ('S-2001', 'pl12', 39500, 10), ('S-2001', 'pl10', 33000, 10), ('S-2001', 'pl8', 26500, 10),
  ('S-2002', 'TSR200x100x4.0', 21800, 7);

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
  ('SO-26-00012', 'C-1001', 'QT-26-00031', '2026-11-25', '2027-02-15', 'Confirmed'),
  ('SO-26-00013', 'C-1002', 'QT-26-00032', '2026-11-28', '2027-01-25', 'Confirmed');

insert into demand (id, customer_code, item_code, qty, due_date, sales_order_no) values
  ('DEM-001', 'C-1001', 'SR130', 500, '2027-02-15', 'SO-26-00012');

insert into shipments (no, sales_order_no, customer_code, ship_date, warehouse, status) values
  ('SH-26-00004', 'SO-26-00008', 'C-1003', '2026-10-19', 'WH-FG', 'Shipped'),
  ('SH-26-00006', 'SO-26-00012', 'C-1001', '2027-01-14', 'WH-FG', 'Planned');

-- Procure-to-pay: requisition -> purchase order -> goods receipt. Purchase orders and receipts come from MRP (src/demo).
insert into purchase_requisitions (no, item_code, qty, need_date, requested_by, po_no, status) values
  ('PR-26-00019', 'pl8',  6000000, '2027-01-10', 'Maintenance', null, 'Draft'),
  ('PR-26-00020', 'pl10', 3000000, '2027-01-05', 'Tool room',   null, 'Approved');

insert into transfers (no, from_warehouse, to_warehouse, transfer_date, status) values
  ('TR-26-00003', 'WH-MAIN', 'WH-QC', '2026-11-30', 'Received'),
  ('TR-26-00004', 'WH-MAIN', 'WH-FG', '2026-12-12', 'Draft');

insert into doc_lines (doc_no, line, item_code, qty, price) values
  ('QT-26-00027', 1, 'SR130',  30, 13200),
  ('QT-26-00029', 1, 'SR130',   6, 18500),
  ('QT-26-00031', 1, 'SR130', 500, 18500),
  ('QT-26-00032', 1, 'SR130',  20, 12900),
  ('QT-26-00034', 1, 'SR130',  40, 12900),
  ('QT-26-00035', 1, 'SR130',  12, 18500),
  ('SO-26-00008', 1, 'SR130',   6, 18500),
  ('SO-26-00012', 1, 'SR130', 500, 18500),
  ('SO-26-00013', 1, 'SR130',  20, 12900),
  ('SH-26-00004', 1, 'SR130',   6, 18500),
  ('SH-26-00006', 1, 'SR130', 500, 18500),
  ('TR-26-00003', 1, 'pl12', 6000000, null),
  ('TR-26-00004', 1, 'SR130', 10, null);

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
