import { error, json, readJson, requireManager, withAuth } from "@/lib/http";
import { createShop, listShops } from "@/lib/inventory";
import { setPrefs } from "@/lib/session";

export async function GET(request: Request) {
  return withAuth(request, async () => json(await listShops()));
}

export async function POST(request: Request) {
  return withAuth(request, async (ctx) => {
    const denied = requireManager(ctx);
    if (denied) return denied;
    try {
      const body = await readJson<{ name?: string }>(request);
      const shop = await createShop(body.name ?? "");
      await setPrefs(ctx.sub, { shopId: shop.id });
      return json(shop, 201);
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not add shop");
    }
  });
}
