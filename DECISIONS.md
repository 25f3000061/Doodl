# Decisions

Choices made while building Doodle Arcade, newest phase last.

## Phase 1: scaffold

- **Next.js 16.5.1 (latest stable at scaffold time), React 19.3, Tailwind CSS 4.3, ESLint 10** via `create-next-app` with App Router, TypeScript, Tailwind, ESLint, Turbopack and the `@/*` import alias. No `src/` directory, so `/app`, `/components` and `/lib` sit at the root exactly as SPEC.md section 3 lays out.
- **TypeScript strictness:** `strict: true` plus `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch` and `forceConsistentCasingInFileNames`. Added an `npm run typecheck` script (`next typegen && tsc --noEmit`; typegen generates the global route helper types first).
- **ESLint:** flat config from `eslint-config-next` (core-web-vitals + typescript). `npm run lint` runs `eslint` over the repo.
- **Fonts:** removed the template's Geist Google fonts. The UI uses the system UI stack (set as `--font-sans` in the Tailwind theme), per SPEC section 7. The hand-drawn logo font will be added with `next/font` in the design phase.
- **Design tokens:** the accent color `#FF5A1F` is registered as the Tailwind theme color `accent` (`bg-accent`, `text-accent`, ...).
- **Placeholders:** every file from SPEC section 3 exists. Pages and components render a minimal stub, API routes return `501 Not implemented`, and `lib/*.ts` files are empty modules with a comment naming the phase that implements them. This keeps `npm run build` green without starting later phases. `/tests` holds a `.gitkeep`.
- **Dynamic route typing:** Next 16 passes `params` as a Promise; stubs use the generated global helpers `PageProps<"/g/[id]">` and `RouteContext<"/api/game/[id]">`.
- **Env files:** `.gitignore` ignores `.env*` but un-ignores `.env.example`. `CLAUDE_MODEL` defaults to `claude-sonnet-5-5` in the example.
- **AGENTS.md:** kept the file `create-next-app` generates (Next.js re-adds it on `next dev`).
- **Removed** the template's unused SVGs in `/public`; kept `favicon.ico`.
- **Dependencies for later phases** (`perfect-freehand`, `@anthropic-ai/sdk`, `@upstash/*`, `zod`, `nanoid`, Vitest, Playwright) are not installed yet; each will be added in the phase that first uses it.
- **Cache Components / Partial Prefetching** are on by default in Next 16. Kept them on. Pages that read runtime data (like `params` on `/g/[id]`) do it inside a `<Suspense>` boundary so the static shell still prerenders.
