import { z } from "zod";
import { limits } from "@/lib/config";
import { enforceRateLimit } from "@/lib/ratelimit";
import { gameStreamResponse } from "@/lib/gameStreamResponse";
import { base64Bytes, clientIp, isPngBase64, jsonError } from "@/lib/http";

export const maxDuration = 300;

const Body = z.object({
  image: z
    .string()
    .min(100, "The doodle image is missing.")
    .transform((s) => s.replace(/^data:image\/png;base64,/, ""))
    .refine((s) => /^[A-Za-z0-9+/]+={0,2}$/.test(s), "The doodle must be base64-encoded.")
    .refine(isPngBase64, "The doodle must be a PNG image.")
    .refine((s) => base64Bytes(s) <= limits.maxImageBytes, "The doodle image is larger than 2 MB."),
  description: z.string().trim().max(limits.maxDescriptionChars).optional(),
});

/** POST /api/generate — doodle PNG (+ optional description) -> streamed game HTML. */
export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonError(400, "bad_request", "Request body must be JSON.");
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return jsonError(400, "invalid_image", parsed.error.issues[0]?.message ?? "Invalid request.");
  }
  const limited = await enforceRateLimit("generate", clientIp(req));
  if (limited) return limited;

  return gameStreamResponse(
    { kind: "generate", imageBase64: parsed.data.image, description: parsed.data.description || undefined },
    req.signal,
  );
}
