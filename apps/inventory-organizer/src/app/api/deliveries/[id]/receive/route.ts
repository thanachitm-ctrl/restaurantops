import { error, json, readJson, withAuth } from "@/lib/http";
import { receiveDelivery } from "@/lib/inventory";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withAuth(request, async (ctx) => {
    try {
      const { id } = await context.params;
      const body = await readJson<{
        lines?: { lineId: string; receivedOrderQty: number; expirationDate?: string | null }[];
      }>(request);
      const delivery = await receiveDelivery(ctx.shopId, id, body.lines ?? [], ctx.role);
      return json(delivery);
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not receive delivery");
    }
  });
}
