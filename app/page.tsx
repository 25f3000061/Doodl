"use client";

import { useCallback, useRef, useState } from "react";
import DrawingCanvas, { type DrawingCanvasHandle, type HistoryState } from "@/components/DrawingCanvas";
import Toolbar from "@/components/Toolbar";
import type { ColorName, Tool } from "@/lib/drawing";

// Main draw + play screen.
export default function Home() {
  const canvas = useRef<DrawingCanvasHandle>(null);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState<ColorName>("black");
  const [description, setDescription] = useState("");
  const [hist, setHist] = useState<HistoryState>({ canUndo: false, canRedo: false, isEmpty: true });
  const onHistoryChange = useCallback((s: HistoryState) => setHist(s), []);

  const play = () => {
    const png = canvas.current?.exportPNG();
    if (!png) return;
    // Phase 3 sends this to /api/generate.
    console.log("Doodle PNG (base64):", png.length, "chars", { description: description.trim() });
    console.log(png);
  };

  return (
    <main className="mx-auto flex h-dvh w-full max-w-5xl flex-col items-center overflow-hidden px-3 py-3 sm:px-6 sm:py-5">
      <header className="flex w-full shrink-0 items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Doodle<span className="text-accent">Arcade</span>
        </h1>
        <p className="hidden text-sm text-neutral-600 sm:block">Draw anything. Play it 10 seconds later.</p>
      </header>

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

      {/* Canvas width is capped so the whole screen fits in the viewport without scrolling. */}
      <div className="mt-2 w-full max-w-[min(100%,calc((100dvh-14rem)*4/3))] sm:max-w-[min(100%,calc((100dvh-17rem)*4/3))] sm:mt-4">
        <DrawingCanvas ref={canvas} tool={tool} color={color} onHistoryChange={onHistoryChange} />
      </div>

      <div className="mt-3 flex w-full max-w-[min(100%,calc((100dvh-14rem)*4/3))] sm:max-w-[min(100%,calc((100dvh-17rem)*4/3))] shrink-0 items-center gap-3 sm:mt-4">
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
    </main>
  );
}
