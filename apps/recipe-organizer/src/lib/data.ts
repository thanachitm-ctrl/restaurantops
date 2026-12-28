import { sql } from "./db";
import type {
  Category,
  HomePayload,
  Ingredient,
  Recipe,
  RecipeInput,
  RecipeLink,
  RecipeSummary,
  Shop,
  Station,
  StationBrowsePayload,
  StationRef,
  Step,
} from "./types";

type ShopRow = { id: number; name: string };
type StationRow = { id: number; shop_id: number; name: string; sort_order: number; recipe_count: string | number };
type CategoryRow = { id: number; station_id: number; name: string; sort_order: number; recipe_count: string | number };
type RecipeRow = {
  id: number;
  shop_id: number;
  name: string;
  yield_amount: string | number | null;
  yield_unit: string;
  yield_label: string;
  prep_minutes: number | null;
  ingredients: Ingredient[] | string;
  steps: Step[] | string;
  allergens: string[] | null;
  substitutions: string;
  storage: string;
  mistakes: string;
  notes: string;
  photo_id: number | null;
  base_recipe_ids: number[] | string | null;
};

const DEFAULT_STATIONS = ["Bar", "Kitchen", "Prep", "Pastry / Dessert"] as const;

const DEFAULT_CATEGORIES: Record<(typeof DEFAULT_STATIONS)[number], string[]> = {
  Bar: ["Milk Tea", "Alcohol", "Tea", "Matcha", "Espresso / Coffee"],
  Kitchen: ["Rice Bowls", "Sandwiches", "Small Plates"],
  Prep: ["Syrups & Concentrates", "Sauces & Custards", "Fruit Preps", "Doughs & Batters"],
  "Pastry / Dessert": ["Crepe Cakes", "Toast & Crepes", "Traditional Desserts", "Cookies & Buns"],
};

function asNumber(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function asId(value: unknown): number | null {
  const n = asNumber(typeof value === "string" || typeof value === "number" ? value : null);
  if (n == null || !Number.isInteger(n) || n <= 0) return null;
  return n;
}

function parseJson<T>(value: T | string, fallback: T): T {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value ?? fallback;
}

function parseIdArray(value: number[] | string | null | undefined): number[] {
  const raw = parseJson<unknown>(value ?? [], []);
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map(asId).filter((id): id is number => id != null))];
}

function normalizeIngredient(item: Ingredient): Ingredient {
  return {
    amount: item.amount ?? null,
    unit: item.unit ?? "",
    name: item.name ?? "",
    note: item.note ?? "",
    baseRecipeId: asId(item.baseRecipeId),
  };
}

async function stationsForRecipes(recipeIds: number[]): Promise<Map<number, StationRef[]>> {
  const map = new Map<number, StationRef[]>();
  if (recipeIds.length === 0) return map;
  const rows = await sql<{
    recipe_id: number;
    id: number;
    name: string;
    category_id: number | null;
    category_name: string | null;
  }>(
    `select rs.recipe_id, s.id, s.name, rs.category_id, c.name as category_name
     from recipe_stations rs
     join stations s on s.id = rs.station_id
     left join station_categories c on c.id = rs.category_id
     where rs.recipe_id = any($1::int[])
     order by s.sort_order, s.name`,
    [recipeIds],
  );
  for (const row of rows) {
    const list = map.get(row.recipe_id) ?? [];
    list.push({
      id: row.id,
      name: row.name,
      categoryId: row.category_id,
      categoryName: row.category_name,
    });
    map.set(row.recipe_id, list);
  }
  return map;
}

function toSummary(row: RecipeRow, stations: StationRef[]): RecipeSummary {
  return {
    id: row.id,
    shopId: row.shop_id,
    name: row.name,
    prepMinutes: row.prep_minutes,
    allergens: row.allergens ?? [],
    photoId: row.photo_id,
    stations,
  };
}

function linkedIds(row: RecipeRow, ingredients: Ingredient[]): number[] {
  const fromColumn = parseIdArray(row.base_recipe_ids);
  const fromIngredients = ingredients.map((item) => item.baseRecipeId).filter((id): id is number => id != null);
  return [...new Set([...fromColumn, ...fromIngredients])];
}

async function recipeLinks(shopId: number, ids: number[]): Promise<RecipeLink[]> {
  if (ids.length === 0) return [];
  const rows = await sql<RecipeRow>("select * from recipes where shop_id = $1 and id = any($2::int[]) order by name", [
    shopId,
    ids,
  ]);
  const stations = await stationsForRecipes(rows.map((row) => row.id));
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids
    .map((id) => byId.get(id))
    .filter((row): row is RecipeRow => Boolean(row))
    .map((row) => ({
      id: row.id,
      name: row.name,
      stations: (stations.get(row.id) ?? []).map((station) => ({ id: station.id, name: station.name })),
    }));
}

