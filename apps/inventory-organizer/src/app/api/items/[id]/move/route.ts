import { error, json, readJson, requireManager, withAuth } from "@/lib/http";
import { moveItem } from "@/lib/inventory";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withAuth(request, async (ctx) => {
    const denied = requireManager(ctx);
    if (denied) return denied;
    try {
      const { id } = await context.params;
      const body = await readJson<{ direction?: "up" | "down" }>(request);
      if (body.direction !== "up" && body.direction !== "down") return error("Direction must be up or down");
      await moveItem(ctx.shopId, id, body.direction);
      return json({ ok: true });
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not reorder item");
    }
  });
}
