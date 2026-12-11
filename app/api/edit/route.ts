import { z } from "zod";
import { limits } from "@/lib/config";
import { enforceRateLimit } from "@/lib/ratelimit";
import { gameStreamResponse } from "@/lib/gameStreamResponse";
import { clientIp, jsonError } from "@/lib/http";

export const maxDuration = 300;

const Body = z.object({
  html: z
    .string()
    .min(1, "The current game is missing.")
    .refine((s) => new TextEncoder().encode(s).length < limits.maxHtmlBytes, "The current game is too large."),
  instruction: z
    .string()
    .trim()
    .min(1, "Tell us what to change.")
    .max(limits.maxInstructionChars, `Keep the change under ${limits.maxInstructionChars} characters.`),
});

/** POST /api/edit — current game HTML + instruction -> streamed new game HTML. */
export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonError(400, "bad_request", "Request body must be JSON.");
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return jsonError(400, "invalid_edit", parsed.error.issues[0]?.message ?? "Invalid request.");
  }
  const limited = await enforceRateLimit("edit", clientIp(req));
  if (limited) return limited;

  return gameStreamResponse(
    { kind: "edit", currentHtml: parsed.data.html, instruction: parsed.data.instruction },
    req.signal,
  );
}
