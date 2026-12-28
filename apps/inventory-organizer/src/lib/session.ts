import { sql } from "./db";
import type { Role } from "./types";

const DEFAULT_SHOP = "shop_uds";

export async function getPrefs(sub: string): Promise<{ role: Role; shopId: string }> {
  const rows = await sql<{ role: string; shop_id: string | null }>(
    "select role, shop_id from user_prefs where sub = $1",
    [sub],
  );
  if (rows[0]?.shop_id) {
    const shop = await sql<{ id: string }>("select id from shops where id = $1", [rows[0].shop_id]);
    if (shop[0]) {
      return {
        role: rows[0].role === "shift_lead" ? "shift_lead" : "manager",
        shopId: rows[0].shop_id,
      };
    }
  }
  const fallback = await sql<{ id: string }>("select id from shops order by created_at asc limit 1");
  const shopId = fallback[0]?.id ?? DEFAULT_SHOP;
  await sql(
    `insert into user_prefs (sub, role, shop_id) values ($1, $2, $3)
     on conflict (sub) do update set shop_id = excluded.shop_id`,
    [sub, rows[0]?.role === "shift_lead" ? "shift_lead" : "manager", shopId],
  );
  return {
    role: rows[0]?.role === "shift_lead" ? "shift_lead" : "manager",
    shopId,
  };
}

export async function setPrefs(
  sub: string,
  patch: { role?: Role; shopId?: string },
): Promise<{ role: Role; shopId: string }> {
  const current = await getPrefs(sub);
  const role = patch.role ?? current.role;
  const shopId = patch.shopId ?? current.shopId;
  if (role !== "manager" && role !== "shift_lead") {
    throw new Error("Invalid role");
  }
  const shop = await sql<{ id: string }>("select id from shops where id = $1", [shopId]);
  if (!shop[0]) throw new Error("Shop not found");
  await sql(
    `insert into user_prefs (sub, role, shop_id) values ($1, $2, $3)
     on conflict (sub) do update set role = excluded.role, shop_id = excluded.shop_id`,
    [sub, role, shopId],
  );
  return { role, shopId };
}
