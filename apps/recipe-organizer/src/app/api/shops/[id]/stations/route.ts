import { clip, json, readId, rejectCrossSiteWrite, requireManager, requireViewer } from "@/lib/auth";
import { createStation, getShop, listStations } from "@/lib/data";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const shopId = readId((await context.params).id);
  if (!shopId || !(await getShop(shopId))) return json({ error: "Shop not found." }, 404);
  return json({ stations: await listStations(shopId) });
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
  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = clip(body?.name, 40);
  if (!name) return json({ error: "Give the station a name." }, 400);
  const stations = await listStations(shopId);
  if (stations.length >= 16) return json({ error: "This shop already has 16 stations." }, 400);
  if (stations.some((station) => station.name.toLowerCase() === name.toLowerCase())) {
    return json({ error: "That station already exists." }, 400);
  }
  return json({ station: await createStation(shopId, name) }, 201);
}
