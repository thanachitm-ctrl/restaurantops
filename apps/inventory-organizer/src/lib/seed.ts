import { sql } from "./db";
import { addDaysISO } from "./dates";

type SeedItem = {
  id: string;
  area: string;
  name: string;
  shelf: number;
  countUnit: string;
  orderUnit: string | null;
  packSize: number;
  onHand: number;
  previous: number;
  par: number;
  reorder: number;
  reorderQty: number;
  vendor: string;
  cost: number;
  expDays: number | null;
  countedDaysAgo: number | null;
};

type SeedVendor = {
  id: string;
  name: string;
  orderDays: string[];
};

type SeedShop = {
  id: string;
  name: string;
  areas: { id: string; name: string }[];
  vendors: SeedVendor[];
  items: SeedItem[];
  pending: {
    id: string;
    vendorId: string;
    lines: { itemId: string; orderQty: number }[];
  };
};

const shops: SeedShop[] = [
  {
    id: "shop_uds",
    name: "U Dessert Story",
    areas: [
      { id: "uds_walkin", name: "Walk-in" },
      { id: "uds_dry", name: "Dry Storage" },
      { id: "uds_bar", name: "Bar" },
      { id: "uds_freezer", name: "Freezer" },
    ],
    vendors: [
      { id: "uds_dairy", name: "Dairy Direct", orderDays: ["Sunday", "Wednesday"] },
      { id: "uds_pantry", name: "Asian Pantry Co", orderDays: ["Monday", "Thursday"] },
      { id: "uds_boba", name: "Boba Supply", orderDays: ["Tuesday", "Friday"] },
      { id: "uds_frozen", name: "Frozen Goods Co", orderDays: ["Saturday"] },
    ],
    items: [
      item("uds_milk", "uds_walkin", "Whole Milk", 1, "carton", "case", 6, 9, 8, 12, 6, 12, "uds_dairy", 4.25, 8, 1),
      item("uds_cream", "uds_walkin", "Heavy Cream", 2, "carton", "case", 12, 5, 6, 8, 4, 8, "uds_dairy", 5.5, 2, 0),
      item("uds_mango", "uds_walkin", "Fresh Mangoes", 3, "lb", "case", 10, 7, 10, 15, 8, 10, "uds_pantry", 2.8, 1, null),
      item("uds_pandan", "uds_walkin", "Pandan Leaves", 4, "bunch", null, 1, 4, 5, 6, 3, 4, "uds_pantry", 3, 5, 1),
      item("uds_berry", "uds_walkin", "Strawberries", 5, "lb", "flat", 8, 6, 6, 10, 4, 8, "uds_pantry", 3.4, 4, 0),
      item("uds_rice", "uds_dry", "Jasmine Sticky Rice", 1, "bag", "case", 4, 5, 5, 8, 3, 4, "uds_pantry", 12, 90, 2),
      item("uds_thaitea", "uds_dry", "Thai Tea Mix", 2, "bag", "case", 6, 6, 7, 10, 4, 6, "uds_pantry", 8.5, 60, 1),
      item("uds_matcha", "uds_dry", "Matcha Powder", 3, "tin", "case", 6, 2, 4, 6, 3, 6, "uds_pantry", 18, 45, 0),
      item("uds_condensed", "uds_dry", "Condensed Milk", 4, "can", "case", 24, 18, 20, 24, 12, 24, "uds_pantry", 1.75, 120, 1),
      item("uds_coconut", "uds_dry", "Coconut Milk", 5, "can", "case", 12, 10, 11, 16, 8, 12, "uds_pantry", 2.1, 80, null),
      item("uds_boba", "uds_bar", "Boba Pearls", 1, "bag", "case", 6, 1, 3, 8, 3, 6, "uds_boba", 9, 40, 0),
      item("uds_oat", "uds_bar", "Oat Milk", 2, "carton", "case", 6, 7, 8, 12, 6, 6, "uds_dairy", 4.8, 9, 1),
      item("uds_syrup", "uds_bar", "Brown Sugar Syrup", 3, "bottle", "case", 6, 4, 4, 6, 2, 6, "uds_boba", 7.25, 50, 0),
      item("uds_cups", "uds_bar", "16oz Cold Cups", 4, "sleeve", "case", 20, 8, 9, 12, 5, 10, "uds_boba", 6.4, null, 2),
      item("uds_ice", "uds_freezer", "Vanilla Ice Cream", 1, "tub", "case", 4, 5, 6, 8, 3, 4, "uds_frozen", 11, 30, 1),
      item("uds_toast", "uds_freezer", "Toast Loaves", 2, "loaf", "case", 8, 6, 7, 10, 4, 8, "uds_frozen", 3.5, 14, 0),
      item("uds_mochi", "uds_freezer", "Mochi Ice Cream", 3, "box", "case", 6, 4, 4, 6, 2, 6, "uds_frozen", 8.75, 21, null),
    ],
    pending: {
      id: "order_uds_pending",
      vendorId: "uds_dairy",
      lines: [
        { itemId: "uds_milk", orderQty: 2 },
        { itemId: "uds_cream", orderQty: 1 },
      ],
    },
  },
  {
    id: "shop_tsc",
    name: "Taylor Street Coffee",
    areas: [
      { id: "tsc_walkin", name: "Walk-in" },
      { id: "tsc_dry", name: "Dry Storage" },
      { id: "tsc_bar", name: "Bar" },
      { id: "tsc_freezer", name: "Freezer" },
    ],
    vendors: [
      { id: "tsc_dairy", name: "Bay Dairy", orderDays: ["Sunday", "Thursday"] },
      { id: "tsc_roast", name: "Roast House", orderDays: ["Monday", "Wednesday"] },
      { id: "tsc_supply", name: "Cafe Supply Co", orderDays: ["Tuesday", "Friday"] },
      { id: "tsc_bake", name: "Golden Bakehouse", orderDays: ["Saturday"] },
    ],
    items: [
      item("tsc_oat", "tsc_walkin", "Oat Milk", 1, "carton", "case", 6, 3, 6, 12, 6, 12, "tsc_dairy", 4.6, 7, 0),
      item("tsc_milk", "tsc_walkin", "Whole Milk", 2, "carton", "case", 6, 8, 9, 12, 6, 12, "tsc_dairy", 4.1, 8, 1),
      item("tsc_eggs", "tsc_walkin", "Eggs", 3, "dozen", "case", 15, 6, 7, 10, 4, 5, "tsc_dairy", 3.9, 10, 0),
      item("tsc_bacon", "tsc_walkin", "Bacon", 4, "lb", "case", 10, 4, 5, 8, 3, 5, "tsc_dairy", 6.75, 2, null),
      item("tsc_avo", "tsc_walkin", "Avocados", 5, "each", "case", 24, 11, 14, 24, 10, 24, "tsc_supply", 0.85, 1, 1),
      item("tsc_beans", "tsc_dry", "Espresso Beans", 1, "bag", "case", 4, 2, 3, 8, 3, 4, "tsc_roast", 16.5, 40, 0),
      item("tsc_matcha", "tsc_dry", "Matcha Powder", 2, "tin", "case", 6, 4, 4, 6, 2, 6, "tsc_roast", 17.25, 50, 2),
      item("tsc_brioche", "tsc_dry", "Brioche Buns", 3, "pack", "case", 8, 5, 6, 8, 3, 8, "tsc_bake", 5.4, 6, 1),
      item("tsc_chai", "tsc_dry", "Chai Concentrate", 4, "bottle", "case", 6, 7, 7, 10, 4, 6, "tsc_supply", 7.8, 35, null),
      item("tsc_sugar", "tsc_dry", "Turbinado Sugar", 5, "bag", "case", 4, 3, 3, 6, 2, 4, "tsc_supply", 4.2, 180, 2),
      item("tsc_vanilla", "tsc_bar", "Vanilla Syrup", 1, "bottle", "case", 6, 4, 5, 6, 2, 6, "tsc_supply", 6.9, 55, 0),
      item("tsc_coldbrew", "tsc_bar", "Cold Brew Concentrate", 2, "jug", "case", 4, 3, 4, 6, 2, 4, "tsc_roast", 14, 12, 1),
      item("tsc_cups", "tsc_bar", "12oz Hot Cups", 3, "sleeve", "case", 20, 9, 10, 14, 6, 10, "tsc_supply", 5.75, null, 0),
      item("tsc_lids", "tsc_bar", "Hot Cup Lids", 4, "sleeve", "case", 20, 8, 8, 12, 5, 10, "tsc_supply", 4.1, null, 2),
      item("tsc_croissant", "tsc_freezer", "Croissants", 1, "pack", "case", 6, 4, 5, 8, 3, 6, "tsc_bake", 9.5, 18, 1),
      item("tsc_berry", "tsc_freezer", "Berry Mix", 2, "bag", "case", 6, 5, 5, 8, 3, 6, "tsc_bake", 7.25, 25, 0),
      item("tsc_butter", "tsc_freezer", "Butter Blocks", 3, "lb", "case", 12, 6, 6, 10, 4, 6, "tsc_dairy", 4.95, 28, null),
    ],
    pending: {
      id: "order_tsc_pending",
      vendorId: "tsc_dairy",
      lines: [
        { itemId: "tsc_milk", orderQty: 2 },
        { itemId: "tsc_eggs", orderQty: 1 },
      ],
    },
  },
];

