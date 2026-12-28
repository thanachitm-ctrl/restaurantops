import { clip, json, readId, rejectCrossSiteWrite, requireManager, requireViewer } from "@/lib/auth";
import { createCategory, getStation, listCategories } from "@/lib/data";

export async function GET(request: Request, context: { params: Promise<{ id: string; stationId: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const params = await context.params;
  const shopId = readId(params.id);
  const stationId = readId(params.stationId);
  if (!shopId || !stationId || !(await getStation(shopId, stationId))) {
    return json({ error: "Station not found." }, 404);
  }
  return json({ categories: await listCategories(shopId, stationId) });
}

export async function POST(request: Request, context: { params: Promise<{ id: string; stationId: string }> }) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const params = await context.params;
  const shopId = readId(params.id);
  const stationId = readId(params.stationId);
  if (!shopId || !stationId || !(await getStation(shopId, stationId))) {
    return json({ error: "Station not found." }, 404);
  }
  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = clip(body?.name, 40);
  if (!name) return json({ error: "Give the category a name." }, 400);
  const categories = await listCategories(shopId, stationId);
  if (categories.length >= 24) return json({ error: "This station already has 24 categories." }, 400);
  if (categories.some((category) => category.name.toLowerCase() === name.toLowerCase())) {
    return json({ error: "That category already exists." }, 400);
  }
  const category = await createCategory(shopId, stationId, name);
  if (!category) return json({ error: "Station not found." }, 404);
  return json({ category }, 201);
}
