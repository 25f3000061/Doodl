/** Browser-side helpers for the streaming game endpoints. */

export type ClientGameEvent =
  | { type: "progress"; attempt: number; chars: number }
  | { type: "retry"; attempt: number; errors: string[] }
  | { type: "done"; html: string; attempts: number; ms: number }
  | { type: "error"; code: string; message: string };

export class GameRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "GameRequestError";
  }
}

const OFFLINE = "We couldn't reach the game engine. Check your connection and try again.";

/** POSTs JSON to a streaming game endpoint and resolves with the final HTML. */
export async function requestGame(
  url: string,
  body: unknown,
  onEvent: (e: ClientGameEvent) => void,
  signal?: AbortSignal,
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new GameRequestError(OFFLINE, "network");
  }

  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
    throw new GameRequestError(
      data?.error?.message ?? "Something went wrong. Please try again.",
      data?.error?.code ?? (res.status === 429 ? "rate_limited" : "server"),
    );
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    let chunk: ReadableStreamReadResult<string>;
    try {
      chunk = await reader.read();
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new GameRequestError(OFFLINE, "network");
    }
    if (chunk.done) break;
    buffer += chunk.value;
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      const event = JSON.parse(line) as ClientGameEvent;
      onEvent(event);
      if (event.type === "done") return event.html;
      if (event.type === "error") throw new GameRequestError(event.message, event.code);
    }
  }
  throw new GameRequestError("The game engine stopped before the game was ready. Please try again.", "incomplete");
}
