/** Small helpers shared by route handlers. */

export function jsonError(status: number, code: string, message: string, headers?: HeadersInit) {
  return Response.json({ error: { code, message } }, { status, headers });
}

/** Best-effort client IP (Vercel and most proxies set x-forwarded-for). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

/** Decoded byte length of a base64 string without allocating a buffer. */
export function base64Bytes(b64: string): number {
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

/** True when the base64 string starts with the PNG signature. */
export function isPngBase64(b64: string): boolean {
  return b64.startsWith("iVBORw0KGgo");
}
