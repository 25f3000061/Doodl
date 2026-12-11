/**
 * Draws the 10 sample doodles used by the eval as PNGs, with no dependencies:
 * a tiny RGB rasteriser plus a minimal PNG encoder (zlib from Node).
 */
import { deflateSync } from "node:zlib";

type RGB = [number, number, number];
type Pt = [number, number];

export const INK: Record<"black" | "red" | "blue" | "green", RGB> = {
  black: [0, 0, 0],
  red: [225, 29, 29],
  blue: [29, 78, 216],
  green: [21, 128, 61],
};

const W = 1024;
const H = 768;

class Sketch {
  readonly px = new Uint8Array(W * H * 3).fill(255);

  dot(cx: number, cy: number, r: number, c: RGB) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (x < 0 || y < 0 || x >= W || y >= H || (x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
        const i = (y * W + x) * 3;
        this.px[i] = c[0];
        this.px[i + 1] = c[1];
        this.px[i + 2] = c[2];
      }
    }
  }

  /** Polyline in 0..1 coordinates with a slight hand-drawn wobble. */
  line(points: Pt[], c: RGB = INK.black, width = 5) {
    for (let k = 0; k < points.length - 1; k++) {
      const [x1, y1] = points[k]!;
      const [x2, y2] = points[k + 1]!;
      const steps = Math.max(2, Math.hypot((x2 - x1) * W, (y2 - y1) * H) / 2);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const wobble = Math.sin((x1 + t * (x2 - x1)) * 40 + k) * 1.5;
        this.dot((x1 + t * (x2 - x1)) * W, (y1 + t * (y2 - y1)) * H + wobble, width / 2, c);
      }
    }
  }

  circle(cx: number, cy: number, r: number, c: RGB = INK.black, width = 5) {
    const pts: Pt[] = [];
    for (let a = 0; a <= 32; a++) pts.push([cx + (Math.cos((a / 32) * Math.PI * 2) * r) / (W / H), cy + Math.sin((a / 32) * Math.PI * 2) * r]);
    this.line(pts, c, width);
  }

  stickFigure(x: number, y: number) {
    this.circle(x, y - 0.1, 0.025);
    this.line([[x, y - 0.075], [x, y - 0.03]]);
    this.line([[x - 0.025, y - 0.06], [x + 0.025, y - 0.06]]);
    this.line([[x - 0.02, y], [x, y - 0.03], [x + 0.02, y]]);
  }

  flag(x: number, y: number) {
    this.line([[x, y], [x, y - 0.15]]);
    this.line([[x, y - 0.15], [x + 0.06, y - 0.12], [x, y - 0.09]], INK.green);
  }

  spikes(x: number, y: number, w: number, n = 4) {
    const pts: Pt[] = [];
    for (let i = 0; i <= n * 2; i++) pts.push([x + (i * w) / (n * 2), i % 2 ? y - 0.05 : y]);
    this.line(pts, INK.red);
  }

  coin(x: number, y: number) {
    this.circle(x, y, 0.018, INK.black, 4);
  }

  png(): Buffer {
    const raw = Buffer.alloc((W * 3 + 1) * H);
    for (let y = 0; y < H; y++) {
      raw[y * (W * 3 + 1)] = 0;
      Buffer.from(this.px.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1);
    }
    const chunk = (type: string, data: Buffer) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length);
      const td = Buffer.concat([Buffer.from(type), data]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(td));
      return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(W, 0);
    ihdr.writeUInt32BE(H, 4);
    ihdr.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", ihdr),
      chunk("IDAT", deflateSync(raw)),
      chunk("IEND", Buffer.alloc(0)),
    ]);
  }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface SampleDoodle {
  name: string;
  description?: string;
  draw: (s: Sketch) => void;
}

