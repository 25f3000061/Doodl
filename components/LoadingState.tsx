"use client";

import { useEffect, useRef, useState } from "react";
import { CANVAS_ASPECT, renderStrokes, type Stroke } from "@/lib/drawing";

const MESSAGES = [
  "Teaching your stick figure to jump…",
  "Sharpening the spikes…",
  "Polishing the coins…",
  "Planting the flag…",
  "Tuning gravity…",
  "Making sure every jump is possible…",
  "Waking up the enemies…",
];

interface LoadingStateProps {
  strokes: readonly Stroke[];
  /** Characters of game code written so far. */
  chars: number;
  /** 2 when the first attempt failed checks and Claude is fixing it. */
  attempt: number;
  onCancel: () => void;
}

/** The user's own doodle redrawing itself stroke by stroke, with rotating messages. */
export default function LoadingState({ strokes, chars, attempt, onCancel }: LoadingStateProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [message, setMessage] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setMessage((m) => (m + 1) % MESSAGES.length), 2500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const total = strokes.reduce((n, s) => n + s.points.length, 0);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const DRAW_MS = Math.min(3200, 900 + total * 6);
    const HOLD_MS = 900;
    let frame = 0;
    const start = performance.now();

    const paint = (now: number) => {
      const width = canvas.getBoundingClientRect().width;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(width * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round((width / CANVAS_ASPECT) * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, width / CANVAS_ASPECT);

      const t = reduceMotion ? 1 : Math.min(1, ((now - start) % (DRAW_MS + HOLD_MS)) / DRAW_MS);
      let budget = Math.ceil(t * total);
      const done: Stroke[] = [];
      let partial: Stroke | null = null;
      for (const s of strokes) {
        if (budget <= 0) break;
        if (s.points.length <= budget) {
          done.push(s);
          budget -= s.points.length;
        } else {
          partial = { ...s, points: s.points.slice(0, budget) };
          budget = 0;
        }
      }
      renderStrokes(ctx, done, width, partial);
      if (!reduceMotion) frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [strokes]);

  return (
    <section aria-labelledby="loading-title" className="flex w-full flex-col items-center gap-3">
      <div className="relative w-full overflow-hidden rounded-2xl border-2 border-black bg-white">
        <canvas ref={canvasRef} aria-hidden="true" className="block w-full" style={{ aspectRatio: CANVAS_ASPECT }} />
        <div className="absolute inset-x-0 bottom-0 h-1 bg-black/10">
          <div className="h-full animate-[loading_1.6s_ease-in-out_infinite] bg-accent" style={{ width: "35%" }} />
        </div>
      </div>
      <h2 id="loading-title" className="sr-only">
        Building your game
      </h2>
      <p aria-live="polite" className="min-h-7 text-center text-lg font-semibold">
        {attempt > 1 ? "Fixing a few things so it plays right…" : MESSAGES[message]}
      </p>
      <p className="text-sm text-neutral-600">
        {chars > 0 ? `${Math.max(1, Math.round(chars / 1000))}k characters of game code written` : "Claude is looking at your doodle"}
      </p>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-full px-4 py-2 text-sm font-semibold underline underline-offset-2 hover:text-accent focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Cancel
      </button>
    </section>
  );
}
