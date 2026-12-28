import { json, rejectCrossSiteWrite, requireViewer, roleCookie, roleFrom } from "@/lib/auth";
import type { Role } from "@/lib/types";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return json({
    role: roleFrom(request),
    viewerName: viewer.name,
    simulated: viewer.simulated,
  });
}

export async function POST(request: Request) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => null)) as { role?: string } | null;
  const role: Role = body?.role === "staff" ? "staff" : "manager";
  return json(
    { role, viewerName: viewer.name, simulated: viewer.simulated },
    200,
    { "set-cookie": roleCookie(role) },
  );
}
