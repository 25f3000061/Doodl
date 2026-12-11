"use client";

import type { ReactNode } from "react";
import { COLORS, type ColorName, type Tool } from "@/lib/drawing";

interface ToolbarProps {
  tool: Tool;
  color: ColorName;
  canUndo: boolean;
  canRedo: boolean;
  canClear: boolean;
  onToolChange: (tool: Tool) => void;
  onColorChange: (color: ColorName) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
}

const btn =
  "flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-black transition-colors " +
  "hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const COLOR_LABELS: Record<ColorName, string> = {
  black: "Black",
  red: "Red",
  blue: "Blue",
  green: "Green",
};

export default function Toolbar(props: ToolbarProps) {
  const { tool, color } = props;
  return (
    <div
      role="toolbar"
      aria-label="Drawing tools"
      className="flex flex-wrap items-center justify-center gap-0 sm:gap-1"
    >
      <button
        type="button"
        className={`${btn} ${tool === "pen" ? "bg-black/10" : ""}`}
        aria-label="Pen"
        aria-pressed={tool === "pen"}
        title="Pen"
        onClick={() => props.onToolChange("pen")}
      >
        <Icon>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </Icon>
      </button>
      <button
        type="button"
        className={`${btn} ${tool === "eraser" ? "bg-black/10" : ""}`}
        aria-label="Eraser"
        aria-pressed={tool === "eraser"}
        title="Eraser"
        onClick={() => props.onToolChange("eraser")}
      >
        <Icon>
          <path d="m7 21-4.3-4.3a1 1 0 0 1 0-1.4l10-10a1 1 0 0 1 1.4 0l5.6 5.6a1 1 0 0 1 0 1.4L13 19" />
          <path d="M22 21H7" />
          <path d="m5 11 9 9" />
        </Icon>
      </button>

      <span aria-hidden="true" className="mx-1 h-6 w-px bg-black/15 sm:mx-2" />

      <div role="radiogroup" aria-label="Pen color" className="flex items-center gap-0 sm:gap-1">
        {(Object.keys(COLORS) as ColorName[]).map((name) => {
          const selected = tool === "pen" && color === name;
          return (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={color === name}
              aria-label={COLOR_LABELS[name]}
              title={COLOR_LABELS[name]}
              className={`${btn} p-0`}
              onClick={() => props.onColorChange(name)}
            >
              <span
                className={`block h-6 w-6 rounded-full ${selected ? "ring-2 ring-black ring-offset-2" : ""}`}
                style={{ backgroundColor: COLORS[name] }}
              />
            </button>
          );
        })}
      </div>

      <span aria-hidden="true" className="mx-1 h-6 w-px bg-black/15 sm:mx-2" />

      <button type="button" className={btn} aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!props.canUndo} onClick={props.onUndo}>
        <Icon>
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </Icon>
      </button>
      <button type="button" className={btn} aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!props.canRedo} onClick={props.onRedo}>
        <Icon>
          <path d="m15 14 5-5-5-5" />
          <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
        </Icon>
      </button>
      <button type="button" className={btn} aria-label="Clear drawing" title="Clear" disabled={!props.canClear} onClick={props.onClear}>
        <Icon>
          <path d="M3 6h18" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </Icon>
      </button>
    </div>
  );
}
