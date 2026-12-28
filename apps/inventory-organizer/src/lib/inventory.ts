import { randomUUID } from "node:crypto";
import { sql, withTransaction } from "./db";
import {
  countedToday,
  daysUntil,
  isExpiringSoon,
  startOfToday,
  startOfWeek,
  todayISO,
  weekdayName,
} from "./dates";
import { num, roundQty } from "./numbers";
import { seedIfEmpty } from "./seed";
import type {
  Item,
  OrderLine,
  PurchaseOrder,
  ReorderSuggestion,
  Role,
  Shop,
  StorageArea,
  Vendor,
  WasteEntry,
} from "./types";
import { DEFAULT_AREAS, WASTE_REASONS } from "./types";

let ready: Promise<void> | null = null;

export async function ensureReady(): Promise<void> {
  ready ??= (async () => {
    await sql("select 1");
    await seedIfEmpty();
  })().catch((error: unknown) => {
    ready = null;
    throw error;
  });
  await ready;
}

type ItemRow = {
  id: string;
  shop_id: string;
  storage_area_id: string;
  storage_area_name: string;
  vendor_id: string | null;
  vendor_name: string | null;
  name: string;
  shelf_order: number;
  count_unit: string;
  order_unit: string | null;
  pack_size: unknown;
  on_hand: unknown;
  previous_count: unknown;
  par_level: unknown;
  reorder_threshold: unknown;
  reorder_quantity: unknown;
  unit_cost: unknown;
  expiration_date: string | Date | null;
  last_counted_at: string | Date | null;
};

