import { describe, expect, it } from "vitest";
import { mockGameHtml } from "@/lib/mockGame";
import { extractHtml, MAX_HTML_BYTES, validateGameHtml, validateModelOutput } from "@/lib/validate";

const GOOD = `<!DOCTYPE html><html><head><style>body{margin:0}</style></head><body>
<canvas id="c"></canvas>
<script>
const ctx = document.getElementById('c').getContext('2d');
window.addEventListener('message', (e) => { if (e.data && e.data.type === 'key') {} });
const rect = ctx.canvas.getBoundingClientRect(); const y = rect.top;
const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
function loop(t) { requestAnimationFrame(loop); }
requestAnimationFrame(loop);
</script></body></html>`;

const wrap = (html: string) => "```html\n" + html + "\n```";
const withScript = (code: string) => GOOD.replace("requestAnimationFrame(loop);\n</script>", `requestAnimationFrame(loop);\n${code}\n</script>`);

describe("extractHtml", () => {
  it("extracts a single html block", () => {
    expect(extractHtml("Sure!\n" + wrap(GOOD) + "\nEnjoy").html).toBe(GOOD);
  });

  it("fails when there is no html block", () => {
    const r = extractHtml("<html><canvas></canvas></html>");
    expect(r.html).toBeNull();
    expect(r.errors[0]).toMatch(/No ```html code block/);
  });

  it("fails when there are two html blocks", () => {
    const r = extractHtml(wrap(GOOD) + "\n" + wrap(GOOD));
    expect(r.html).toBeNull();
    expect(r.errors[0]).toMatch(/exactly one/);
  });
});

describe("validateGameHtml: passing examples", () => {
  it("accepts a minimal valid game", () => {
    expect(validateGameHtml(GOOD)).toEqual([]);
  });

  it("accepts the built-in mock game", () => {
    expect(validateGameHtml(mockGameHtml())).toEqual([]);
    expect(validateGameHtml(mockGameHtml({ hard: true, title: "Lava <run>" }))).toEqual([]);
  });

  it("allows postMessage to the parent and rect.top", () => {
    expect(validateGameHtml(withScript("window.parent.postMessage({type:'win'}, '*');"))).toEqual([]);
    expect(validateGameHtml(withScript("parent.postMessage('x', '*');"))).toEqual([]);
  });

  it("validateModelOutput returns the html on success", () => {
    expect(validateModelOutput(wrap(GOOD))).toEqual({ ok: true, html: GOOD });
  });
});

describe("validateGameHtml: failing examples", () => {
  const cases: [string, string, RegExp][] = [
    ["fetch", "fetch('/x')", /fetch\(\)/],
    ["XMLHttpRequest", "new XMLHttpRequest()", /XMLHttpRequest/],
    ["WebSocket", "new WebSocket('wss://x')", /WebSocket/],
    ["dynamic import", "import('./mod.js')", /dynamic import/],
    ["localStorage", "localStorage.setItem('a','b')", /localStorage/],
    ["document.cookie", "console.log(document.cookie)", /document\.cookie/],
    ["window.parent access", "window.parent.document.body.innerHTML = ''", /window\.parent/],
    ["window.top access", "window.top.location = 'x'", /window\.parent or window\.top/],
    ["bare top access", "top.location.href = 'x'", /window\.parent or window\.top/],
  ];
  for (const [name, code, msg] of cases) {
    it(`rejects ${name}`, () => {
      const errors = validateGameHtml(withScript(code));
      expect(errors.some((e) => msg.test(e))).toBe(true);
    });
  }

  it("rejects <script src>", () => {
    const errors = validateGameHtml(GOOD.replace("<head>", '<head><script src="game.js"></script>'));
    expect(errors.some((e) => /script src/.test(e))).toBe(true);
  });

  it("rejects <link>", () => {
    const errors = validateGameHtml(GOOD.replace("<head>", '<head><link rel="stylesheet" href="a.css">'));
    expect(errors.some((e) => /<link>/.test(e))).toBe(true);
  });

  it("rejects external URLs", () => {
    const errors = validateGameHtml(GOOD.replace("<style>", "<style>body{background:url(https://evil.example/x.png)}"));
    expect(errors.some((e) => /external URLs.*evil\.example/.test(e))).toBe(true);
  });

  it("rejects protocol-relative URLs", () => {
    const errors = validateGameHtml(GOOD.replace("<canvas", '<img src="//cdn.example/a.png"><canvas'));
    expect(errors.some((e) => /external URLs/.test(e))).toBe(true);
  });

  it("requires a canvas and requestAnimationFrame", () => {
    const errors = validateGameHtml("<html><body><script>setInterval(()=>{},16)</script></body></html>");
    expect(errors).toContain("Missing a <canvas> element.");
    expect(errors).toContain("Missing a requestAnimationFrame game loop.");
  });

  it("rejects files of 200 KB or more", () => {
    const big = GOOD.replace("</body>", `<!--${"x".repeat(MAX_HTML_BYTES)}--></body>`);
    expect(validateGameHtml(big).some((e) => /must be under 200 KB/.test(e))).toBe(true);
  });

  it("returns every failure at once so the retry can fix them all", () => {
    const errors = validateGameHtml("<html><script>fetch('/a'); localStorage.x = 1</script></html>");
    expect(errors.length).toBeGreaterThanOrEqual(4);
  });

  it("validateModelOutput reports extraction and validation errors", () => {
    expect(validateModelOutput("no code here")).toMatchObject({ ok: false });
    const r = validateModelOutput(wrap(withScript("fetch('/x')")));
    expect(r.ok).toBe(false);
  });
});
