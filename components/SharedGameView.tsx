"use client";

import Link from "next/link";
import { useState } from "react";
import GameFrame from "./GameFrame";

/** Client shell for a shared game: the game plus Restart and "Make your own". */
export default function SharedGameView({ html, title }: { html: string; title: string }) {
  const [restartToken, setRestartToken] = useState(0);
  return (
    <>
      <div className="mt-3 aspect-[4/3] w-full max-w-[min(100%,calc((100dvh-13rem)*4/3))]">
        <GameFrame html={html} title={title} restartToken={restartToken} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setRestartToken((t) => t + 1)}
          className="inline-flex h-11 items-center rounded-full border-2 border-black px-4 text-sm font-semibold hover:bg-black/5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Restart
        </button>
        <Link
          href="/"
          className="inline-flex h-11 items-center rounded-full border-2 border-black bg-accent px-5 text-sm font-bold text-black shadow-[0_3px_0_#000] hover:brightness-105 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-black"
        >
          Make your own ✏️
        </Link>
      </div>
    </>
  );
}