function item(
  id: string,
  area: string,
  name: string,
  shelf: number,
  countUnit: string,
  orderUnit: string | null,
  packSize: number,
  onHand: number,
  previous: number,
  par: number,
  reorder: number,
  reorderQty: number,
  vendor: string,
  cost: number,
  expDays: number | null,
  countedDaysAgo: number | null,
): SeedItem {
  return {
    id,
    area,
    name,
    shelf,
    countUnit,
    orderUnit,
    packSize,
    onHand,
    previous,
    par,
    reorder,
    reorderQty,
    vendor,
    cost,
    expDays,
    countedDaysAgo,
  };
}

export async function seedIfEmpty(): Promise<void> {
  const existing = await sql<{ count: string }>("select count(*)::text as count from shops");
  if (Number(existing[0]?.count ?? 0) > 0) return;

  for (const shop of shops) {
    await sql("insert into shops (id, name) values ($1, $2)", [shop.id, shop.name]);
    for (const [index, area] of shop.areas.entries()) {
      await sql(
        "insert into storage_areas (id, shop_id, name, sort_order) values ($1, $2, $3, $4)",
        [area.id, shop.id, area.name, index + 1],
      );
    }
    for (const vendor of shop.vendors) {
      await sql(
        "insert into vendors (id, shop_id, name, order_days, cadence) values ($1, $2, $3, $4, $5)",
        [vendor.id, shop.id, vendor.name, vendor.orderDays, "weekly"],
      );
    }
    for (const row of shop.items) {
      const expiration = row.expDays === null ? null : addDaysISO(row.expDays);
      const countedAt =
        row.countedDaysAgo === null
          ? null
          : new Date(Date.now() - row.countedDaysAgo * 86400000 - 3 * 3600000).toISOString();
      await sql(
        `insert into items (
          id, shop_id, storage_area_id, vendor_id, name, shelf_order, count_unit, order_unit, pack_size,
          on_hand, previous_count, par_level, reorder_threshold, reorder_quantity, unit_cost, expiration_date, last_counted_at
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          row.id,
          shop.id,
          row.area,
          row.vendor,
          row.name,
          row.shelf,
          row.countUnit,
          row.orderUnit,
          row.packSize,
          row.onHand,
          row.previous,
          row.par,
          row.reorder,
          row.reorderQty,
          row.cost,
          expiration,
          countedAt,
        ],
      );
    }

    const vendor = shop.vendors.find((v) => v.id === shop.pending.vendorId);
    await sql(
      `insert into orders (id, shop_id, vendor_id, status, placed_at, placed_by_role)
       values ($1, $2, $3, 'pending', now() - interval '18 hours', 'manager')`,
      [shop.pending.id, shop.id, shop.pending.vendorId],
    );
    for (const [index, line] of shop.pending.lines.entries()) {
      const seedItem = shop.items.find((row) => row.id === line.itemId);
      if (!seedItem || !vendor) continue;
      const pack = seedItem.orderUnit ? seedItem.packSize : 1;
      await sql(
        `insert into order_lines (
          id, order_id, item_id, item_name, count_unit, order_unit, pack_size, order_qty, expected_count_qty, unit_cost
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          `${shop.pending.id}_line_${index + 1}`,
          shop.pending.id,
          seedItem.id,
          seedItem.name,
          seedItem.countUnit,
          seedItem.orderUnit,
          pack,
          line.orderQty,
          line.orderQty * pack,
          seedItem.cost,
        ],
      );
    }
  }
}
