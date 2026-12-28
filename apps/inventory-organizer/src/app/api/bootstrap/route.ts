import { bootstrap } from "@/lib/inventory";
import { json, withAuth } from "@/lib/http";

export async function GET(request: Request) {
  return withAuth(request, async (ctx) => {
    const data = await bootstrap(ctx.shopId, ctx.role);
    return json({
      ...data,
      session: {
        role: ctx.role,
        shopId: ctx.shopId,
        viewerName: ctx.viewerName,
        simulated: ctx.simulated,
      },
    });
  });
}