function asISODate(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function asISOTime(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function mapItem(row: ItemRow, role: Role): Item {
  const onHand = num(row.on_hand);
  const reorderThreshold = num(row.reorder_threshold);
  const expirationDate = asISODate(row.expiration_date);
  const lastCountedAt = asISOTime(row.last_counted_at);
  const days = daysUntil(expirationDate);
  const item: Item = {
    id: row.id,
    shopId: row.shop_id,
    storageAreaId: row.storage_area_id,
    storageAreaName: row.storage_area_name,
    vendorId: row.vendor_id,
    vendorName: row.vendor_name,
    name: row.name,
    shelfOrder: Number(row.shelf_order),
    countUnit: row.count_unit,
    orderUnit: row.order_unit,
    packSize: num(row.pack_size, 1) || 1,
    onHand,
    previousCount: row.previous_count === null || row.previous_count === undefined ? null : num(row.previous_count),
    parLevel: num(row.par_level),
    reorderThreshold,
    reorderQuantity: num(row.reorder_quantity),
    expirationDate,
    lastCountedAt,
    expiringSoon: isExpiringSoon(expirationDate),
    expired: days !== null && days < 0,
    lowStock: onHand <= reorderThreshold,
    countedToday: countedToday(lastCountedAt, startOfToday()),
  };
  if (role === "manager") item.unitCost = num(row.unit_cost);
  return item;
}

const ITEM_SELECT = `
  select i.id, i.shop_id, i.storage_area_id, a.name as storage_area_name, i.vendor_id, v.name as vendor_name,
         i.name, i.shelf_order, i.count_unit, i.order_unit, i.pack_size, i.on_hand, i.previous_count,
         i.par_level, i.reorder_threshold, i.reorder_quantity, i.unit_cost, i.expiration_date::text as expiration_date,
         i.last_counted_at
  from items i
  join storage_areas a on a.id = i.storage_area_id
  left join vendors v on v.id = i.vendor_id
`;

export async function listShops(): Promise<Shop[]> {
  return sql<Shop>("select id, name from shops order by created_at asc, name asc");
}

export async function createShop(name: string): Promise<Shop> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Shop name is required");
  const id = `shop_${randomUUID()}`;
  await sql("insert into shops (id, name) values ($1, $2)", [id, trimmed.slice(0, 80)]);
  for (const [index, areaName] of DEFAULT_AREAS.entries()) {
    await sql(
      "insert into storage_areas (id, shop_id, name, sort_order) values ($1, $2, $3, $4)",
      [`area_${randomUUID()}`, id, areaName, index + 1],
    );
  }
  return { id, name: trimmed.slice(0, 80) };
}

export async function listAreas(shopId: string): Promise<StorageArea[]> {
  const areas = await sql<{ id: string; shop_id: string; name: string; sort_order: number }>(
    "select id, shop_id, name, sort_order from storage_areas where shop_id = $1 order by sort_order, name",
    [shopId],
  );
  const items = await listItems(shopId, "manager");
  return areas.map((area) => {
    const areaItems = items.filter((item) => item.storageAreaId === area.id);
    return {
      id: area.id,
      shopId: area.shop_id,
      name: area.name,
      sortOrder: Number(area.sort_order),
      itemCount: areaItems.length,
      countedToday: areaItems.filter((item) => item.countedToday).length,
      lowStockCount: areaItems.filter((item) => item.lowStock).length,
    };
  });
}

export async function renameArea(shopId: string, areaId: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Area name is required");
  const result = await sql<{ id: string }>(
    "update storage_areas set name = $1 where id = $2 and shop_id = $3 returning id",
    [trimmed.slice(0, 40), areaId, shopId],
  );
  if (!result[0]) throw new Error("Storage area not found");
}

export async function listVendors(shopId: string): Promise<Vendor[]> {
  const today = weekdayName();
  const rows = await sql<{ id: string; shop_id: string; name: string; order_days: string[] | string; cadence: string }>(
    "select id, shop_id, name, order_days, cadence from vendors where shop_id = $1 order by name",
    [shopId],
  );
  return rows.map((row) => {
    const orderDays = Array.isArray(row.order_days)
      ? row.order_days
      : String(row.order_days ?? "")
          .replace(/[{}]/g, "")
          .split(",")
          .map((day) => day.trim())
          .filter(Boolean);
    return {
      id: row.id,
      shopId: row.shop_id,
      name: row.name,
      orderDays,
      cadence: row.cadence,
      dueToday: orderDays.includes(today),
    };
  });
}

export async function upsertVendor(
  shopId: string,
  input: { id?: string; name: string; orderDays: string[]; cadence?: string },
): Promise<Vendor> {
  const name = input.name.trim();
  if (!name) throw new Error("Vendor name is required");
  const days = input.orderDays.filter(Boolean);
  const cadence = (input.cadence ?? "weekly").trim() || "weekly";
  if (input.id) {
    const updated = await sql<{ id: string }>(
      "update vendors set name = $1, order_days = $2, cadence = $3 where id = $4 and shop_id = $5 returning id",
      [name.slice(0, 80), days, cadence, input.id, shopId],
    );
    if (!updated[0]) throw new Error("Vendor not found");
  } else {
    await sql(
      "insert into vendors (id, shop_id, name, order_days, cadence) values ($1, $2, $3, $4, $5)",
      [`vendor_${randomUUID()}`, shopId, name.slice(0, 80), days, cadence],
    );
  }
  const vendors = await listVendors(shopId);
  const match = vendors.find((vendor) => vendor.name === name.slice(0, 80) || vendor.id === input.id);
  if (!match) throw new Error("Vendor save failed");
  return match;
}

export async function listItems(
  shopId: string,
  role: Role,
  filters: { areaId?: string; vendorId?: string; q?: string } = {},
): Promise<Item[]> {
  const rows = await sql<ItemRow>(
    `${ITEM_SELECT}
     where i.shop_id = $1
       and ($2::text is null or i.storage_area_id = $2)
       and ($3::text is null or i.vendor_id = $3)
       and ($4::text is null or i.name ilike '%' || $4 || '%')
     order by a.sort_order, i.shelf_order, i.name`,
    [shopId, filters.areaId ?? null, filters.vendorId ?? null, filters.q?.trim() || null],
  );
  return rows.map((row) => mapItem(row, role));
}

export async function getItem(shopId: string, itemId: string, role: Role): Promise<Item | null> {
  const rows = await sql<ItemRow>(`${ITEM_SELECT} where i.shop_id = $1 and i.id = $2`, [shopId, itemId]);
  return rows[0] ? mapItem(rows[0], role) : null;
}

export type ItemInput = {
  name: string;
  storageAreaId: string;
  shelfOrder?: number;
  countUnit: string;
  orderUnit?: string | null;
  packSize?: number;
  onHand?: number;
  parLevel: number;
  reorderThreshold: number;
  reorderQuantity: number;
  vendorId?: string | null;
  unitCost?: number;
  expirationDate?: string | null;
};

async function assertArea(shopId: string, areaId: string): Promise<void> {
  const rows = await sql<{ id: string }>("select id from storage_areas where id = $1 and shop_id = $2", [areaId, shopId]);
  if (!rows[0]) throw new Error("Storage area not found");
}

async function assertVendor(shopId: string, vendorId: string | null | undefined): Promise<void> {
  if (!vendorId) return;
  const rows = await sql<{ id: string }>("select id from vendors where id = $1 and shop_id = $2", [vendorId, shopId]);
  if (!rows[0]) throw new Error("Vendor not found");
}

export async function createItem(shopId: string, input: ItemInput): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error("Item name is required");
  if (!input.countUnit.trim()) throw new Error("Count unit is required");
  await assertArea(shopId, input.storageAreaId);
  await assertVendor(shopId, input.vendorId);
  const maxRows = await sql<{ max: number | null }>(
    "select max(shelf_order) as max from items where shop_id = $1 and storage_area_id = $2",
    [shopId, input.storageAreaId],
  );
  const shelf = input.shelfOrder ?? Number(maxRows[0]?.max ?? 0) + 1;
  const id = `item_${randomUUID()}`;
  await sql(
    `insert into items (
      id, shop_id, storage_area_id, vendor_id, name, shelf_order, count_unit, order_unit, pack_size,
      on_hand, previous_count, par_level, reorder_threshold, reorder_quantity, unit_cost, expiration_date
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [
      id,
      shopId,
      input.storageAreaId,
      input.vendorId || null,
      name.slice(0, 80),
      shelf,
      input.countUnit.trim().slice(0, 24),
      input.orderUnit?.trim() || null,
      input.orderUnit?.trim() ? Math.max(num(input.packSize, 1), 0.001) : 1,
      Math.max(num(input.onHand), 0),
      null,
      Math.max(num(input.parLevel), 0),
      Math.max(num(input.reorderThreshold), 0),
      Math.max(num(input.reorderQuantity), 0),
      Math.max(num(input.unitCost), 0),
      input.expirationDate || null,
    ],
  );
  return id;
}

export async function updateItem(shopId: string, itemId: string, input: ItemInput): Promise<void> {
  const existing = await getItem(shopId, itemId, "manager");
  if (!existing) throw new Error("Item not found");
  const name = input.name.trim();
  if (!name) throw new Error("Item name is required");
  await assertArea(shopId, input.storageAreaId);
  await assertVendor(shopId, input.vendorId);
  await sql(
    `update items set
      storage_area_id = $1, vendor_id = $2, name = $3, shelf_order = $4, count_unit = $5, order_unit = $6,
      pack_size = $7, par_level = $8, reorder_threshold = $9, reorder_quantity = $10, unit_cost = $11,
      expiration_date = $12, on_hand = $13
     where id = $14 and shop_id = $15`,
    [
      input.storageAreaId,
      input.vendorId || null,
      name.slice(0, 80),
      input.shelfOrder ?? existing.shelfOrder,
      input.countUnit.trim().slice(0, 24),
      input.orderUnit?.trim() || null,
      input.orderUnit?.trim() ? Math.max(num(input.packSize, 1), 0.001) : 1,
      Math.max(num(input.parLevel), 0),
      Math.max(num(input.reorderThreshold), 0),
      Math.max(num(input.reorderQuantity), 0),
      Math.max(num(input.unitCost, existing.unitCost ?? 0), 0),
      input.expirationDate || null,
      input.onHand === undefined ? existing.onHand : Math.max(num(input.onHand), 0),
      itemId,
      shopId,
    ],
  );
}

export async function deleteItem(shopId: string, itemId: string): Promise<void> {
  await withTransaction(async (query) => {
    const existing = await query<{ id: string }>("select id from items where id = $1 and shop_id = $2", [itemId, shopId]);
    if (!existing[0]) throw new Error("Item not found");
    await query("delete from count_history where item_id = $1", [itemId]);
    await query("update waste_logs set item_id = null where item_id = $1", [itemId]);
    await query("delete from order_lines where item_id = $1", [itemId]);
    await query("delete from items where id = $1 and shop_id = $2", [itemId, shopId]);
  });
}

export async function moveItem(shopId: string, itemId: string, direction: "up" | "down"): Promise<void> {
  const item = await getItem(shopId, itemId, "manager");
  if (!item) throw new Error("Item not found");
  const neighbor = await sql<{ id: string; shelf_order: number }>(
    direction === "up"
      ? `select id, shelf_order from items
         where shop_id = $1 and storage_area_id = $2 and shelf_order < $3
         order by shelf_order desc limit 1`
      : `select id, shelf_order from items
         where shop_id = $1 and storage_area_id = $2 and shelf_order > $3
         order by shelf_order asc limit 1`,
    [shopId, item.storageAreaId, item.shelfOrder],
  );
  if (!neighbor[0]) return;
  await withTransaction(async (query) => {
    await query("update items set shelf_order = $1 where id = $2", [neighbor[0].shelf_order, item.id]);
    await query("update items set shelf_order = $1 where id = $2", [item.shelfOrder, neighbor[0].id]);
  });
}

export async function saveCount(shopId: string, itemId: string, count: number, role: Role): Promise<Item> {
  if (!Number.isFinite(count) || count < 0) throw new Error("Count must be zero or more");
  const item = await getItem(shopId, itemId, role);
  if (!item) throw new Error("Item not found");
  const next = roundQty(count);
  await withTransaction(async (query) => {
    await query(
      `update items set previous_count = on_hand, on_hand = $1, last_counted_at = now()
       where id = $2 and shop_id = $3`,
      [next, itemId, shopId],
    );
    await query(
      `insert into count_history (id, shop_id, item_id, previous_count, new_count, counted_by_role)
       values ($1, $2, $3, $4, $5, $6)`,
      [`count_${randomUUID()}`, shopId, itemId, item.onHand, next, role],
    );
  });
  const updated = await getItem(shopId, itemId, role);
  if (!updated) throw new Error("Item not found");
  return updated;
}

export async function logWaste(
  shopId: string,
  input: { itemId: string; quantity: number; reason: string; note?: string },
  role: Role,
): Promise<WasteEntry> {
  const quantity = roundQty(input.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantity must be greater than zero");
  if (!WASTE_REASONS.includes(input.reason as (typeof WASTE_REASONS)[number])) {
    throw new Error("Pick a waste reason");
  }
  const item = await getItem(shopId, input.itemId, role);
  if (!item) throw new Error("Item not found");
  const id = `waste_${randomUUID()}`;
  const note = input.note?.trim().slice(0, 140) || null;
  await withTransaction(async (query) => {
    await query(
      `insert into waste_logs (id, shop_id, item_id, item_name, count_unit, quantity, reason, note, logged_by_role)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [id, shopId, item.id, item.name, item.countUnit, quantity, input.reason, note, role],
    );
    await query("update items set on_hand = greatest(on_hand - $1, 0) where id = $2 and shop_id = $3", [
      quantity,
      item.id,
      shopId,
    ]);
  });
  const rows = await sql<{
    id: string;
    item_id: string | null;
    item_name: string;
    count_unit: string;
    quantity: unknown;
    reason: string;
    note: string | null;
    logged_at: string | Date;
  }>("select id, item_id, item_name, count_unit, quantity, reason, note, logged_at from waste_logs where id = $1", [id]);
  return mapWaste(rows[0]);
}

