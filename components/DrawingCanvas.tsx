"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  CANVAS_ASPECT,
  exportPNG,
  renderStrokes,
  type ColorName,
  type Stroke,
  type Tool,
} from "@/lib/drawing";

export interface DrawingCanvasHandle {
  /** White-background PNG, max 1024px long side, as raw base64. */
  exportPNG: (maxSide?: number) => string;
  /** Snapshot of the current strokes (for the loading animation). */
  getStrokes: () => readonly Stroke[];
  undo: () => void;
  redo: () => void;
  clear: () => void;
}

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
  isEmpty: boolean;
}

interface History {
  past: Stroke[][];
  present: Stroke[];
  future: Stroke[][];
}

interface DrawingCanvasProps {
  tool: Tool;
  color: ColorName;
  onHistoryChange?: (state: HistoryState) => void;
  ref?: Ref<DrawingCanvasHandle>;
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export default function DrawingCanvas({ tool, color, onHistoryChange, ref }: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [history, setHistory] = useState<History>({ past: [], present: [], future: [] });
  const [cssWidth, setCssWidth] = useState(0);
  const liveStroke = useRef<Stroke | null>(null);
  const activePointer = useRef<number | null>(null);
  const frame = useRef<number | null>(null);

  // --- rendering -----------------------------------------------------------
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || cssWidth === 0) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssWidth / CANVAS_ASPECT);
    renderStrokes(ctx, history.present, cssWidth, liveStroke.current);
  }, [history.present, cssWidth]);

  const scheduleDraw = useCallback(() => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      draw();
    });
  }, [draw]);

  // Keep the backing store matched to the element size and device pixel ratio.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const width = canvas.getBoundingClientRect().width;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round((width / CANVAS_ASPECT) * dpr);
      setCssWidth(width);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  useEffect(() => {
    onHistoryChange?.({
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      isEmpty: !history.present.some((s) => s.tool === "pen"),
    });
  }, [history, onHistoryChange]);

  // --- history -------------------------------------------------------------
  const commit = useCallback((next: (present: Stroke[]) => Stroke[]) => {
    setHistory((h) => ({ past: [...h.past, h.present], present: next(h.present), future: [] }));
  }, []);

  const undo = useCallback(() => {
    setHistory((h) => {
      const prev = h.past.at(-1);
      if (prev === undefined) return h;
      return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((h) => {
      const [next, ...rest] = h.future;
      if (next === undefined) return h;
      return { past: [...h.past, h.present], present: next, future: rest };
    });
  }, []);

  const clear = useCallback(() => {
    setHistory((h) => (h.present.length === 0 ? h : { past: [...h.past, h.present], present: [], future: [] }));
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      exportPNG: (maxSide?: number) => exportPNG(history.present, undefined, maxSide),
      getStrokes: () => history.present,
      undo,
      redo,
      clear,
    }),
    [history.present, undo, redo, clear],
  );

  // Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z (or Ctrl+Y) redo. Text fields keep their own undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === "y" && !e.metaKey) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  // --- pointer input -------------------------------------------------------
  const toPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pressure = e.pointerType === "pen" ? e.pressure || 0.5 : 0.5;
    return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.width, pressure];
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointer.current !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointer.current = e.pointerId;
    liveStroke.current = {
      tool,
      color,
      points: [toPoint(e)],
      realPressure: e.pointerType === "pen",
    };
    scheduleDraw();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== activePointer.current || !liveStroke.current) return;
    e.preventDefault();
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    if (events.length > 0) {
      const rect = e.currentTarget.getBoundingClientRect();
      for (const ev of events) {
        const pressure = ev.pointerType === "pen" ? ev.pressure || 0.5 : 0.5;
        liveStroke.current.points.push([
          (ev.clientX - rect.left) / rect.width,
          (ev.clientY - rect.top) / rect.width,
          pressure,
        ]);
      }
    } else {
      liveStroke.current.points.push(toPoint(e));
    }
    scheduleDraw();
  };

  const endStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId !== activePointer.current) return;
    activePointer.current = null;
    const stroke = liveStroke.current;
    liveStroke.current = null;
    if (stroke && stroke.points.length > 0) commit((present) => [...present, stroke]);
  };

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Drawing canvas. Draw your game level here."
      className="block w-full touch-none select-none rounded-2xl border-2 border-black bg-white"
      style={{ aspectRatio: CANVAS_ASPECT, cursor: tool === "eraser" ? "cell" : "crosshair" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endStroke}
      onPointerCancel={endStroke}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}
