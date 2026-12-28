import { error, json, readJson, requireManager, withAuth } from "@/lib/http";
import { deleteItem, getItem, updateItem, type ItemInput } from "@/lib/inventory";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return withAuth(request, async (ctx) => {
    const { id } = await context.params;
    const item = await getItem(ctx.shopId, id, ctx.role);
    if (!item) return error("Item not found", 404);
    return json(item);
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return withAuth(request, async (ctx) => {
    const denied = requireManager(ctx);
    if (denied) return denied;
    try {
      const { id } = await context.params;
      const body = await readJson<ItemInput>(request);
      await updateItem(ctx.shopId, id, body);
      return json({ ok: true });
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not update item");
    }
  });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  return withAuth(request, async (ctx) => {
    const denied = requireManager(ctx);
    if (denied) return denied;
    try {
      const { id } = await context.params;
      await deleteItem(ctx.shopId, id);
      return json({ ok: true });
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not delete item");
    }
  });
}