export const SAMPLES: SampleDoodle[] = [
  { name: "01-ground-and-flag", draw: (s) => { s.line([[0.04, 0.85], [0.96, 0.85]]); s.stickFigure(0.1, 0.85); s.flag(0.9, 0.85); } },
  {
    name: "02-staircase-coins",
    draw: (s) => {
      s.line([[0.04, 0.88], [0.3, 0.88]]);
      [[0.3, 0.72], [0.5, 0.58], [0.7, 0.44]].forEach(([x, y]) => { s.line([[x!, y!], [x! + 0.15, y!]]); s.coin(x! + 0.075, y! - 0.06); });
      s.stickFigure(0.1, 0.88);
      s.flag(0.82, 0.44);
    },
  },
  {
    name: "03-spike-run",
    description: "red zigzags are spikes",
    draw: (s) => { s.line([[0.04, 0.85], [0.96, 0.85]]); s.spikes(0.3, 0.85, 0.08); s.spikes(0.55, 0.85, 0.08); s.spikes(0.75, 0.85, 0.06, 3); s.stickFigure(0.1, 0.85); s.flag(0.92, 0.85); },
  },
  {
    name: "04-lava-pit",
    description: "red things are lava",
    draw: (s) => {
      s.line([[0.04, 0.8], [0.3, 0.8]]);
      s.line([[0.7, 0.8], [0.96, 0.8]]);
      s.line([[0.3, 0.92], [0.4, 0.9], [0.5, 0.93], [0.6, 0.9], [0.7, 0.92]], INK.red, 8);
      s.line([[0.42, 0.66], [0.58, 0.66]]);
      s.stickFigure(0.1, 0.8);
      s.flag(0.9, 0.8);
    },
  },
  {
    name: "05-blob-enemy",
    draw: (s) => {
      s.line([[0.04, 0.85], [0.96, 0.85]]);
      s.circle(0.5, 0.8, 0.05, INK.blue);
      s.dot(0.49 * 1024, 0.79 * 768, 4, INK.blue);
      s.dot(0.52 * 1024, 0.79 * 768, 4, INK.blue);
      s.line([[0.6, 0.65], [0.75, 0.65]]);
      s.stickFigure(0.1, 0.85);
      s.flag(0.9, 0.85);
    },
  },
  {
    name: "06-tower-climb",
    draw: (s) => {
      s.line([[0.04, 0.92], [0.96, 0.92]]);
      [[0.2, 0.78], [0.45, 0.65], [0.2, 0.52], [0.45, 0.39], [0.2, 0.26]].forEach(([x, y]) => s.line([[x!, y!], [x! + 0.18, y!]]));
      s.stickFigure(0.6, 0.92);
      s.flag(0.27, 0.26);
    },
  },
  {
    name: "07-floating-islands",
    description: "green is grass, blue is water",
    draw: (s) => {
      s.line([[0.02, 0.95], [0.98, 0.95]], INK.blue, 8);
      [[0.05, 0.75, 0.18], [0.32, 0.65, 0.14], [0.55, 0.7, 0.14], [0.78, 0.6, 0.18]].forEach(([x, y, w]) => s.line([[x!, y!], [x! + w!, y!]], INK.green, 7));
      s.stickFigure(0.1, 0.75);
      s.coin(0.39, 0.58);
      s.coin(0.62, 0.63);
      s.flag(0.9, 0.6);
    },
  },
  {
    name: "08-corridor",
    draw: (s) => {
      s.line([[0.04, 0.88], [0.96, 0.88]]);
      s.line([[0.04, 0.2], [0.96, 0.2]]);
      s.line([[0.35, 0.88], [0.35, 0.68]]);
      s.line([[0.6, 0.2], [0.6, 0.55]]);
      s.line([[0.75, 0.88], [0.75, 0.7]]);
      s.stickFigure(0.1, 0.88);
      s.flag(0.92, 0.88);
    },
  },
  {
    name: "09-star-goal",
    draw: (s) => {
      s.line([[0.04, 0.85], [0.4, 0.85]]);
      s.line([[0.5, 0.7], [0.7, 0.7]]);
      s.line([[0.78, 0.55], [0.96, 0.55]]);
      for (let i = 0; i < 5; i++) s.coin(0.1 + i * 0.06, 0.78);
      const star: Pt[] = [];
      for (let i = 0; i <= 10; i++) {
        const r = i % 2 ? 0.025 : 0.06;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        star.push([0.88 + (Math.cos(a) * r * 0.75), 0.42 + Math.sin(a) * r]);
      }
      s.line(star, INK.black, 4);
      s.stickFigure(0.08, 0.85);
    },
  },
  {
    name: "10-abstract-scribble",
    draw: (s) => {
      const pts: Pt[] = [];
      for (let i = 0; i <= 60; i++) pts.push([0.15 + i * 0.012, 0.5 + Math.sin(i * 0.5) * 0.2 * Math.cos(i * 0.13)]);
      s.line(pts);
      s.circle(0.3, 0.3, 0.05, INK.red);
      s.circle(0.75, 0.75, 0.04, INK.green);
    },
  },
];

export function renderSample(sample: SampleDoodle): Buffer {
  const sketch = new Sketch();
  sample.draw(sketch);
  return sketch.png();
}
