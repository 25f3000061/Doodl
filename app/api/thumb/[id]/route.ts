import { getStore, SHARE_ID } from "@/lib/store";

/** GET /api/thumb/[id] — the original doodle as a PNG (gallery thumbnails and Open Graph image). */
export async function GET(_req: Request, ctx: RouteContext<"/api/thumb/[id]">) {
  const { id } = await ctx.params;
  if (!SHARE_ID.test(id)) return new Response("Not found", { status: 404 });
  const b64 = await getStore().getThumbnail(id);
  if (!b64) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(b64, "base64"), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