async function usedInLinks(shopId: number, recipeId: number): Promise<RecipeLink[]> {
  const rows = await sql<{ id: number }>(
    `select distinct r.id
     from recipes r
     where r.shop_id = $1
       and r.id <> $2
       and (
         $2 = any(r.base_recipe_ids)
         or exists (
           select 1
           from jsonb_array_elements(r.ingredients) as ingredient
           where ingredient->>'baseRecipeId' = $2::text
         )
       )
     order by r.id`,
    [shopId, recipeId],
  );
  return recipeLinks(
    shopId,
    rows.map((row) => row.id),
  );
}

async function toRecipe(row: RecipeRow, stations: StationRef[]): Promise<Recipe> {
  const ingredients = parseJson(row.ingredients, [] as Ingredient[]).map(normalizeIngredient);
  const baseRecipeIds = linkedIds(row, ingredients);
  const [baseRecipes, usedIn] = await Promise.all([
    recipeLinks(row.shop_id, baseRecipeIds),
    usedInLinks(row.shop_id, row.id),
  ]);
  return {
    ...toSummary(row, stations),
    yieldAmount: asNumber(row.yield_amount),
    yieldUnit: row.yield_unit,
    yieldLabel: row.yield_label,
    ingredients,
    steps: parseJson(row.steps, []),
    substitutions: row.substitutions,
    storage: row.storage,
    mistakes: row.mistakes,
    notes: row.notes,
    baseRecipeIds,
    baseRecipes,
    usedIn,
  };
}

export async function listShops(): Promise<Shop[]> {
  return sql<ShopRow>("select id, name from shops order by id");
}

export async function getShop(id: number): Promise<Shop | null> {
  const rows = await sql<ShopRow>("select id, name from shops where id = $1", [id]);
  return rows[0] ?? null;
}

async function seedDefaultCategories(stationId: number, stationName: string): Promise<void> {
  const names = DEFAULT_CATEGORIES[stationName as (typeof DEFAULT_STATIONS)[number]] ?? [];
  for (const [index, name] of names.entries()) {
    await sql(
      `insert into station_categories (station_id, name, sort_order)
       select $1, $2, $3
       where not exists (
         select 1 from station_categories where station_id = $1 and lower(name) = lower($2)
       )`,
      [stationId, name, index + 1],
    );
  }
}

export async function createShop(name: string): Promise<Shop> {
  const rows = await sql<ShopRow>("insert into shops (name) values ($1) returning id, name", [name]);
  const shop = rows[0];
  for (const [index, station] of DEFAULT_STATIONS.entries()) {
    const created = await sql<{ id: number }>(
      "insert into stations (shop_id, name, sort_order) values ($1, $2, $3) returning id",
      [shop.id, station, index + 1],
    );
    await seedDefaultCategories(created[0].id, station);
  }
  return shop;
}

export async function listStations(shopId: number): Promise<Station[]> {
  const rows = await sql<StationRow>(
    `select s.id, s.shop_id, s.name, s.sort_order,
            count(rs.recipe_id)::int as recipe_count
     from stations s
     left join recipe_stations rs on rs.station_id = s.id
     where s.shop_id = $1
     group by s.id
     order by s.sort_order, s.id`,
    [shopId],
  );
  return rows.map((row) => ({
    id: row.id,
    shopId: row.shop_id,
    name: row.name,
    sortOrder: row.sort_order,
    recipeCount: Number(row.recipe_count) || 0,
  }));
}

export async function getStation(shopId: number, stationId: number): Promise<Station | null> {
  const stations = await listStations(shopId);
  return stations.find((station) => station.id === stationId) ?? null;
}

export async function createStation(shopId: number, name: string): Promise<Station> {
  const existing = await listStations(shopId);
  const rows = await sql<{ id: number }>(
    "insert into stations (shop_id, name, sort_order) values ($1, $2, $3) returning id",
    [shopId, name, existing.length + 1],
  );
  await seedDefaultCategories(rows[0].id, name);
  return {
    id: rows[0].id,
    shopId,
    name,
    sortOrder: existing.length + 1,
    recipeCount: 0,
  };
}

export async function renameStation(shopId: number, stationId: number, name: string): Promise<boolean> {
  const rows = await sql<{ id: number }>(
    "update stations set name = $1 where id = $2 and shop_id = $3 returning id",
    [name, stationId, shopId],
  );
  return rows.length > 0;
}

