import { jsonError } from "@/lib/http";
import { getStore, SHARE_ID } from "@/lib/store";

/** GET /api/game/[id] — fetch a saved game. */
export async function GET(_req: Request, ctx: RouteContext<"/api/game/[id]">) {
  const { id } = await ctx.params;
  if (!SHARE_ID.test(id)) return jsonError(404, "not_found", "Game not found.");
  const game = await getStore().getGame(id);
  if (!game) return jsonError(404, "not_found", "Game not found.");
  return Response.json(game, { headers: { "Cache-Control": "public, max-age=60, s-maxage=31536000, immutable" } });
}
