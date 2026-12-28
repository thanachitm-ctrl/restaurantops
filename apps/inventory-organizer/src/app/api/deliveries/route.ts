import { json, withAuth } from "@/lib/http";
import { listPendingDeliveries } from "@/lib/inventory";

export async function GET(request: Request) {
  return withAuth(request, async (ctx) => json(await listPendingDeliveries(ctx.shopId, ctx.role)));
}
