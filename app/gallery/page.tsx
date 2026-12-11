import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import { getStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Gallery · Doodle Arcade",
  description: "The latest doodles people turned into games.",
};

async function GalleryGrid() {
  await connection(); // always read the latest games at request time
  const games = await getStore().listRecent(30);
  if (games.length === 0) {
    return (
      <div className="mt-16 flex flex-col items-center gap-4 text-center">
        <p className="text-lg font-semibold">No games yet.</p>
        <Link href="/" className="rounded-full border-2 border-black bg-accent px-5 py-2 font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-black">
          Be the first: draw one
        </Link>
      </div>
    );
  }
  return (
    <ul className="mt-6 grid w-full grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
      {games.map((g) => (
        <li key={g.id}>
          <Link
            href={`/g/${g.id}`}
            className="group block rounded-2xl focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            <Image
              src={`/api/thumb/${g.id}`}
              alt={`Doodle for "${g.title}"`}
              width={640}
              height={480}
              unoptimized
              className="aspect-[4/3] w-full rounded-2xl border-2 border-black bg-white transition group-hover:-translate-y-0.5 group-hover:shadow-[0_4px_0_#000]"
            />
            <span className="mt-1.5 block truncate px-1 text-sm font-medium">{g.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Public gallery grid: the latest 30 shared games.
export default function GalleryPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-5xl px-3 py-3 sm:px-6 sm:py-5">
      <SiteHeader current="gallery" />
      <h1 className="mt-6 text-2xl font-bold">Gallery</h1>
      <p className="text-neutral-600">The latest doodles turned into games. Tap one to play.</p>
      <Suspense fallback={<p className="mt-6 text-neutral-600">Loading games…</p>}>
        <GalleryGrid />
      </Suspense>
    </main>
  );
}
