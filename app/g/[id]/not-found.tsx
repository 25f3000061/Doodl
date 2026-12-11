import Link from "next/link";

export default function GameNotFound() {
  return (
    <div className="mt-16 flex flex-col items-center gap-4 text-center">
      <p className="text-lg font-semibold">We couldn&apos;t find that game.</p>
      <p className="text-neutral-600">The link may be wrong, or the game has expired.</p>
      <Link href="/" className="rounded-full border-2 border-black bg-accent px-5 py-2 font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-black">
        Draw your own
      </Link>
    </div>
  );
}
