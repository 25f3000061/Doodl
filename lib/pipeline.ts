import "server-only";
import { streamCompletion, type ChatMessage } from "./claude";
import { GAME_SYSTEM_PROMPT, editUserText, generateUserText, retryUserText } from "./prompts";
import { validateModelOutput } from "./validate";

/** Events streamed to the browser as NDJSON while a game is being made. */
export type GameStreamEvent =
  | { type: "progress"; attempt: number; chars: number }
  | { type: "retry"; attempt: number; errors: string[] }
  | { type: "done"; html: string; attempts: number; ms: number }
  | { type: "error"; code: string; message: string };

export class ValidationFailedError extends Error {
  constructor(readonly errors: string[]) {
    super(`Generated game failed validation: ${errors.join("; ")}`);
    this.name = "ValidationFailedError";
  }
}

export type GameRequest =
  | { kind: "generate"; imageBase64: string; description?: string }
  | { kind: "edit"; currentHtml: string; instruction: string };

/** Max model calls per request: the first try plus one automatic retry. */
const MAX_ATTEMPTS = 2;

function firstMessage(req: GameRequest): ChatMessage {
  if (req.kind === "generate") {
    return {
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/png", data: req.imageBase64 } },
        { type: "text", text: generateUserText(req.description) },
      ],
    };
  }
  return { role: "user", content: editUserText(req.currentHtml, req.instruction) };
}

/**
 * Runs doodle/edit -> Claude -> extract -> validate, retrying once with the
 * validation errors fed back to Claude.
 */
export async function runGamePipeline(
  req: GameRequest,
  emit: (event: GameStreamEvent) => void,
  signal?: AbortSignal,
): Promise<{ html: string; attempts: number }> {
  const messages: ChatMessage[] = [firstMessage(req)];
  const mockHint =
    req.kind === "edit" ? { hard: /hard|difficult|fast/i.test(req.instruction) } : { title: req.description?.slice(0, 40) };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let chars = 0;
    let lastEmit = 0;
    const result = await streamCompletion({
      system: GAME_SYSTEM_PROMPT,
      messages,
      signal,
      label: `${req.kind}#${attempt}`,
      mockHint,
      onText: (chunk) => {
        chars += chunk.length;
        if (chars - lastEmit >= 400) {
          lastEmit = chars;
          emit({ type: "progress", attempt, chars });
        }
      },
    });

    const checked = validateModelOutput(result.text);
    if (checked.ok) return { html: checked.html, attempts: attempt };

    console.warn(`[pipeline] ${req.kind} attempt ${attempt} failed validation:`, checked.errors);
    if (attempt === MAX_ATTEMPTS) throw new ValidationFailedError(checked.errors);
    emit({ type: "retry", attempt: attempt + 1, errors: checked.errors });
    messages.push({ role: "assistant", content: result.text });
    messages.push({ role: "user", content: retryUserText(checked.errors) });
  }
  throw new Error("unreachable");
}
