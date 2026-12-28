import { json, readId, rejectCrossSiteWrite, requireManager, requireViewer } from "@/lib/auth";
import { deleteRecipe, getRecipe, recordOpen, updateRecipe } from "@/lib/data";
import { parseRecipeInput } from "@/lib/validate";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const id = readId((await context.params).id);
  if (!id) return json({ error: "Recipe not found." }, 404);
  const recipe = await getRecipe(id);
  if (!recipe) return json({ error: "Recipe not found." }, 404);
  await recordOpen(viewer.sub, id);
  return json({ recipe });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const id = readId((await context.params).id);
  if (!id) return json({ error: "Recipe not found." }, 404);
  const parsed = parseRecipeInput(await request.json().catch(() => null));
  if (typeof parsed === "string") return json({ error: parsed }, 400);
  const recipe = await updateRecipe(id, parsed);
  if (!recipe) return json({ error: "Recipe not found or stations are invalid." }, 400);
  if (typeof recipe === "string") return json({ error: recipe }, 400);
  return json({ recipe });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const id = readId((await context.params).id);
  if (!id) return json({ error: "Recipe not found." }, 404);
  const ok = await deleteRecipe(id);
  if (!ok) return json({ error: "Recipe not found." }, 404);
  return json({ ok: true });
}
