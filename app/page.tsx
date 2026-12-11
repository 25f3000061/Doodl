"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import DrawingCanvas, { type DrawingCanvasHandle, type HistoryState } from "@/components/DrawingCanvas";
import GameFrame from "@/components/GameFrame";
import Toolbar from "@/components/Toolbar";
import type { ColorName, Stroke, Tool } from "@/lib/drawing";
import { GameRequestError, requestGame } from "@/lib/gameClient";

type View = "draw" | "generating" | "play" | "error";

/** Width cap that keeps a 4:3 stage plus the surrounding UI inside the viewport. */
const STAGE_WIDTH =
  "w-full max-w-[min(100%,calc((100dvh-14rem)*4/3))] sm:max-w-[min(100%,calc((100dvh-17rem)*4/3))]";

const btnSecondary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border-2 border-black px-4 text-sm font-semibold " +
  "hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40 " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent";

// Main draw + play screen.
export default function Home() {
  const canvas = useRef<DrawingCanvasHandle>(null);
  const abort = useRef<AbortController | null>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<ColorName>("black");
  const [description, setDescription] = useState("");
  const [hist, setHist] = useState<HistoryState>({ canUndo: false, canRedo: false, isEmpty: true });
  const onHistoryChange = useCallback((s: HistoryState) => setHist(s), []);

  const [view, setView] = useState<View>("draw");
  const [, setStrokes] = useState<readonly Stroke[]>([]);
  const [progress, setProgress] = useState({ chars: 0, attempt: 1 });
  const [error, setError] = useState<{ message: string; code: string } | null>(null);
  const [gameHtml, setGameHtml] = useState<string | null>(null);
  const [restartToken, setRestartToken] = useState(0);

  useEffect(() => () => abort.current?.abort(), []);

  const play = async () => {
    const handle = canvas.current;
    if (!handle || hist.isEmpty) return;
    const image = handle.exportPNG();
    setStrokes(handle.getStrokes());
    setProgress({ chars: 0, attempt: 1 });
    setError(null);
    setView("generating");

    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    try {
      const html = await requestGame(
        "/api/generate",
        { image, description: description.trim() || undefined },
        (e) => {
          if (e.type === "progress") setProgress({ chars: e.chars, attempt: e.attempt });
          if (e.type === "retry") setProgress({ chars: 0, attempt: e.attempt });
        },
        controller.signal,
      );
      setGameHtml(html);
      setRestartToken(0);
      setView("play");
    } catch (err) {
      if (controller.signal.aborted) return;
      const e = err instanceof GameRequestError ? err : new GameRequestError("Something went wrong.", "unknown");
      setError({ message: e.message, code: e.code });
      setView("error");
    }
  };

  const backToDrawing = () => {
    abort.current?.abort();
    setView("draw");
  };

  const drawing = view === "draw";

  return (
    <main className="mx-auto flex h-dvh w-full max-w-5xl flex-col items-center overflow-hidden px-3 py-3 sm:px-6 sm:py-5">
      <header className="flex w-full shrink-0 items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Doodle<span className="text-accent">Arcade</span>
        </h1>
        <p className="hidden text-sm text-neutral-600 sm:block">Draw anything. Play it 10 seconds later.</p>
      </header>

      {/* Drawing UI stays mounted (just hidden) so the doodle survives a round trip to the game. */}
      <div className={drawing ? "contents" : "hidden"}>
        <div className="mt-2 shrink-0 sm:mt-4">
          <Toolbar
            tool={tool}
            color={color}
            canUndo={hist.canUndo}
            canRedo={hist.canRedo}
            canClear={!hist.isEmpty || hist.canUndo}
            onToolChange={setTool}
            onColorChange={(c) => {
              setColor(c);
              setTool("pen");
            }}
            onUndo={() => canvas.current?.undo()}
            onRedo={() => canvas.current?.redo()}
            onClear={() => canvas.current?.clear()}
          />
        </div>

        <div className={`mt-2 sm:mt-4 ${STAGE_WIDTH}`}>
          <DrawingCanvas ref={canvas} tool={tool} color={color} onHistoryChange={onHistoryChange} />
        </div>

        <div className={`mt-3 flex shrink-0 items-center gap-3 sm:mt-4 ${STAGE_WIDTH}`}>
          <label htmlFor="describe" className="sr-only">
            Describe your game (optional)
          </label>
          <input
            id="describe"
            type="text"
            value={description}
            maxLength={200}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe your game (optional), e.g. red things are lava"
            className="h-12 min-w-0 flex-1 rounded-full border-2 border-black/20 px-4 text-base placeholder:text-neutral-500 focus-visible:border-black focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
          <button
            type="button"
            onClick={play}
            disabled={hist.isEmpty}
            aria-label="Play your doodle"
            className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-accent text-lg font-bold text-black shadow-[0_4px_0_#000] transition hover:brightness-105 active:translate-y-0.5 active:shadow-[0_2px_0_#000] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-black sm:h-24 sm:w-24 sm:text-xl"
          >
            Play&nbsp;▶
          </button>
        </div>
      </div>

      {view === "generating" && (
        <section aria-live="polite" className={`mt-4 flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-black ${STAGE_WIDTH}`}>
          <p className="text-lg font-semibold">Building your game…</p>
          <p className="text-sm text-neutral-600">
            {progress.attempt > 1 ? "Fixing a few things · " : ""}
            {Math.round(progress.chars / 1000)}k characters written
          </p>
          <button type="button" className={btnSecondary} onClick={backToDrawing}>
            Cancel
          </button>
        </section>
      )}

      {view === "error" && error && (
        <section role="alert" className={`mt-4 flex aspect-[4/3] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-black p-6 text-center ${STAGE_WIDTH}`}>
          <p className="text-lg font-semibold">{error.message}</p>
          <div className="flex gap-3">
            <button type="button" className={btnSecondary} onClick={play}>
              Try again
            </button>
            <button type="button" className={btnSecondary} onClick={backToDrawing}>
              Back to drawing
            </button>
          </div>
        </section>
      )}

      {view === "play" && gameHtml && (
        <>
          <div className={`mt-2 aspect-[4/3] sm:mt-4 ${STAGE_WIDTH}`}>
            <GameFrame html={gameHtml} restartToken={restartToken} />
          </div>
          <div className={`mt-3 flex flex-wrap items-center justify-center gap-2 ${STAGE_WIDTH}`}>
            <button type="button" className={btnSecondary} onClick={() => setRestartToken((t) => t + 1)}>
              Restart
            </button>
            <button type="button" className={btnSecondary} onClick={backToDrawing}>
              Back to drawing
            </button>
          </div>
        </>
      )}
    </main>
  );
}
