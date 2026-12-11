/**
 * Hardening applied to every generated game right before it goes into the
 * sandboxed iframe. Shared by the client (GameFrame) and the server.
 */

/** Exactly the policy from SPEC section 4: no network access of any kind. */
export const GAME_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:";

const CSP_META = `<meta http-equiv="Content-Security-Policy" content="${GAME_CSP}">`;

/**
 * Injects the CSP meta tag as the first element of <head>, before any script
 * can run. If there is no <head>, one is created.
 */
export function injectCsp(html: string): string {
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (head) {
    const at = head.index + head[0].length;
    return html.slice(0, at) + CSP_META + html.slice(at);
  }
  const htmlTag = /<html(\s[^>]*)?>/i.exec(html);
  if (htmlTag) {
    const at = htmlTag.index + htmlTag[0].length;
    return html.slice(0, at) + `<head>${CSP_META}</head>` + html.slice(at);
  }
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  const at = doctype ? doctype[0].length : 0;
  return html.slice(0, at) + `<head>${CSP_META}</head>` + html.slice(at);
}
