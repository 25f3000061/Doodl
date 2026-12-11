import { getStroke, type StrokeOptions } from "perfect-freehand";

/** Canvas aspect ratio (width / height). Landscape suits 2D platformer levels. */
export const CANVAS_ASPECT = 4 / 3;

/** Longest side of the exported PNG, in pixels. */
export const EXPORT_MAX_SIDE = 1024;

export const COLORS = {
  black: "#000000",
  red: "#e11d1d",
  blue: "#1d4ed8",
  green: "#15803d",
} as const;

export type ColorName = keyof typeof COLORS;
export type Tool = "pen" | "eraser";

/**
 * One stroke. Points are stored normalised to the canvas width
 * ([x / width, y / width, pressure]) so the drawing survives resizes
 * and can be re-rendered at any export resolution.
 */
export interface Stroke {
  tool: Tool;
  color: ColorName;
  points: [number, number, number][];
  /** True when pressure came from a stylus rather than being simulated. */
  realPressure: boolean;
}

/** Stroke diameter as a fraction of canvas width. */
const PEN_SIZE = 0.011;
const ERASER_SIZE = 0.045;

function strokeOptions(stroke: Stroke, width: number, last: boolean): StrokeOptions {
  const isEraser = stroke.tool === "eraser";
  return {
    size: (isEraser ? ERASER_SIZE : PEN_SIZE) * width,
    thinning: isEraser ? 0 : 0.5,
    smoothing: 0.5,
    streamline: 0.5,
    simulatePressure: !stroke.realPressure,
    last,
  };
}

/** Turns perfect-freehand outline points into an SVG path string. */
function outlineToPath(outline: number[][]): string {
  const n = outline.length;
  if (n < 4) return "";
  const avg = (a: number, b: number) => (a + b) / 2;
  const p = (i: number) => outline[i % n] as [number, number];
  const [a0, a1] = [p(0), p(1)];
  const a2 = p(2);
  let d = `M${a0[0].toFixed(2)},${a0[1].toFixed(2)} Q${a1[0].toFixed(2)},${a1[1].toFixed(2)} ${avg(a1[0], a2[0]).toFixed(2)},${avg(a1[1], a2[1]).toFixed(2)} T`;
  for (let i = 2; i < n - 1; i++) {
    const c = p(i);
    const nx = p(i + 1);
    d += `${avg(c[0], nx[0]).toFixed(2)},${avg(c[1], nx[1]).toFixed(2)} `;
  }
  return d + "Z";
}

/** Draws strokes onto a 2D context whose drawing area is `width` units wide. */
export function renderStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: readonly Stroke[],
  width: number,
  liveStroke?: Stroke | null,
): void {
  const all = liveStroke ? [...strokes, liveStroke] : strokes;
  for (const stroke of all) {
    if (stroke.points.length === 0) continue;
    const pts = stroke.points.map(([x, y, p]) => [x * width, y * width, p]);
    const outline = getStroke(pts, strokeOptions(stroke, width, stroke !== liveStroke));
    const path = outlineToPath(outline);
    if (!path) continue;
    ctx.globalCompositeOperation = stroke.tool === "eraser" ? "destination-out" : "source-over";
    ctx.fillStyle = stroke.tool === "eraser" ? "#000" : COLORS[stroke.color];
    ctx.fill(new Path2D(path));
  }
  ctx.globalCompositeOperation = "source-over";
}

/**
 * Renders the drawing to a PNG on a white background, with the longest side
 * at most `maxSide` (default and cap: EXPORT_MAX_SIDE) pixels. Returns raw base64 (no `data:` prefix).
 */
export function exportPNG(
  strokes: readonly Stroke[],
  aspect: number = CANVAS_ASPECT,
  maxSide: number = EXPORT_MAX_SIDE,
): string {
  const side = Math.min(maxSide, EXPORT_MAX_SIDE);
  const width = aspect >= 1 ? side : Math.round(side * aspect);
  const height = aspect >= 1 ? Math.round(side / aspect) : side;

  // Strokes go on their own layer so the eraser cuts ink, not the white background.
  const ink = document.createElement("canvas");
  ink.width = width;
  ink.height = height;
  const inkCtx = ink.getContext("2d");
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const outCtx = out.getContext("2d");
  if (!inkCtx || !outCtx) throw new Error("Canvas 2D context unavailable");

  renderStrokes(inkCtx, strokes, width);
  outCtx.fillStyle = "#ffffff";
  outCtx.fillRect(0, 0, width, height);
  outCtx.drawImage(ink, 0, 0);

  return out.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
}
