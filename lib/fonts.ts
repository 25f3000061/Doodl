import { Caveat } from "next/font/google";

/** Hand-drawn font for the logo only. next/font downloads it at build time and self-hosts it. */
export const logoFont = Caveat({ subsets: ["latin"], weight: "700", display: "swap", variable: "--font-logo" });
