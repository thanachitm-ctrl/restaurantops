import { error, json, readJson, requireManager, withAuth } from "@/lib/http";
import { listVendors, upsertVendor } from "@/lib/inventory";

export async function GET(request: Request) {
  return withAuth(request, async (ctx) => json(await listVendors(ctx.shopId)));
}

export async function POST(request: Request) {
  return withAuth(request, async (ctx) => {
    const denied = requireManager(ctx);
    if (denied) return denied;
    try {
      const body = await readJson<{ id?: string; name?: string; orderDays?: string[]; cadence?: string }>(request);
      const vendor = await upsertVendor(ctx.shopId, {
        id: body.id,
        name: body.name ?? "",
        orderDays: body.orderDays ?? [],
        cadence: body.cadence,
      });
      return json(vendor);
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not save vendor");
    }
  });
}
