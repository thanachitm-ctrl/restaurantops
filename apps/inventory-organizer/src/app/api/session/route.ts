import { error, json, readJson, withAuth } from "@/lib/http";
import { setPrefs } from "@/lib/session";
import type { Role } from "@/lib/types";

export async function POST(request: Request) {
  return withAuth(request, async (ctx) => {
    try {
      const body = await readJson<{ role?: Role; shopId?: string }>(request);
      const prefs = await setPrefs(ctx.sub, body);
      return json(prefs);
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not update session");
    }
  });
}
