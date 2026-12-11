"use client";

import { useState } from "react";

interface ShareButtonProps {
  html: string;
  title: string;
  /** Returns the doodle as raw base64 PNG. */
  getThumbnail: () => string;
  className?: string;
}

type State = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; url: string; copied: boolean } | { kind: "error"; message: string };

/** Saves the current game and offers its share link. */
export default function ShareButton({ html, title, getThumbnail, className = "" }: ShareButtonProps) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [sharedHtml, setSharedHtml] = useState<string | null>(null);

  // A new version of the game needs a new link.
  const current = state.kind === "saved" && sharedHtml !== html ? { kind: "idle" as const } : state;

  const share = async () => {
    setState({ kind: "saving" });
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html, title, thumbnailPng: getThumbnail() }),
      });
      const data = (await res.json()) as { url?: string; error?: { message?: string } };
      if (!res.ok || !data.url) throw new Error(data.error?.message ?? "We couldn't save your game.");
      const url = new URL(data.url, window.location.origin).toString();
      setSharedHtml(html);
      setState({ kind: "saved", url, copied: false });
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        navigator.share({ title, text: "I drew this game. Play it!", url }).catch(() => {});
      }
    } catch (err) {
      setState({ kind: "error", message: err instanceof Error ? err.message : "We couldn't save your game." });
    }
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setState({ kind: "saved", url, copied: true });
    } catch {
      // Clipboard blocked: the link is still visible and selectable.
    }
  };

  const btn =
    "inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold " +
    "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40";

  if (current.kind === "saved") {
    return (
      <div className={`flex min-w-0 items-center gap-2 ${className}`}>
        <label htmlFor="share-url" className="sr-only">
          Share link
        </label>
        <input
          id="share-url"
          readOnly
          value={current.url}
          onFocus={(e) => e.currentTarget.select()}
          className="h-11 min-w-0 flex-1 rounded-full border-2 border-black/20 px-4 text-sm"
        />
        <button type="button" onClick={() => copy(current.url)} className={`${btn} bg-black text-white hover:bg-neutral-800`}>
          {current.copied ? "Copied!" : "Copy link"}
        </button>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={share}
        disabled={current.kind === "saving"}
        className={`${btn} border-2 border-black bg-accent text-black hover:brightness-105`}
      >
        {current.kind === "saving" ? "Saving…" : "Share"}
      </button>
      {current.kind === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {current.message}
        </p>
      )}
    </div>
  );
}
