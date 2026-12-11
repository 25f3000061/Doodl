"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import EditBar from "@/components/EditBar";
import DrawingCanvas, { type DrawingCanvasHandle, type HistoryState } from "@/components/DrawingCanvas";
import GameFrame from "@/components/GameFrame";
import LoadingState from "@/components/LoadingState";
import ShareButton from "@/components/ShareButton";
import SiteHeader from "@/components/SiteHeader";
import Toolbar from "@/components/Toolbar";
import type { ColorName, Stroke, Tool } from "@/lib/drawing";
import { GameRequestError, requestGame } from "@/lib/gameClient";

type View = "draw" | "generating" | "play" | "error";

/** Width cap that keeps a 4:3 stage plus the surrounding UI inside the viewport. */
const STAGE_WIDTH =
  "w-full max-w-[min(100%,calc((100dvh-14rem)*4/3))] sm:max-w-[min(100%,calc((100dvh-17rem)*4/3))]";

/** The play view has more controls under the stage (buttons + edit bar), so it gets a smaller cap. */
const PLAY_WIDTH =
  "w-full max-w-[min(100%,calc((100dvh-19rem)*4/3))] sm:max-w-[min(100%,calc((100dvh-20rem)*4/3))]";

const btnSecondary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full border-2 border-black px-4 text-sm font-semibold " +
  "hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40 " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Headline and icon per error code; the message itself comes from the server. */
const ERROR_COPY: Record<string, { title: string; icon: string }> = {
  rate_limited: { title: "Easy there, game maker", icon: "⏳" },
  invalid_image: { title: "We couldn't read that drawing", icon: "🖍️" },
  network: { title: "You seem to be offline", icon: "📡" },
  unavailable: { title: "The game engine is down", icon: "🛠️" },
  overloaded: { title: "The game engine is busy", icon: "🚦" },
  timeout: { title: "That took too long", icon: "⌛" },
  refused: { title: "We couldn't make that one", icon: "🙅" },
  invalid_game: { title: "The game didn't pass our checks", icon: "🧪" },
};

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
  const [strokes, setStrokes] = useState<readonly Stroke[]>([]);
  const [progress, setProgress] = useState({ chars: 0, attempt: 1 });
  const [error, setError] = useState<{ message: string; code: string } | null>(null);
  /** Version history of the game; the last entry is the one being played. */
  const [versions, setVersions] = useState<string[]>([]);
  const gameHtml = versions.at(-1) ?? null;
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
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
      setVersions([html]);
      setEditError(null);
      setRestartToken(0);
      setView("play");
    } catch (err) {
      if (controller.signal.aborted) return;
      const e = err instanceof GameRequestError ? err : new GameRequestError("Something went wrong.", "unknown");
      setError({ message: e.message, code: e.code });
      setView("error");
    }
  };

  const applyEdit = async (instruction: string) => {
    if (!gameHtml || editing) return;
    setEditing(true);
    setEditError(null);
    setProgress({ chars: 0, attempt: 1 });
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    try {
      const html = await requestGame(
        "/api/edit",
        { html: gameHtml, instruction },
        (e) => {
          if (e.type === "progress") setProgress({ chars: e.chars, attempt: e.attempt });
          if (e.type === "retry") setProgress({ chars: 0, attempt: e.attempt });
        },
        controller.signal,
      );
      setVersions((v) => [...v, html]);
    } catch (err) {
      if (controller.signal.aborted) return;
      setEditError(err instanceof GameRequestError ? err.message : "Something went wrong. Please try again.");
    } finally {
      if (abort.current === controller) setEditing(false);
    }
  };

  const undoChange = () => {
    setVersions((v) => (v.length > 1 ? v.slice(0, -1) : v));
    setEditError(null);
  };

  const backToDrawing = () => {
    setEditing(false);
    abort.current?.abort();
    setView("draw");
  };

  const drawing = view === "draw";

  return (
    <main id="main" className="mx-auto flex h-dvh w-full max-w-5xl flex-col items-center overflow-hidden px-3 py-3 sm:px-6 sm:py-5">
      <SiteHeader current="draw" />
      <h1 className="sr-only">Doodle Arcade: draw a level, then play it</h1>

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
        <div className={`mt-2 sm:mt-4 ${STAGE_WIDTH}`}>
          <LoadingState strokes={strokes} chars={progress.chars} attempt={progress.attempt} onCancel={backToDrawing} />
        </div>
      )}

      {view === "error" && error && (
        <section
          role="alert"
          className={`mt-2 flex aspect-[4/3] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-black p-6 text-center sm:mt-4 ${STAGE_WIDTH}`}
        >
          <span aria-hidden="true" className="text-4xl">
            {ERROR_COPY[error.code]?.icon ?? "🙈"}
          </span>
          <h2 className="text-xl font-bold">{ERROR_COPY[error.code]?.title ?? "Something went wrong"}</h2>
          <p className="max-w-md text-neutral-700">{error.message}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            {error.code !== "rate_limited" && (
              <button type="button" className={btnSecondary} onClick={play}>
                Try again
              </button>
            )}
            <button type="button" className={btnSecondary} onClick={backToDrawing}>
              Back to drawing
            </button>
          </div>
        </section>
      )}

      {view === "play" && gameHtml && (
        <>
          <div className={`relative mt-2 aspect-[4/3] sm:mt-4 ${PLAY_WIDTH}`}>
            <GameFrame html={gameHtml} restartToken={restartToken} />
            {editing && (
              <div
                aria-live="polite"
                className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-2xl bg-white/80 text-center"
              >
                <p className="font-semibold">Changing your game…</p>
                <p className="text-sm text-neutral-600">{Math.round(progress.chars / 1000)}k characters written</p>
              </div>
            )}
          </div>
          <div className={`mt-3 flex flex-wrap items-center justify-center gap-2 ${PLAY_WIDTH}`}>
            <button type="button" className={btnSecondary} onClick={() => setRestartToken((t) => t + 1)}>
              Restart
            </button>
            <button type="button" className={btnSecondary} onClick={backToDrawing}>
              Back to drawing
            </button>
            <ShareButton
              html={gameHtml}
              title={description.trim().slice(0, 60) || "Untitled doodle"}
              getThumbnail={() => canvas.current?.exportPNG(640) ?? ""}
            />
          </div>
          <div className={`mt-3 ${PLAY_WIDTH}`}>
            <EditBar busy={editing} canUndo={versions.length > 1} error={editError} onSubmit={applyEdit} onUndo={undoChange} />
          </div>
        </>
      )}
    </main>
  );
}
