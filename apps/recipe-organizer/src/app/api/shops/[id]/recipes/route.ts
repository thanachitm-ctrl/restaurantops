import { clip, json, readId, rejectCrossSiteWrite, requireManager, requireViewer } from "@/lib/auth";
import { createRecipe, getShop, listRecipes } from "@/lib/data";
import { parseRecipeInput } from "@/lib/validate";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const shopId = readId((await context.params).id);
  if (!shopId || !(await getShop(shopId))) return json({ error: "Shop not found." }, 404);
  const url = new URL(request.url);
  const stationRaw = url.searchParams.get("station");
  const stationId = stationRaw ? readId(stationRaw) : null;
  const query = clip(url.searchParams.get("q") ?? "", 80);
  const categoryRaw = url.searchParams.get("category");
  const category =
    categoryRaw === "uncategorized" ? "uncategorized" : categoryRaw === "all" || !categoryRaw ? "all" : readId(categoryRaw);
  return json({ recipes: await listRecipes(shopId, stationId, query, category) });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const shopId = readId((await context.params).id);
  if (!shopId || !(await getShop(shopId))) return json({ error: "Shop not found." }, 404);
  const parsed = parseRecipeInput(await request.json().catch(() => null));
  if (typeof parsed === "string") return json({ error: parsed }, 400);
  const recipe = await createRecipe(shopId, parsed);
  if (!recipe) return json({ error: "Those stations do not belong to this shop." }, 400);
  if (typeof recipe === "string") return json({ error: recipe }, 400);
  return json({ recipe }, 201);
}
