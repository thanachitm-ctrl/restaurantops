import { json, readId, requireViewer } from "@/lib/auth";
import { getHome } from "@/lib/data";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const shopId = readId(id);
  if (!shopId) return json({ error: "Shop not found." }, 404);
  const home = await getHome(viewer.sub, shopId);
  if (!home) return json({ error: "Shop not found." }, 404);
  return json(home);
}
