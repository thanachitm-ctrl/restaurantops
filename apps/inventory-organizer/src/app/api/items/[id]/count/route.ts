import { error, json, readJson, withAuth } from "@/lib/http";
import { saveCount } from "@/lib/inventory";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return withAuth(request, async (ctx) => {
    try {
      const { id } = await context.params;
      const body = await readJson<{ count?: number }>(request);
      const item = await saveCount(ctx.shopId, id, Number(body.count), ctx.role);
      return json(item);
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not save count");
    }
  });
}