export async function deleteStation(shopId: number, stationId: number): Promise<"ok" | "missing" | "in_use"> {
  const station = await sql<{ id: number }>("select id from stations where id = $1 and shop_id = $2", [stationId, shopId]);
  if (station.length === 0) return "missing";
  const used = await sql<{ count: string }>("select count(*)::text as count from recipe_stations where station_id = $1", [
    stationId,
  ]);
  if (Number(used[0]?.count ?? 0) > 0) return "in_use";
  await sql("delete from stations where id = $1 and shop_id = $2", [stationId, shopId]);
  return "ok";
}

export async function listCategories(shopId: number, stationId: number): Promise<Category[]> {
  const rows = await sql<CategoryRow>(
    `select c.id, c.station_id, c.name, c.sort_order,
            count(rs.recipe_id)::int as recipe_count
     from station_categories c
     join stations s on s.id = c.station_id
     left join recipe_stations rs on rs.category_id = c.id
     where s.shop_id = $1 and c.station_id = $2
     group by c.id
     order by c.sort_order, c.id`,
    [shopId, stationId],
  );
  return rows.map((row) => ({
    id: row.id,
    stationId: row.station_id,
    name: row.name,
    sortOrder: row.sort_order,
    recipeCount: Number(row.recipe_count) || 0,
  }));
}

export async function getStationBrowse(shopId: number, stationId: number): Promise<StationBrowsePayload | null> {
  const station = await getStation(shopId, stationId);
  if (!station) return null;
  const [categories, uncategorized] = await Promise.all([
    listCategories(shopId, stationId),
    sql<{ count: string }>(
      `select count(*)::text as count
       from recipe_stations
       where station_id = $1 and category_id is null`,
      [stationId],
    ),
  ]);
  return {
    station,
    categories,
    uncategorizedCount: Number(uncategorized[0]?.count ?? 0) || 0,
  };
}

export async function createCategory(shopId: number, stationId: number, name: string): Promise<Category | null> {
  const station = await getStation(shopId, stationId);
  if (!station) return null;
  const existing = await listCategories(shopId, stationId);
  const rows = await sql<{ id: number }>(
    "insert into station_categories (station_id, name, sort_order) values ($1, $2, $3) returning id",
    [stationId, name, existing.length + 1],
  );
  return {
    id: rows[0].id,
    stationId,
    name,
    sortOrder: existing.length + 1,
    recipeCount: 0,
  };
}

export async function renameCategory(
  shopId: number,
  stationId: number,
  categoryId: number,
  name: string,
): Promise<boolean> {
  const rows = await sql<{ id: number }>(
    `update station_categories c
     set name = $1
     from stations s
     where c.id = $2 and c.station_id = $3 and s.id = c.station_id and s.shop_id = $4
     returning c.id`,
    [name, categoryId, stationId, shopId],
  );
  return rows.length > 0;
}

export async function deleteCategory(shopId: number, stationId: number, categoryId: number): Promise<boolean> {
  const rows = await sql<{ id: number }>(
    `delete from station_categories c
     using stations s
     where c.id = $1 and c.station_id = $2 and s.id = c.station_id and s.shop_id = $3
     returning c.id`,
    [categoryId, stationId, shopId],
  );
  return rows.length > 0;
}

export async function listRecipes(
  shopId: number,
  stationId?: number | null,
  query?: string,
  category?: number | "uncategorized" | "all" | null,
): Promise<RecipeSummary[]> {
  const q = (query ?? "").trim();
  const categoryId = typeof category === "number" ? category : null;
  const uncategorized = category === "uncategorized";
  const rows = await sql<RecipeRow>(
    `select distinct r.*
     from recipes r
     left join recipe_stations rs on rs.recipe_id = r.id
     where r.shop_id = $1
       and ($2::int is null or rs.station_id = $2)
       and (
         $3 = ''
         or r.name ilike '%' || $3 || '%'
         or exists (
           select 1
           from jsonb_array_elements(r.ingredients) as ingredient
           where ingredient->>'name' ilike '%' || $3 || '%'
         )
       )
       and (
         $4::int is null and $5 = false
         or ($4::int is not null and rs.category_id = $4)
         or ($5 = true and rs.station_id = $2 and rs.category_id is null)
       )
     order by r.name`,
    [shopId, stationId ?? null, q, categoryId, uncategorized],
  );
  const stations = await stationsForRecipes(rows.map((row) => row.id));
  return rows.map((row) => toSummary(row, stations.get(row.id) ?? []));
}