function mapWaste(row: {
  id: string;
  item_id: string | null;
  item_name: string;
  count_unit: string;
  quantity: unknown;
  reason: string;
  note: string | null;
  logged_at: string | Date;
}): WasteEntry {
  return {
    id: row.id,
    itemId: row.item_id,
    itemName: row.item_name,
    countUnit: row.count_unit,
    quantity: num(row.quantity),
    reason: row.reason,
    note: row.note,
    loggedAt: asISOTime(row.logged_at) ?? new Date().toISOString(),
  };
}

export async function listWaste(shopId: string, range: "today" | "week"): Promise<WasteEntry[]> {
  const start = range === "week" ? startOfWeek() : startOfToday();
  const rows = await sql<{
    id: string;
    item_id: string | null;
    item_name: string;
    count_unit: string;
    quantity: unknown;
    reason: string;
    note: string | null;
    logged_at: string | Date;
  }>(
    `select id, item_id, item_name, count_unit, quantity, reason, note, logged_at
     from waste_logs where shop_id = $1 and logged_at >= $2
     order by logged_at desc`,
    [shopId, start.toISOString()],
  );
  return rows.map(mapWaste);
}

function neededCountQty(item: Item): number {
  if (item.onHand > item.reorderThreshold) return 0;
  const toPar = Math.max(item.parLevel - item.onHand, 0);
  return roundQty(Math.max(toPar, item.reorderQuantity));
}

