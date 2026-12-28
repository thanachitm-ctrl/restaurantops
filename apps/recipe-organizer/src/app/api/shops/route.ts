import { clip, json, rejectCrossSiteWrite, requireManager, requireViewer } from "@/lib/auth";
import { createShop, listShops } from "@/lib/data";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return json({ shops: await listShops() });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = clip(body?.name, 60);
  if (!name) return json({ error: "Give the shop a name." }, 400);
  const shops = await listShops();
  if (shops.length >= 20) return json({ error: "This library already has 20 shops." }, 400);
  const shop = await createShop(name);
  return json({ shop }, 201);
}