export async function getRecipe(id: number): Promise<Recipe | null> {
  const rows = await sql<RecipeRow>("select * from recipes where id = $1", [id]);
  if (!rows[0]) return null;
  const stations = await stationsForRecipes([id]);
  return toRecipe(rows[0], stations.get(id) ?? []);
}

async function assertStationsBelong(shopId: number, stationIds: number[]): Promise<boolean> {
  if (stationIds.length === 0) return false;
  const rows = await sql<{ id: number }>(
    "select id from stations where shop_id = $1 and id = any($2::int[])",
    [shopId, stationIds],
  );
  return rows.length === stationIds.length;
}

async function assertCategoriesBelong(
  shopId: number,
  assignments: { stationId: number; categoryId: number | null }[],
): Promise<boolean> {
  for (const assignment of assignments) {
    if (assignment.categoryId == null) continue;
    const rows = await sql<{ id: number }>(
      `select c.id
       from station_categories c
       join stations s on s.id = c.station_id
       where c.id = $1 and c.station_id = $2 and s.shop_id = $3`,
      [assignment.categoryId, assignment.stationId, shopId],
    );
    if (rows.length === 0) return false;
  }
  return true;
}

async function assertBaseRecipes(shopId: number, recipeId: number | null, ids: number[]): Promise<boolean> {
  if (ids.length === 0) return true;
  if (recipeId != null && ids.includes(recipeId)) return false;
  const rows = await sql<{ id: number }>("select id from recipes where shop_id = $1 and id = any($2::int[])", [
    shopId,
    ids,
  ]);
  return rows.length === ids.length;
}

function collectBaseIds(input: RecipeInput): number[] {
  const fromIngredients = input.ingredients.map((item) => item.baseRecipeId).filter((id): id is number => id != null);
  return [...new Set([...input.baseRecipeIds, ...fromIngredients])];
}

async function replaceStations(
  recipeId: number,
  stationIds: number[],
  stationCategories: { stationId: number; categoryId: number | null }[],
): Promise<void> {
  const categoryByStation = new Map(stationCategories.map((item) => [item.stationId, item.categoryId]));
  await sql("delete from recipe_stations where recipe_id = $1", [recipeId]);
  for (const stationId of stationIds) {
    await sql("insert into recipe_stations (recipe_id, station_id, category_id) values ($1, $2, $3)", [
      recipeId,
      stationId,
      categoryByStation.get(stationId) ?? null,
    ]);
  }
}

export async function createRecipe(shopId: number, input: RecipeInput): Promise<Recipe | string | null> {
  if (!(await assertStationsBelong(shopId, input.stationIds))) return null;
  if (!(await assertCategoriesBelong(shopId, input.stationCategories))) {
    return "Those categories do not belong to the selected stations.";
  }
  const baseIds = collectBaseIds(input);
  if (!(await assertBaseRecipes(shopId, null, baseIds))) {
    return "Base recipes must come from this shop.";
  }
  const rows = await sql<{ id: number }>(
    `insert into recipes (
       shop_id, name, yield_amount, yield_unit, yield_label, prep_minutes,
       ingredients, steps, allergens, substitutions, storage, mistakes, notes, photo_id, base_recipe_ids
     ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11,$12,$13,$14,$15)
     returning id`,
    [
      shopId,
      input.name,
      input.yieldAmount,
      input.yieldUnit,
      input.yieldLabel,
      input.prepMinutes,
      JSON.stringify(input.ingredients),
      JSON.stringify(input.steps),
      input.allergens,
      input.substitutions,
      input.storage,
      input.mistakes,
      input.notes,
      input.photoId,
      baseIds,
    ],
  );
  await replaceStations(rows[0].id, input.stationIds, input.stationCategories);
  return getRecipe(rows[0].id);
}

export async function updateRecipe(id: number, input: RecipeInput): Promise<Recipe | string | null> {
  const current = await getRecipe(id);
  if (!current) return null;
  if (!(await assertStationsBelong(current.shopId, input.stationIds))) return null;
  if (!(await assertCategoriesBelong(current.shopId, input.stationCategories))) {
    return "Those categories do not belong to the selected stations.";
  }
  const baseIds = collectBaseIds(input);
  if (!(await assertBaseRecipes(current.shopId, id, baseIds))) {
    return "A recipe cannot link to itself, and base recipes must come from this shop.";
  }
  await sql(
    `update recipes set
       name = $2, yield_amount = $3, yield_unit = $4, yield_label = $5, prep_minutes = $6,
       ingredients = $7::jsonb, steps = $8::jsonb, allergens = $9, substitutions = $10,
       storage = $11, mistakes = $12, notes = $13, photo_id = $14, base_recipe_ids = $15, updated_at = now()
     where id = $1`,
    [
      id,
      input.name,
      input.yieldAmount,
      input.yieldUnit,
      input.yieldLabel,
      input.prepMinutes,
      JSON.stringify(input.ingredients),
      JSON.stringify(input.steps),
      input.allergens,
      input.substitutions,
      input.storage,
      input.mistakes,
      input.notes,
      input.photoId,
      baseIds,
    ],
  );
  await replaceStations(id, input.stationIds, input.stationCategories);
  return getRecipe(id);
}

