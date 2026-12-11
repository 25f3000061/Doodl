import { nanoid } from "nanoid";
import { z } from "zod";
import { limits } from "@/lib/config";
import { enforceRateLimit } from "@/lib/ratelimit";
import { base64Bytes, clientIp, isPngBase64, jsonError } from "@/lib/http";
import { PROMPT_VERSION } from "@/lib/prompts";
import { getStore } from "@/lib/store";
import { validateGameHtml } from "@/lib/validate";

const Body = z.object({
  html: z.string().min(1),
  thumbnailPng: z
    .string()
    .transform((s) => s.replace(/^data:image\/png;base64,/, ""))
    .refine((s) => /^[A-Za-z0-9+/]+={0,2}$/.test(s) && isPngBase64(s), "The thumbnail must be a PNG.")
    .refine((s) => base64Bytes(s) <= limits.maxThumbnailBytes, "The thumbnail is too large."),
  title: z.string().trim().max(80).optional(),
});

/** POST /api/share — save a game and return its share URL. */
export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonError(400, "bad_request", "Request body must be JSON.");
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return jsonError(400, "invalid_share", parsed.error.issues[0]?.message ?? "Invalid request.");
  }
  // Only games that pass the same checks as generated ones may be stored and shown to others.
  const problems = validateGameHtml(parsed.data.html);
  if (problems.length > 0) {
    return jsonError(400, "invalid_game", "This game can't be shared because it failed our safety checks.");
  }

  const limited = await enforceRateLimit("share", clientIp(req));
  if (limited) return limited;

  const id = nanoid(10);
  try {
    await getStore().saveGame({
      id,
      html: parsed.data.html,
      thumbnailPng: parsed.data.thumbnailPng,
      title: parsed.data.title || "Untitled doodle",
      createdAt: new Date().toISOString(),
      promptVersion: PROMPT_VERSION,
    });
  } catch (err) {
    console.error("[share] store error", err);
    return jsonError(503, "store_unavailable", "We couldn't save your game right now. Please try again.");
  }
  return Response.json({ id, url: `/g/${id}` }, { status: 201 });
}
