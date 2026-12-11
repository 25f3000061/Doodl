"use client";

import { useRef, type PointerEvent, type ReactNode, type RefObject } from "react";

type GameKey = "ArrowLeft" | "ArrowRight" | "Space";

interface TouchControlsProps {
  frameRef: RefObject<HTMLIFrameElement | null>;
}

/**
 * On-screen left / right / jump buttons for touch devices. They send
 * {type:'key', key, down} messages into the sandboxed game, which every
 * generated game is required to listen for. Hidden on mouse/trackpad devices.
 */
export default function TouchControls({ frameRef }: TouchControlsProps) {
  const send = (key: GameKey, down: boolean) => {
    // The sandboxed frame has an opaque origin, so "*" is the only target that works.
    // The message carries no secrets.
    frameRef.current?.contentWindow?.postMessage({ type: "key", key, down }, "*");
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden items-end justify-between p-3 pointer-coarse:flex">
      <div className="flex gap-3">
        <Pad label="Move left" gameKey="ArrowLeft" send={send}>
          ◀
        </Pad>
        <Pad label="Move right" gameKey="ArrowRight" send={send}>
          ▶
        </Pad>
      </div>
      <Pad label="Jump" gameKey="Space" send={send} wide>
        Jump
      </Pad>
    </div>
  );
}

function Pad({
  label,
  gameKey,
  send,
  wide,
  children,
}: {
  label: string;
  gameKey: GameKey;
  send: (key: GameKey, down: boolean) => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const pressed = useRef(false);
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!pressed.current) send(gameKey, true);
    pressed.current = true;
  };
  const up = () => {
    if (pressed.current) send(gameKey, false);
    pressed.current = false;
  };
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
      className={`pointer-events-auto flex h-16 touch-none select-none items-center justify-center rounded-full border-2 border-black bg-white/75 text-xl font-bold text-black active:bg-accent ${
        wide ? "w-24" : "w-16"
      }`}
    >
      {children}
    </button>
  );
}
