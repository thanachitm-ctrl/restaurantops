import { error, json, readJson, requireManager, withAuth } from "@/lib/http";
import { listItems, renameArea } from "@/lib/inventory";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return withAuth(request, async (ctx) => {
    const { id } = await context.params;
    const items = await listItems(ctx.shopId, ctx.role, { areaId: id });
    return json(items);
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return withAuth(request, async (ctx) => {
    const denied = requireManager(ctx);
    if (denied) return denied;
    try {
      const { id } = await context.params;
      const body = await readJson<{ name?: string }>(request);
      await renameArea(ctx.shopId, id, body.name ?? "");
      return json({ ok: true });
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not rename area");
    }
  });
}
