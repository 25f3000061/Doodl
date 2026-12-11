/** Checks generated HTML before it is shown. Full rule set lands in Phase 4. */

const HTML_BLOCK = /```html[ \t]*\r?\n([\s\S]*?)```/gi;

/** Pulls the game out of the model's reply. */
export function extractHtml(text: string): { html: string | null; errors: string[] } {
  const blocks = [...text.matchAll(HTML_BLOCK)].map((m) => (m[1] ?? "").trim());
  if (blocks.length === 0) return { html: null, errors: ["No ```html code block was found in the reply."] };
  if (blocks.length > 1) return { html: null, errors: [`Expected exactly one \`\`\`html block but found ${blocks.length}.`] };
  return { html: blocks[0] ?? "", errors: [] };
}

export type ValidationResult = { ok: true; html: string } | { ok: false; errors: string[] };

export function validateModelOutput(text: string): ValidationResult {
  const { html, errors } = extractHtml(text);
  if (html === null) return { ok: false, errors };
  return { ok: true, html };
}
