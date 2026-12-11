"use client";

import { useState, type FormEvent } from "react";

const MAX = 300;
const SUGGESTIONS = ["Make it harder", "Add double jump", "More coins", "Make enemies faster"];

interface EditBarProps {
  busy: boolean;
  canUndo: boolean;
  error?: string | null;
  onSubmit: (instruction: string) => void;
  onUndo: () => void;
}

/** "Change your game" input with quick suggestions and an "Undo change" button. */
export default function EditBar({ busy, canUndo, error, onSubmit, onUndo }: EditBarProps) {
  const [text, setText] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    onSubmit(value);
    setText("");
  };

  return (
    <div className="w-full">
      <form onSubmit={submit} className="flex w-full items-center gap-2">
        <label htmlFor="edit-instruction" className="sr-only">
          Describe a change to your game
        </label>
        <input
          id="edit-instruction"
          type="text"
          value={text}
          maxLength={MAX}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
          placeholder='Change it, e.g. "the dragon breathes fire"'
          className="h-11 min-w-0 flex-1 rounded-full border-2 border-black/20 px-4 text-base placeholder:text-neutral-500 focus-visible:border-black focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-neutral-50"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="h-11 shrink-0 rounded-full bg-black px-4 text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {busy ? "Changing…" : "Change"}
        </button>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={busy}
            onClick={() => onSubmit(s)}
            className="rounded-full border border-black/20 px-3 py-1 text-xs text-neutral-700 hover:border-black hover:text-black disabled:opacity-40 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {s}
          </button>
        ))}
        {canUndo && (
          <button
            type="button"
            disabled={busy}
            onClick={onUndo}
            className="ml-auto rounded-full px-3 py-1 text-xs font-semibold underline underline-offset-2 hover:text-accent disabled:opacity-40 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            ↶ Undo change
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
