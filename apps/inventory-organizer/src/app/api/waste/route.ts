import { error, json, readJson, withAuth } from "@/lib/http";
import { listWaste, logWaste } from "@/lib/inventory";

export async function GET(request: Request) {
  return withAuth(request, async (ctx) => {
    const url = new URL(request.url);
    const range = url.searchParams.get("range") === "week" ? "week" : "today";
    return json(await listWaste(ctx.shopId, range));
  });
}

export async function POST(request: Request) {
  return withAuth(request, async (ctx) => {
    try {
      const body = await readJson<{ itemId?: string; quantity?: number; reason?: string; note?: string }>(request);
      const entry = await logWaste(
        ctx.shopId,
        {
          itemId: body.itemId ?? "",
          quantity: Number(body.quantity),
          reason: body.reason ?? "",
          note: body.note,
        },
        ctx.role,
      );
      return json(entry, 201);
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not log waste");
    }
  });
}
