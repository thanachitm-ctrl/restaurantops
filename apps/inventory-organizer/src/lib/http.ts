import { requireIdentity } from "../../cursor/identity.js";
import { ensureReady } from "./inventory";
import { getPrefs } from "./session";
import type { Role } from "./types";

export type AuthContext = {
  sub: string;
  viewerName: string;
  simulated: boolean;
  role: Role;
  shopId: string;
};

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function error(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export async function withAuth(
  request: Request,
  handler: (ctx: AuthContext, request: Request) => Promise<Response>,
): Promise<Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  await ensureReady();
  const prefs = await getPrefs(identity.sub);
  return handler(
    {
      sub: identity.sub,
      viewerName: identity.name || "Team member",
      simulated: Boolean("simulated" in identity && identity.simulated),
      role: prefs.role,
      shopId: prefs.shopId,
    },
    request,
  );
}

export function requireManager(ctx: AuthContext): Response | null {
  if (ctx.role !== "manager") return error("Managers only", 403);
  return null;
}

export async function readJson<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}
