import { clip, json, readId, rejectCrossSiteWrite, requireManager, requireViewer } from "@/lib/auth";
import { deleteCategory, listCategories, renameCategory } from "@/lib/data";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; stationId: string; categoryId: string }> },
) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const params = await context.params;
  const shopId = readId(params.id);
  const stationId = readId(params.stationId);
  const categoryId = readId(params.categoryId);
  if (!shopId || !stationId || !categoryId) return json({ error: "Category not found." }, 404);
  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = clip(body?.name, 40);
  if (!name) return json({ error: "Give the category a name." }, 400);
  const categories = await listCategories(shopId, stationId);
  if (categories.some((category) => category.id !== categoryId && category.name.toLowerCase() === name.toLowerCase())) {
    return json({ error: "That category already exists." }, 400);
  }
  const ok = await renameCategory(shopId, stationId, categoryId, name);
  if (!ok) return json({ error: "Category not found." }, 404);
  return json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; stationId: string; categoryId: string }> },
) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const params = await context.params;
  const shopId = readId(params.id);
  const stationId = readId(params.stationId);
  const categoryId = readId(params.categoryId);
  if (!shopId || !stationId || !categoryId) return json({ error: "Category not found." }, 404);
  const ok = await deleteCategory(shopId, stationId, categoryId);
  if (!ok) return json({ error: "Category not found." }, 404);
  return json({ ok: true });
}
