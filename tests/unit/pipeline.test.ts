import { beforeEach, describe, expect, it, vi } from "vitest";

const streamCompletion = vi.fn();
vi.mock("@/lib/claude", () => ({ streamCompletion: (...args: unknown[]) => streamCompletion(...args) }));

const { runGamePipeline, ValidationFailedError } = await import("@/lib/pipeline");

const GOOD = "```html\n<html><body><canvas></canvas><script>requestAnimationFrame(()=>{})</script></body></html>\n```";
const BAD = "```html\n<html><body><canvas></canvas><script>fetch('/x');requestAnimationFrame(()=>{})</script></body></html>\n```";
const reply = (text: string) => ({ text, stopReason: "end_turn", usage: { inputTokens: 1, outputTokens: 1 }, model: "test", mocked: false });

describe("runGamePipeline", () => {
  beforeEach(() => streamCompletion.mockReset());

  it("returns the html on the first valid reply", async () => {
    streamCompletion.mockResolvedValueOnce(reply(GOOD));
    const out = await runGamePipeline({ kind: "generate", imageBase64: "iVBORw0KGgo" }, () => {});
    expect(out.attempts).toBe(1);
    expect(out.html).toContain("<canvas>");
  });

  it("retries once, feeding the validation errors back to Claude", async () => {
    streamCompletion.mockResolvedValueOnce(reply(BAD)).mockResolvedValueOnce(reply(GOOD));
    const events: unknown[] = [];
    const out = await runGamePipeline({ kind: "edit", currentHtml: "<html></html>", instruction: "faster" }, (e) => events.push(e));
    expect(out.attempts).toBe(2);
    expect(events).toContainEqual(expect.objectContaining({ type: "retry", attempt: 2 }));
    const second = streamCompletion.mock.calls[1]![0] as { messages: { role: string; content: unknown }[] };
    expect(second.messages).toHaveLength(3);
    expect(second.messages[1]!.role).toBe("assistant");
    expect(String(second.messages[2]!.content)).toMatch(/fetch\(\)/);
  });

  it("gives up after the retry also fails", async () => {
    streamCompletion.mockResolvedValue(reply(BAD));
    await expect(runGamePipeline({ kind: "generate", imageBase64: "x" }, () => {})).rejects.toBeInstanceOf(ValidationFailedError);
    expect(streamCompletion).toHaveBeenCalledTimes(2);
  });
});