function suggestedOrderQty(item: Item, needed: number): number {
  if (needed <= 0) return 0;
  if (!item.orderUnit) return needed;
  return Math.ceil(needed / (item.packSize || 1));
}

export async function listReorder(shopId: string, role: Role, areaId?: string): Promise<{
  dueVendors: Vendor[];
  groups: { vendor: Vendor; items: ReorderSuggestion[]; estimatedTotal?: number }[];
}> {
  const vendors = await listVendors(shopId);
  const items = await listItems(shopId, role, { areaId });
  const groups = vendors
    .map((vendor) => {
      const suggestions = items
        .filter((item) => item.vendorId === vendor.id && item.lowStock)
        .map((item) => {
          const needed = neededCountQty(item);
          const suggested = suggestedOrderQty(item, needed);
          const pack = item.orderUnit ? item.packSize : 1;
          const suggestion: ReorderSuggestion = {
            item,
            neededCountQty: needed,
            suggestedOrderQty: suggested,
            orderUnitLabel: item.orderUnit ?? item.countUnit,
          };
          if (role === "manager") {
            suggestion.estimatedCost = roundQty(suggested * pack * (item.unitCost ?? 0));
          }
          return suggestion;
        });
      const group: { vendor: Vendor; items: ReorderSuggestion[]; estimatedTotal?: number } = {
        vendor,
        items: suggestions,
      };
      if (role === "manager") {
        group.estimatedTotal = roundQty(suggestions.reduce((sum, row) => sum + (row.estimatedCost ?? 0), 0));
      }
      return group;
    })
    .filter((group) => group.items.length > 0 || group.vendor.dueToday);
  return {
    dueVendors: vendors.filter((vendor) => vendor.dueToday),
    groups,
  };
}

