create table if not exists shops (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists storage_areas (
  id text primary key,
  shop_id text not null references shops(id),
  name text not null,
  sort_order integer not null default 0
);

create table if not exists vendors (
  id text primary key,
  shop_id text not null references shops(id),
  name text not null,
  order_days text[] not null default '{}',
  cadence text not null default 'weekly'
);

create table if not exists items (
  id text primary key,
  shop_id text not null references shops(id),
  storage_area_id text not null references storage_areas(id),
  vendor_id text references vendors(id),
  name text not null,
  shelf_order integer not null default 0,
  count_unit text not null,
  order_unit text,
  pack_size numeric(12, 3) not null default 1,
  on_hand numeric(12, 3) not null default 0,
  previous_count numeric(12, 3),
  par_level numeric(12, 3) not null default 0,
  reorder_threshold numeric(12, 3) not null default 0,
  reorder_quantity numeric(12, 3) not null default 0,
  unit_cost numeric(12, 4) not null default 0,
  expiration_date date,
  last_counted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists count_history (
  id text primary key,
  shop_id text not null references shops(id),
  item_id text not null references items(id),
  previous_count numeric(12, 3),
  new_count numeric(12, 3) not null,
  counted_at timestamptz not null default now(),
  counted_by_role text not null
);

create table if not exists waste_logs (
  id text primary key,
  shop_id text not null references shops(id),
  item_id text,
  item_name text not null,
  count_unit text not null,
  quantity numeric(12, 3) not null,
  reason text not null,
  note text,
  logged_at timestamptz not null default now(),
  logged_by_role text not null
);

create table if not exists orders (
  id text primary key,
  shop_id text not null references shops(id),
  vendor_id text not null references vendors(id),
  status text not null,
  placed_at timestamptz,
  received_at timestamptz,
  placed_by_role text,
  received_by_role text
);

create table if not exists order_lines (
  id text primary key,
  order_id text not null references orders(id),
  item_id text not null references items(id),
  item_name text not null,
  count_unit text not null,
  order_unit text,
  pack_size numeric(12, 3) not null default 1,
  order_qty numeric(12, 3) not null,
  expected_count_qty numeric(12, 3) not null,
  unit_cost numeric(12, 4) not null default 0,
  received_order_qty numeric(12, 3),
  received_count_qty numeric(12, 3),
  received_expiration date
);

create table if not exists user_prefs (
  sub text primary key,
  role text not null default 'manager',
  shop_id text references shops(id)
);

create index if not exists storage_areas_shop_idx on storage_areas (shop_id, sort_order);
create index if not exists vendors_shop_idx on vendors (shop_id);
create index if not exists items_shop_area_idx on items (shop_id, storage_area_id, shelf_order);
create index if not exists items_shop_vendor_idx on items (shop_id, vendor_id);
create index if not exists waste_logs_shop_logged_idx on waste_logs (shop_id, logged_at desc);
create index if not exists orders_shop_status_idx on orders (shop_id, status);
create index if not exists order_lines_order_idx on order_lines (order_id);
create index if not exists count_history_item_idx on count_history (item_id, counted_at desc);
