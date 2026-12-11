import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { ClaudeError } from "./claude";
import { runGamePipeline, ValidationFailedError, type GameRequest, type GameStreamEvent } from "./pipeline";

const FRIENDLY: Record<string, string> = {
  timeout: "That took too long. Please try again.",
  rate_limited: "Our game engine is very busy right now. Please try again in a minute.",
  overloaded: "Our game engine is very busy right now. Please try again in a minute.",
  refused: "We couldn't turn that drawing into a game. Try a different doodle.",
  truncated: "The game came out too big. Try a simpler doodle or change.",
  unavailable: "The game engine is unavailable right now. Please try again soon.",
  invalid_game: "The game didn't pass our safety checks twice in a row. Please try again.",
};

/** Runs the pipeline and streams NDJSON events: progress..., then done or error. */
export function gameStreamResponse(req: GameRequest, signal: AbortSignal): Response {
  const encoder = new TextEncoder();
  const started = Date.now();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: GameStreamEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          // client went away
        }
      };
      try {
        const { html, attempts } = await runGamePipeline(req, send, signal);
        send({ type: "done", html, attempts, ms: Date.now() - started });
      } catch (err) {
        if (err instanceof Anthropic.APIUserAbortError || signal.aborted) {
          // client cancelled; nothing to report
        } else if (err instanceof ValidationFailedError) {
          send({ type: "error", code: "invalid_game", message: FRIENDLY.invalid_game! });
        } else if (err instanceof ClaudeError) {
          send({ type: "error", code: err.code, message: FRIENDLY[err.code] ?? FRIENDLY.unavailable! });
        } else {
          console.error("[pipeline] unexpected error", err);
          send({ type: "error", code: "unavailable", message: FRIENDLY.unavailable! });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
