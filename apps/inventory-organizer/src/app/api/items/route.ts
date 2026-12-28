import { error, json, readJson, requireManager, withAuth } from "@/lib/http";
import { createItem, listItems, type ItemInput } from "@/lib/inventory";

export async function GET(request: Request) {
  return withAuth(request, async (ctx) => {
    const url = new URL(request.url);
    const items = await listItems(ctx.shopId, ctx.role, {
      areaId: url.searchParams.get("areaId") ?? undefined,
      vendorId: url.searchParams.get("vendorId") ?? undefined,
      q: url.searchParams.get("q") ?? undefined,
    });
    return json(items);
  });
}

export async function POST(request: Request) {
  return withAuth(request, async (ctx) => {
    const denied = requireManager(ctx);
    if (denied) return denied;
    try {
      const body = await readJson<ItemInput>(request);
      const id = await createItem(ctx.shopId, body);
      return json({ id }, 201);
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not add item");
    }
  });
}