async function loadOrder(shopId: string, orderId: string, role: Role): Promise<PurchaseOrder | null> {
  const orders = await sql<{
    id: string;
    shop_id: string;
    vendor_id: string;
    vendor_name: string;
    status: "pending" | "received";
    placed_at: string | Date | null;
    received_at: string | Date | null;
  }>(
    `select o.id, o.shop_id, o.vendor_id, v.name as vendor_name, o.status, o.placed_at, o.received_at
     from orders o join vendors v on v.id = o.vendor_id
     where o.shop_id = $1 and o.id = $2`,
    [shopId, orderId],
  );
  if (!orders[0]) return null;
  const lines = await sql<{
    id: string;
    item_id: string;
    item_name: string;
    count_unit: string;
    order_unit: string | null;
    pack_size: unknown;
    order_qty: unknown;
    expected_count_qty: unknown;
    unit_cost: unknown;
    received_order_qty: unknown;
    received_count_qty: unknown;
    received_expiration: string | Date | null;
  }>("select * from order_lines where order_id = $1 order by item_name", [orderId]);
  const mapped: OrderLine[] = lines.map((line) => {
    const orderQty = num(line.order_qty);
    const pack = num(line.pack_size, 1) || 1;
    const unitCost = num(line.unit_cost);
    const mappedLine: OrderLine = {
      id: line.id,
      itemId: line.item_id,
      itemName: line.item_name,
      countUnit: line.count_unit,
      orderUnit: line.order_unit,
      packSize: pack,
      orderQty,
      expectedCountQty: num(line.expected_count_qty),
      receivedOrderQty: line.received_order_qty === null ? null : num(line.received_order_qty),
      receivedCountQty: line.received_count_qty === null ? null : num(line.received_count_qty),
      receivedExpiration: asISODate(line.received_expiration),
    };
    if (role === "manager") {
      mappedLine.unitCost = unitCost;
      mappedLine.lineCost = roundQty(orderQty * pack * unitCost);
    }
    return mappedLine;
  });
  const order: PurchaseOrder = {
    id: orders[0].id,
    shopId: orders[0].shop_id,
    vendorId: orders[0].vendor_id,
    vendorName: orders[0].vendor_name,
    status: orders[0].status,
    placedAt: asISOTime(orders[0].placed_at),
    receivedAt: asISOTime(orders[0].received_at),
    lines: mapped,
  };
  if (role === "manager") {
    order.totalCost = roundQty(mapped.reduce((sum, line) => sum + (line.lineCost ?? 0), 0));
  }
  return order;
}

export async function listPendingDeliveries(shopId: string, role: Role): Promise<PurchaseOrder[]> {
  const rows = await sql<{ id: string }>(
    "select id from orders where shop_id = $1 and status = 'pending' order by placed_at desc",
    [shopId],
  );
  const orders: PurchaseOrder[] = [];
  for (const row of rows) {
    const order = await loadOrder(shopId, row.id, role);
    if (order) orders.push(order);
  }
  return orders;
}

