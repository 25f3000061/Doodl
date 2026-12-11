import Link from "next/link";
import { logoFont } from "@/lib/fonts";

/** Logo + navigation shared by every page. */
export default function SiteHeader({ current }: { current?: "draw" | "gallery" }) {
  const link =
    "rounded-full px-3 py-1.5 text-sm font-semibold hover:bg-black/5 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent";
  return (
    <header className="flex w-full shrink-0 items-center justify-between gap-2">
      <Link href="/" className="rounded-md focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent">
        <span className={`${logoFont.className} text-3xl leading-none sm:text-4xl`}>
          Doodle<span className="text-accent">Arcade</span>
        </span>
      </Link>
      <nav aria-label="Main" className="flex items-center gap-1">
        <Link href="/" className={link} aria-current={current === "draw" ? "page" : undefined}>
          Draw
        </Link>
        <Link href="/gallery" className={link} aria-current={current === "gallery" ? "page" : undefined}>
          Gallery
        </Link>
      </nav>
    </header>
  );
}
