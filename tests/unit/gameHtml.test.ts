import { describe, expect, it } from "vitest";
import { GAME_CSP, injectCsp } from "@/lib/gameHtml";

const META = `<meta http-equiv="Content-Security-Policy" content="${GAME_CSP}">`;

describe("injectCsp", () => {
  it("uses exactly the policy from the spec", () => {
    expect(GAME_CSP).toBe(
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:",
    );
  });

  it("puts the CSP first inside an existing <head>", () => {
    const out = injectCsp('<!DOCTYPE html><html><head lang="en"><script>1</script></head></html>');
    expect(out).toBe(`<!DOCTYPE html><html><head lang="en">${META}<script>1</script></head></html>`);
  });

  it("creates a <head> when there is none", () => {
    expect(injectCsp("<html><body></body></html>")).toBe(`<html><head>${META}</head><body></body></html>`);
    expect(injectCsp("<!doctype html><canvas></canvas>")).toBe(`<!doctype html><head>${META}</head><canvas></canvas>`);
  });
});
