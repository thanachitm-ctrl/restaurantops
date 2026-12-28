import { requireIdentity } from "../../cursor/identity.js";
import type { Role } from "./types";

const ROLE_COOKIE = "recipe_role";

export type Viewer = {
  sub: string;
  name: string;
  simulated: boolean;
  kind: string;
};

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  if (identity.kind !== "person" && identity.kind !== "key") {
    return Response.json({ error: "Sign in to open this recipe library." }, { status: 401 });
  }
  return {
    sub: identity.sub,
    name: identity.name || (identity.kind === "key" ? "Service" : "Team member"),
    simulated: Boolean(identity.simulated),
    kind: identity.kind,
  };
}

export function roleFrom(request: Request): Role {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)recipe_role=(manager|staff)(?:;|$)/);
  return match?.[1] === "staff" ? "staff" : "manager";
}

export function requireManager(request: Request): Response | null {
  if (roleFrom(request) !== "manager") {
    return Response.json({ error: "Shift staff can view recipes only." }, { status: 403 });
  }
  return null;
}

export function rejectCrossSiteWrite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return Response.json({ error: "This request was blocked." }, { status: 403 });
  }
  return null;
}

export function roleCookie(role: Role): string {
  return `${ROLE_COOKIE}=${role}; Path=/; SameSite=Lax; Max-Age=31536000`;
}

export function json(data: unknown, status = 200, extra?: HeadersInit): Response {
  return Response.json(data, {
    status,
    headers: {
      "cache-control": "private, no-store",
      ...extra,
    },
  });
}

export function readId(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function clip(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function clipMultiline(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
}
