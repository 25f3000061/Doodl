// GET /api/game/[id] — fetch a saved game. Implemented in Phase 6.
export async function GET(_req: Request, ctx: RouteContext<"/api/game/[id]">) {
  const { id } = await ctx.params;
  return Response.json({ error: "Not implemented", id }, { status: 501 });
}
