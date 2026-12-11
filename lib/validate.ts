/**
 * Checks generated HTML before it is shown (SPEC section 6). Pure functions,
 * safe to import from the server, the client and tests.
 */

export const MAX_HTML_BYTES = 200 * 1024;

const HTML_BLOCK = /```html[ \t]*\r?\n([\s\S]*?)```/gi;

/** URLs that are allowed to appear: XML namespaces used by createElementNS, never fetched. */
const NAMESPACE_URL = /^https?:\/\/www\.w3\.org\//i;

interface Rule {
  test: (html: string) => boolean;
  message: string;
}

/** Each rule describes a forbidden capability; `test` returns true when it is present. */
const FORBIDDEN: Rule[] = [
  { test: (h) => /\bfetch\s*\(/.test(h), message: "Uses fetch(). Games must not make network requests." },
  { test: (h) => /\bXMLHttpRequest\b/.test(h), message: "Uses XMLHttpRequest. Games must not make network requests." },
  { test: (h) => /\bWebSocket\b/.test(h), message: "Uses WebSocket. Games must not make network requests." },
  { test: (h) => /\bEventSource\b/.test(h), message: "Uses EventSource. Games must not make network requests." },
  { test: (h) => /\bsendBeacon\b/.test(h), message: "Uses navigator.sendBeacon. Games must not make network requests." },
  { test: (h) => /\bimport\s*\(/.test(h), message: "Uses dynamic import(). Everything must be inline." },
  { test: (h) => /<script\b[^>]*\bsrc\s*=/i.test(h), message: "Has a <script src=...>. All scripts must be inline." },
  { test: (h) => /<link\b/i.test(h), message: "Has a <link> tag. Styles and fonts must be inline." },
  { test: (h) => /\blocalStorage\b/.test(h), message: "Uses localStorage, which is not available in the sandbox." },
  { test: (h) => /\bsessionStorage\b/.test(h), message: "Uses sessionStorage, which is not available in the sandbox." },
  { test: (h) => /\bindexedDB\b/.test(h), message: "Uses indexedDB, which is not available in the sandbox." },
  { test: (h) => /\bdocument\s*\.\s*cookie\b/.test(h), message: "Uses document.cookie." },
  {
    // window.parent / window.top / self.top / bare parent.x or top.x, unless it is .postMessage
    test: (h) =>
      /\b(?:window|self|globalThis)\s*\.\s*(?:parent|top|opener)\b(?!\s*\.\s*postMessage\b)/.test(h) ||
      /(?<![\w$.])(?:parent|top)\s*\.\s*(?!postMessage\b)[A-Za-z_$]/.test(h),
    message: "Accesses window.parent or window.top. Only postMessage is allowed.",
  },
];

/** Pulls the single ```html block out of the model's reply. */
export function extractHtml(text: string): { html: string | null; errors: string[] } {
  const blocks = [...text.matchAll(HTML_BLOCK)].map((m) => (m[1] ?? "").trim());
  if (blocks.length === 0) return { html: null, errors: ["No ```html code block was found in the reply."] };
  if (blocks.length > 1) {
    return { html: null, errors: [`Expected exactly one \`\`\`html block but found ${blocks.length}.`] };
  }
  return { html: blocks[0] ?? "", errors: [] };
}

/** Finds external URLs (anything http(s):// or protocol-relative in src/href/url()). */
function externalUrls(html: string): string[] {
  const found = new Set<string>();
  for (const m of html.matchAll(/https?:\/\/[^\s"'`<>)]+/gi)) {
    if (!NAMESPACE_URL.test(m[0])) found.add(m[0]);
  }
  for (const m of html.matchAll(/(?:src|href)\s*=\s*["']\s*(\/\/[^"']+)/gi)) found.add(m[1] ?? "");
  for (const m of html.matchAll(/url\(\s*["']?\s*(\/\/[^)"']+)/gi)) found.add(m[1] ?? "");
  return [...found].filter(Boolean);
}

/** Returns a list of human-readable failures; empty means the game may be shown. */
export function validateGameHtml(html: string): string[] {
  const errors: string[] = [];
  const bytes = new TextEncoder().encode(html).length;
  if (bytes >= MAX_HTML_BYTES) {
    errors.push(`The file is ${Math.round(bytes / 1024)} KB; it must be under ${MAX_HTML_BYTES / 1024} KB.`);
  }
  if (!/<canvas\b/i.test(html)) errors.push("Missing a <canvas> element.");
  if (!/\brequestAnimationFrame\b/.test(html)) errors.push("Missing a requestAnimationFrame game loop.");
  for (const rule of FORBIDDEN) if (rule.test(html)) errors.push(rule.message);
  const urls = externalUrls(html);
  if (urls.length > 0) {
    errors.push(`References external URLs (${urls.slice(0, 3).join(", ")}). No network access is allowed.`);
  }
  return errors;
}

export type ValidationResult = { ok: true; html: string } | { ok: false; errors: string[] };

/** Extracts and validates a model reply in one step. */
export function validateModelOutput(text: string): ValidationResult {
  const { html, errors } = extractHtml(text);
  if (html === null) return { ok: false, errors };
  const problems = validateGameHtml(html);
  return problems.length === 0 ? { ok: true, html } : { ok: false, errors: problems };
}
