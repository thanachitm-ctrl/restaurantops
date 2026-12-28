import { error, json, readJson, requireManager, withAuth } from "@/lib/http";
import { listReorder, placeOrder } from "@/lib/inventory";

export async function GET(request: Request) {
  return withAuth(request, async (ctx) => {
    const denied = requireManager(ctx);
    if (denied) return denied;
    const url = new URL(request.url);
    return json(await listReorder(ctx.shopId, ctx.role, url.searchParams.get("areaId") ?? undefined));
  });
}

export async function POST(request: Request) {
  return withAuth(request, async (ctx) => {
    const denied = requireManager(ctx);
    if (denied) return denied;
    try {
      const body = await readJson<{ vendorId?: string; lines?: { itemId: string; orderQty: number }[] }>(request);
      const order = await placeOrder(ctx.shopId, body.vendorId ?? "", body.lines ?? [], ctx.role);
      return json(order, 201);
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not place order");
    }
  });
}
