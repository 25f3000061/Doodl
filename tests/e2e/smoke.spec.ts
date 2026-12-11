import { expect, test, type Page } from "@playwright/test";

/** A tiny but valid game: canvas + rAF + the postMessage key listener. */
const FIXTURE_GAME = `<!DOCTYPE html><html><head><title>Fixture</title></head><body style="margin:0">
<canvas id="c" width="400" height="300"></canvas>
<script>
const ctx = document.getElementById('c').getContext('2d');
let x = 20;
window.addEventListener('message', (e) => { if (e.data && e.data.type === 'key' && e.data.down) x += 10; });
function loop() { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 400, 300); ctx.fillStyle = '#000'; ctx.fillRect(x, 200, 20, 40); ctx.fillText('FIXTURE GAME', 20, 30); requestAnimationFrame(loop); }
requestAnimationFrame(loop);
</script></body></html>`;

/** Mocks the Claude-backed endpoint with the same NDJSON stream the server sends. */
async function mockGenerate(page: Page) {
  const requests: { image: string; description?: string }[] = [];
  await page.route("**/api/generate", async (route) => {
    requests.push(route.request().postDataJSON());
    const body =
      [
        { type: "progress", attempt: 1, chars: 1200 },
        { type: "progress", attempt: 1, chars: 2400 },
        { type: "done", html: FIXTURE_GAME, attempts: 1, ms: 42 },
      ]
        .map((e) => JSON.stringify(e))
        .join("\n") + "\n";
    await route.fulfill({ status: 200, contentType: "application/x-ndjson", body });
  });
  return requests;
}

/** Draws a few strokes on the canvas: ground, a stick figure and a flag pole. */
async function drawDoodle(page: Page) {
  const canvas = page.getByRole("img", { name: /Drawing canvas/ });
  const box = await canvas.boundingBox();
  if (!box) throw new Error("canvas not visible");
  const strokes: [number, number][][] = [
    [[0.05, 0.85], [0.5, 0.86], [0.95, 0.84]],
    [[0.2, 0.55], [0.2, 0.72]],
    [[0.15, 0.62], [0.25, 0.62]],
    [[0.85, 0.5], [0.85, 0.84]],
  ];
  for (const stroke of strokes) {
    const [first, ...rest] = stroke;
    await page.mouse.move(box.x + first![0] * box.width, box.y + first![1] * box.height);
    await page.mouse.down();
    for (const [x, y] of rest) await page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: 8 });
    await page.mouse.up();
  }
}

test("draw a doodle, press Play, and the game renders in a locked-down iframe", async ({ page }) => {
  const requests = await mockGenerate(page);
  await page.goto("/");

  const play = page.getByRole("button", { name: "Play your doodle" });
  await expect(play).toBeDisabled();

  await drawDoodle(page);
  await page.getByLabel("Describe your game (optional)").fill("red things are lava");
  await expect(play).toBeEnabled();
  await play.click();

  const frame = page.locator('iframe[title="Your game"]');
  await expect(frame).toBeVisible();

  // Security: sandbox exactly allow-scripts, and the CSP is injected.
  await expect(frame).toHaveAttribute("sandbox", "allow-scripts");
  const srcdoc = (await frame.getAttribute("srcdoc")) ?? "";
  expect(srcdoc).toContain(
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:">`,
  );

  // The game actually runs inside the frame.
  const game = page.frameLocator('iframe[title="Your game"]');
  await expect(game.locator("canvas")).toBeVisible();

  // The request carried a real PNG (max 1024px) and the description.
  expect(requests).toHaveLength(1);
  expect(requests[0]!.image.startsWith("iVBORw0KGgo")).toBe(true);
  expect(requests[0]!.description).toBe("red things are lava");

  // Restart and Back to drawing work, and the doodle is still there.
  await page.getByRole("button", { name: "Restart" }).click();
  await expect(frame).toBeVisible();
  await page.getByRole("button", { name: "Back to drawing" }).click();
  await expect(page.getByRole("img", { name: /Drawing canvas/ })).toBeVisible();
  await expect(play).toBeEnabled();
});
