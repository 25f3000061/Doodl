"use client";

import { useEffect, useMemo, useRef } from "react";
import { injectCsp } from "@/lib/gameHtml";
import TouchControls from "./TouchControls";

interface GameFrameProps {
  html: string;
  title?: string;
  /** Change this number to restart the game (the iframe is re-created). */
  restartToken?: number;
}

/**
 * Renders a generated game in a locked-down iframe.
 * SECURITY: sandbox is "allow-scripts" ONLY. Never add allow-same-origin,
 * allow-top-navigation, allow-forms or allow-popups. The CSP meta tag
 * injected into the document blocks all network access.
 */
export default function GameFrame({ html, title = "Your game", restartToken = 0 }: GameFrameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const srcDoc = useMemo(() => injectCsp(html), [html]);

  const focusGame = () => {
    const frame = frameRef.current;
    frame?.focus();
    frame?.contentWindow?.focus();
  };

  useEffect(() => {
    focusGame();
  }, [srcDoc, restartToken]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border-2 border-black bg-[#fbfaf6]">
      <iframe
        key={restartToken}
        ref={frameRef}
        title={title}
        srcDoc={srcDoc}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        className="block h-full w-full"
        onLoad={focusGame}
      />
      <TouchControls frameRef={frameRef} />
    </div>
  );
}