async function stripBaseRecipeLinks(shopId: number, recipeId: number): Promise<void> {
  const rows = await sql<RecipeRow>("select * from recipes where shop_id = $1 and id <> $2", [shopId, recipeId]);
  for (const row of rows) {
    const ingredients = parseJson(row.ingredients, [] as Ingredient[]).map(normalizeIngredient);
    const nextIngredients = ingredients.map((item) =>
      item.baseRecipeId === recipeId ? { ...item, baseRecipeId: null } : item,
    );
    const nextIds = parseIdArray(row.base_recipe_ids).filter((id) => id !== recipeId);
    const changed =
      nextIds.length !== parseIdArray(row.base_recipe_ids).length ||
      nextIngredients.some((item, index) => item.baseRecipeId !== ingredients[index]?.baseRecipeId);
    if (!changed) continue;
    await sql("update recipes set ingredients = $2::jsonb, base_recipe_ids = $3, updated_at = now() where id = $1", [
      row.id,
      JSON.stringify(nextIngredients),
      nextIds,
    ]);
  }
}

export async function deleteRecipe(id: number): Promise<boolean> {
  const current = await sql<{ shop_id: number }>("select shop_id from recipes where id = $1", [id]);
  if (!current[0]) return false;
  await stripBaseRecipeLinks(current[0].shop_id, id);
  const rows = await sql<{ id: number }>("delete from recipes where id = $1 returning id", [id]);
  return rows.length > 0;
}

export async function recordOpen(viewerSub: string, recipeId: number): Promise<void> {
  const recipe = await sql<{ shop_id: number }>("select shop_id from recipes where id = $1", [recipeId]);
  if (!recipe[0]) return;
  await sql("insert into recent_opens (viewer_sub, shop_id, recipe_id) values ($1, $2, $3)", [
    viewerSub,
    recipe[0].shop_id,
    recipeId,
  ]);
  await sql(
    `delete from recent_opens
     where viewer_sub = $1 and shop_id = $2
       and id not in (
         select id from recent_opens
         where viewer_sub = $1 and shop_id = $2
         order by opened_at desc
         limit 12
       )`,
    [viewerSub, recipe[0].shop_id],
  );
}

export async function listRecent(viewerSub: string, shopId: number): Promise<RecipeSummary[]> {
  const rows = await sql<RecipeRow>(
    `select r.*
     from recent_opens o
     join recipes r on r.id = o.recipe_id
     where o.viewer_sub = $1 and o.shop_id = $2
       and o.id in (
         select max(id) from recent_opens
         where viewer_sub = $1 and shop_id = $2
         group by recipe_id
       )
     order by o.opened_at desc
     limit 6`,
    [viewerSub, shopId],
  );
  const stations = await stationsForRecipes(rows.map((row) => row.id));
  return rows.map((row) => toSummary(row, stations.get(row.id) ?? []));
}

export async function getHome(viewerSub: string, shopId: number): Promise<HomePayload | null> {
  const shop = await getShop(shopId);
  if (!shop) return null;
  const [stations, recent] = await Promise.all([listStations(shopId), listRecent(viewerSub, shopId)]);
  return { shop, stations, recent };
}

export async function savePhoto(mime: string, bytes: Buffer): Promise<number> {
  const rows = await sql<{ id: number }>("insert into photos (mime, bytes) values ($1, $2) returning id", [mime, bytes]);
  return rows[0].id;
}

export async function getPhoto(id: number): Promise<{ mime: string; bytes: Buffer } | null> {
  const rows = await sql<{ mime: string; bytes: Buffer | Uint8Array }>("select mime, bytes from photos where id = $1", [id]);
  if (!rows[0]) return null;
  const raw = rows[0].bytes;
  return { mime: rows[0].mime, bytes: Buffer.isBuffer(raw) ? raw : Buffer.from(raw) };
}
