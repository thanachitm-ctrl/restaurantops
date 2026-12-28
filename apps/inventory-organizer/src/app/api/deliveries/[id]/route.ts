import { error, json, withAuth } from "@/lib/http";
import { getDelivery } from "@/lib/inventory";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return withAuth(request, async (ctx) => {
    const { id } = await context.params;
    const delivery = await getDelivery(ctx.shopId, id, ctx.role);
    if (!delivery) return error("Delivery not found", 404);
    return json(delivery);
  });
}
