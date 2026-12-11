import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config";
import { mockGameHtml } from "./mockGame";

/**
 * The single wrapper around the Anthropic SDK. Everything that talks to Claude
 * goes through `streamCompletion`, which owns the model choice, timeouts,
 * retries, refusal fallback and usage logging.
 */

export type ChatMessage = Anthropic.Beta.BetaMessageParam;

export interface CompletionResult {
  text: string;
  stopReason: string | null;
  usage: { inputTokens: number; outputTokens: number };
  model: string;
  mocked: boolean;
}

export class ClaudeError extends Error {
  constructor(
    message: string,
    /** "overloaded" | "rate_limited" | "timeout" | "refused" | "truncated" | "unavailable" */
    readonly code: string,
  ) {
    super(message);
    this.name = "ClaudeError";
  }
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic({ timeout: config.timeoutMs, maxRetries: config.sdkRetries });
  return client;
}

interface CompletionOptions {
  system: string;
  messages: ChatMessage[];
  /** Called with each chunk of generated text. */
  onText?: (chunk: string) => void;
  signal?: AbortSignal;
  /** Label for logs, e.g. "generate" or "edit". */
  label: string;
  /** Hint for the mock game (mock mode only). */
  mockHint?: { title?: string; hard?: boolean };
}

export async function streamCompletion(opts: CompletionOptions): Promise<CompletionResult> {
  if (config.mock) return mockCompletion(opts);

  const started = Date.now();
  try {
    const stream = getClient().beta.messages.stream(
      {
        model: config.model,
        max_tokens: config.maxTokens,
        system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
        messages: opts.messages,
        thinking: { type: "adaptive" },
        output_config: { effort: config.effort },
        // On a policy decline, let the API re-run the request on the model's default fallback.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal: opts.signal },
    );
    stream.on("text", (chunk) => opts.onText?.(chunk));
    const msg = await stream.finalMessage();

    const text = msg.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const usage = { inputTokens: msg.usage.input_tokens, outputTokens: msg.usage.output_tokens };
    console.info(
      `[claude] ${opts.label} model=${msg.model} in=${usage.inputTokens} out=${usage.outputTokens} ` +
        `cache_read=${msg.usage.cache_read_input_tokens ?? 0} stop=${msg.stop_reason} ms=${Date.now() - started}`,
    );

    if (msg.stop_reason === "refusal") {
      throw new ClaudeError("Claude declined to turn this into a game. Try a different doodle.", "refused");
    }
    if (msg.stop_reason === "max_tokens") {
      throw new ClaudeError("The game came out too long and was cut off.", "truncated");
    }
    return { text, stopReason: msg.stop_reason, usage, model: msg.model, mocked: false };
  } catch (err) {
    throw toClaudeError(err, opts.label, started);
  }
}

function toClaudeError(err: unknown, label: string, started: number): Error {
  if (err instanceof ClaudeError) return err;
  const ms = Date.now() - started;
  if (err instanceof Anthropic.APIUserAbortError) return err;
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    console.error(`[claude] ${label} timeout after ${ms}ms`);
    return new ClaudeError("Claude took too long to answer.", "timeout");
  }
  if (err instanceof Anthropic.RateLimitError) {
    console.error(`[claude] ${label} rate limited by the API`);
    return new ClaudeError("Claude is busy right now.", "rate_limited");
  }
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    console.error(`[claude] ${label} auth error: check ANTHROPIC_API_KEY`);
    return new ClaudeError("The game engine is not configured correctly.", "unavailable");
  }
  if (err instanceof Anthropic.APIError) {
    console.error(`[claude] ${label} API error ${err.status}: ${err.message}`);
    return new ClaudeError("Claude is unavailable right now.", err.status === 529 ? "overloaded" : "unavailable");
  }
  console.error(`[claude] ${label} unexpected error`, err);
  return new ClaudeError("Claude is unavailable right now.", "unavailable");
}

/** Streams the built-in mock game in chunks so the UI's progress path is exercised. */
async function mockCompletion(opts: CompletionOptions): Promise<CompletionResult> {
  const text = "```html\n" + mockGameHtml(opts.mockHint) + "\n```";
  const chunk = 600;
  for (let i = 0; i < text.length; i += chunk) {
    if (opts.signal?.aborted) throw new Anthropic.APIUserAbortError();
    opts.onText?.(text.slice(i, i + chunk));
    await new Promise((r) => setTimeout(r, 40));
  }
  console.info(`[claude] ${opts.label} MOCK (no ANTHROPIC_API_KEY or MOCK_CLAUDE=1) chars=${text.length}`);
  return { text, stopReason: "end_turn", usage: { inputTokens: 0, outputTokens: 0 }, model: "mock", mocked: true };
}
