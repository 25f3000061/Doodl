import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import SharedGameView from "@/components/SharedGameView";
import SiteHeader from "@/components/SiteHeader";
import { getStore, SHARE_ID } from "@/lib/store";

async function loadGame(id: string) {
  return SHARE_ID.test(id) ? getStore().getGame(id) : null;
}

export async function generateMetadata({ params }: PageProps<"/g/[id]">): Promise<Metadata> {
  const { id } = await params;
  const game = await loadGame(id);
  if (!game) return { title: "Game not found · Doodle Arcade" };
  const description = "Someone drew this game in seconds. Play it, then draw your own.";
  const image = { url: `/api/thumb/${id}`, width: 640, height: 480, alt: `The doodle behind "${game.title}"` };
  return {
    title: `${game.title} · Doodle Arcade`,
    description,
    openGraph: { title: game.title, description, type: "website", url: `/g/${id}`, images: [image] },
    twitter: { card: "summary_large_image", title: game.title, description, images: [image.url] },
  };
}

async function SharedGame({ params }: { params: PageProps<"/g/[id]">["params"] }) {
  const { id } = await params;
  const game = await loadGame(id);
  if (!game) notFound();
  return (
    <>
      <h1 className="mt-3 w-full truncate text-center text-lg font-semibold">{game.title}</h1>
      <SharedGameView html={game.html} title={game.title} />
    </>
  );
}

// Shared game page.
export default function SharedGamePage({ params }: PageProps<"/g/[id]">) {
  return (
    <main id="main" className="mx-auto flex h-dvh w-full max-w-5xl flex-col items-center overflow-hidden px-3 py-3 sm:px-6 sm:py-5">
      <SiteHeader />
      <Suspense fallback={<p className="mt-10 text-neutral-600">Loading game…</p>}>
        <SharedGame params={params} />
      </Suspense>
    </main>
  );
}
