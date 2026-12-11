import "server-only";

/**
 * Server-side configuration. Every model name and API tunable lives here;
 * nothing else in the codebase may hardcode a model id.
 */
export const config = {
  /** Claude model used for generation and edits. */
  model: process.env.CLAUDE_MODEL?.trim() || "claude-sonnet-5-5",
  /** Thinking depth / speed trade-off. `low` keeps generations in the ~10–20 s range. */
  effort: (process.env.CLAUDE_EFFORT?.trim() || "low") as "low" | "medium" | "high" | "xhigh" | "max",
  maxTokens: 16000,
  /** Per-request timeout for one Claude call, in milliseconds. */
  timeoutMs: 90_000,
  /** SDK-level retries for transient errors (429, 5xx, connection resets). */
  sdkRetries: 1,
  /** Use the built-in mock game instead of calling Claude (forced when no key is set). */
  mock: process.env.MOCK_CLAUDE === "1" || !process.env.ANTHROPIC_API_KEY,
} as const;

export const limits = {
  /** Max decoded doodle PNG size. */
  maxImageBytes: 2 * 1024 * 1024,
  /** Max decoded thumbnail size accepted by /api/share. */
  maxThumbnailBytes: 1024 * 1024,
  maxDescriptionChars: 300,
  maxInstructionChars: 300,
  /** Max generated game size. */
  maxHtmlBytes: 200 * 1024,
} as const;
