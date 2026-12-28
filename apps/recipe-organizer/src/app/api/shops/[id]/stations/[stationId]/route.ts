import { clip, json, readId, rejectCrossSiteWrite, requireManager, requireViewer } from "@/lib/auth";
import { deleteStation, getStationBrowse, renameStation } from "@/lib/data";

export async function GET(request: Request, context: { params: Promise<{ id: string; stationId: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const params = await context.params;
  const shopId = readId(params.id);
  const stationId = readId(params.stationId);
  if (!shopId || !stationId) return json({ error: "Station not found." }, 404);
  const browse = await getStationBrowse(shopId, stationId);
  if (!browse) return json({ error: "Station not found." }, 404);
  return json(browse);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string; stationId: string }> }) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const params = await context.params;
  const shopId = readId(params.id);
  const stationId = readId(params.stationId);
  if (!shopId || !stationId) return json({ error: "Station not found." }, 404);
  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  const name = clip(body?.name, 40);
  if (!name) return json({ error: "Give the station a name." }, 400);
  const ok = await renameStation(shopId, stationId, name);
  if (!ok) return json({ error: "Station not found." }, 404);
  return json({ ok: true });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string; stationId: string }> }) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const params = await context.params;
  const shopId = readId(params.id);
  const stationId = readId(params.stationId);
  if (!shopId || !stationId) return json({ error: "Station not found." }, 404);
  const result = await deleteStation(shopId, stationId);
  if (result === "missing") return json({ error: "Station not found." }, 404);
  if (result === "in_use") return json({ error: "Move or delete the recipes on this station first." }, 400);
  return json({ ok: true });
}