export async function getDelivery(shopId: string, orderId: string, role: Role): Promise<PurchaseOrder | null> {
  return loadOrder(shopId, orderId, role);
}

export async function placeOrder(
  shopId: string,
  vendorId: string,
  lines: { itemId: string; orderQty: number }[],
  role: Role,
): Promise<PurchaseOrder> {
  const vendor = (await listVendors(shopId)).find((row) => row.id === vendorId);
  if (!vendor) throw new Error("Vendor not found");
  const cleaned = lines
    .map((line) => ({ itemId: line.itemId, orderQty: roundQty(line.orderQty) }))
    .filter((line) => line.orderQty > 0);
  if (cleaned.length === 0) throw new Error("Add at least one item to the order");
  const orderId = `order_${randomUUID()}`;
  const resolved: { line: { itemId: string; orderQty: number }; item: Item }[] = [];
  for (const line of cleaned) {
    const item = await getItem(shopId, line.itemId, "manager");
    if (!item || item.vendorId !== vendorId) throw new Error("Item does not belong to this vendor");
    resolved.push({ line, item });
  }
  await withTransaction(async (query) => {
    await query(
      `insert into orders (id, shop_id, vendor_id, status, placed_at, placed_by_role)
       values ($1, $2, $3, 'pending', now(), $4)`,
      [orderId, shopId, vendorId, role],
    );
    for (const { line, item } of resolved) {
      const pack = item.orderUnit ? item.packSize : 1;
      await query(
        `insert into order_lines (
          id, order_id, item_id, item_name, count_unit, order_unit, pack_size, order_qty, expected_count_qty, unit_cost
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          `line_${randomUUID()}`,
          orderId,
          item.id,
          item.name,
          item.countUnit,
          item.orderUnit,
          pack,
          line.orderQty,
          roundQty(line.orderQty * pack),
          item.unitCost ?? 0,
        ],
      );
    }
  });
  const order = await loadOrder(shopId, orderId, role);
  if (!order) throw new Error("Order was not saved");
  return order;
}

export async function receiveDelivery(
  shopId: string,
  orderId: string,
  lines: { lineId: string; receivedOrderQty: number; expirationDate?: string | null }[],
  role: Role,
): Promise<PurchaseOrder> {
  const order = await loadOrder(shopId, orderId, role);
  if (!order) throw new Error("Delivery not found");
  if (order.status !== "pending") throw new Error("This delivery was already received");
  await withTransaction(async (query) => {
    for (const line of order.lines) {
      const incoming = lines.find((row) => row.lineId === line.id);
      const receivedOrderQty = roundQty(Math.max(num(incoming?.receivedOrderQty, line.orderQty), 0));
      const pack = line.orderUnit ? line.packSize : 1;
      const receivedCountQty = roundQty(receivedOrderQty * pack);
      const expiration = incoming?.expirationDate || null;
      await query(
        `update order_lines
         set received_order_qty = $1, received_count_qty = $2, received_expiration = $3
         where id = $4`,
        [receivedOrderQty, receivedCountQty, expiration, line.id],
      );
      await query("update items set on_hand = on_hand + $1 where id = $2 and shop_id = $3", [
        receivedCountQty,
        line.itemId,
        shopId,
      ]);
      if (expiration) {
        await query("update items set expiration_date = $1 where id = $2 and shop_id = $3", [
          expiration,
          line.itemId,
          shopId,
        ]);
      }
    }
    await query(
      `update orders set status = 'received', received_at = now(), received_by_role = $1
       where id = $2 and shop_id = $3`,
      [role, orderId, shopId],
    );
  });
  const updated = await loadOrder(shopId, orderId, role);
  if (!updated) throw new Error("Delivery not found");
  return updated;
}

export async function bootstrap(shopId: string, role: Role) {
  const [shops, areas, vendors, items, deliveries, wasteToday] = await Promise.all([
    listShops(),
    listAreas(shopId),
    listVendors(shopId),
    listItems(shopId, role),
    listPendingDeliveries(shopId, role),
    listWaste(shopId, "today"),
  ]);
  const shop = shops.find((row) => row.id === shopId) ?? shops[0];
  return {
    shop,
    shops,
    areas,
    vendors,
    items,
    expiring: items.filter((item) => item.expiringSoon),
    deliveries,
    wasteToday,
    today: todayISO(),
    weekday: weekdayName(),
  };
}
