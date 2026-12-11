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

## Phase 2: drawing canvas

- **Stroke model:** each stroke stores its points normalised to the canvas width (`[x/w, y/w, pressure]`), so the drawing survives window resizes and can be re-rendered crisply at any export size. Rendering and export live in `lib/drawing.ts` and are shared by the canvas and `exportPNG()`.
- **Canvas shape:** fixed 4:3 landscape aspect, which suits 2D platformer levels. Its width is capped by the viewport height so the whole screen (toolbar, canvas, description, Play) fits without scrolling at 375×667 and at 1440×900.
- **No scrolling while drawing:** `touch-action: none` on the canvas, pointer capture per stroke, single active pointer (a second finger is ignored), `overscroll-behavior: none` on the page, and the page is `h-dvh` with overflow hidden.
- **Pressure:** real pressure for stylus (`pointerType === "pen"`), simulated by perfect-freehand for mouse and touch. Coalesced pointer events are used for smoother fast strokes.
- **Eraser:** an undoable stroke drawn with `destination-out` on a transparent ink layer, so it removes ink without painting white. The canvas element's white background and the export's white fill sit underneath.
- **History:** snapshot-based undo/redo (`past / present / future`). Clear is undoable too. Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z (and Ctrl+Y) redoes; shortcuts are ignored while typing in a text field so the field keeps its own undo.
- **Colors:** picking a color also switches back to the pen. Exact shades: black `#000000`, red `#e11d1d`, blue `#1d4ed8`, green `#15803d`.
- **`exportPNG()`** returns raw base64 (no `data:image/png;base64,` prefix), always 1024×768 (longest side exactly 1024, the max allowed), white background. The API will accept raw base64 in Phase 3.
- **Play button:** black text on the `#FF5A1F` accent. White on that orange is only about 3.1:1 contrast; black is about 6.7:1. It is disabled until there is at least one pen stroke and for now logs the PNG to the console.
- **Description field:** single-line input capped at 200 characters, visually labelled by its placeholder with a screen-reader-only `<label>`.
- **Toolbar** uses `role="toolbar"`, `aria-pressed` for pen/eraser and a `radiogroup` for colors, with visible accent focus rings.

## Phase 3: generate API, Claude wrapper, prompts, GameFrame

- **No API key in this environment.** `ANTHROPIC_API_KEY` is not set where this was built, so `lib/claude.ts` falls back to a **mock mode** that streams a hand-written platformer (`lib/mockGame.ts`). Mock mode also turns on with `MOCK_CLAUDE=1`. The mock follows every rule of the system prompt (canvas, rAF, postMessage controls, start/win/lose screens, R to restart), so validation, the sandbox and touch controls are exercised for real. Set the key and the real model is used with no code change.
- **Config:** `lib/config.ts` is the only place model names and API tunables live (`CLAUDE_MODEL`, default `claude-sonnet-5-5`; `max_tokens` 16000; 90 s timeout; 1 SDK retry for transient errors). It imports `server-only`, as do `lib/claude.ts` and the pipeline, so the build fails if any of them is ever pulled into a client bundle.
- **Effort:** Sonnet 5.5 runs adaptive thinking; effort is set to `low` by default (`CLAUDE_EFFORT` overrides) to stay near the 10–20 s target. Raise it if game quality needs it.
- **Refusal fallback:** requests use the beta `server-side-fallback-2026-07-01` with `fallbacks: "default"`, so a policy decline is retried server-side on the model's default fallback instead of failing. A final `refusal` is shown as a friendly error.
- **Prompt caching:** the long system prompt is sent with `cache_control: ephemeral` so repeat generations read it from cache.
- **Streaming protocol:** `/api/generate` (and later `/api/edit`) return `application/x-ndjson`: `progress` events with characters written, a `retry` event, then `done` (with the HTML) or `error` (with a friendly message). Input errors are returned before streaming as JSON with a 4xx status. The raw model text is never streamed to the browser, only progress counts and the final validated HTML.
- **Input validation:** zod checks the image is base64 PNG (signature check) and at most 2 MB decoded; `data:` prefixes are tolerated. Description max 300 chars server-side (200 in the UI).
- **CSP injection** happens in `lib/gameHtml.ts` as the first element of `<head>` (a `<head>` is created if missing), with exactly the policy from SPEC section 4. Extra CSP tags from the model can only tighten it, since browsers enforce every policy.
- **Iframe:** `sandbox="allow-scripts"` only, `srcDoc`, `referrerPolicy="no-referrer"`. Restart re-creates the iframe via a React `key`. The iframe and its window are focused on load so arrow keys work immediately.
- **Abort:** the browser cancels the request on "Back to drawing" / Cancel; the request signal is passed to the SDK so the Claude call stops too.
- **`maxDuration = 300`** on the streaming routes so a 90 s call plus one retry fits on Vercel.

## Phase 4: validation, auto-retry, unit tests

- **`lib/validate.ts`** is pure (no server-only import) so it runs on the server, in tests and in the eval script. It returns every failure at once, worded so they can be pasted straight into the retry prompt.
- **Rules beyond the spec list:** also rejects `EventSource`, `navigator.sendBeacon`, `sessionStorage`, `indexedDB` and `window.opener`, all of which are network or storage escapes. `parent.postMessage(...)` stays allowed. Property reads like `rect.top` are not flagged (the check only matches a bare `parent`/`top` identifier).
- **External URLs:** any `http(s)://` URL fails, except `http://www.w3.org/...` XML namespaces (used by `createElementNS`, never fetched). Protocol-relative `//host` URLs in `src`, `href` and CSS `url()` also fail.
- **Size:** the file must be under 200 KB (UTF-8 bytes).
- **Retry:** on failure the pipeline appends Claude's reply as an assistant turn plus a user turn listing the errors (`retryUserText` in `lib/prompts.ts`), and tries once more. Two failures return a friendly `invalid_game` error. The client sees a `retry` event and the loading screen says it is fixing things.
- **Tests:** Vitest (`npm test`) covers the validator (passing and failing examples, including the mock game), CSP injection, and the retry flow with the Claude wrapper mocked. `server-only` is aliased to a stub in `vitest.config.mts` so server modules can be tested directly.
- Upgraded `@types/node` to v22 to satisfy Vitest 5's peer range.

## Phase 5: edit bar and version history

- **`/api/edit`** takes `{ html, instruction }`: the HTML must be under 200 KB and the instruction 1–300 characters. It streams with the same NDJSON protocol, validation and single retry as `/api/generate`. Claude always returns the full file, never a diff.
- **Version history** is a client-side stack of HTML strings. Each successful edit pushes a version; "Undo change" pops back to the previous one. It is in memory only, so a reload starts fresh (shared games are saved in Phase 6).
- **Edit failures** don't throw the player out of the game: the current version keeps running and the error shows under the edit bar.
- **Quick suggestions** ("Make it harder", "Add double jump", "More coins", "Make enemies faster") submit with one tap, which helps on phones.
- The play view caps the stage a little smaller than the drawing view so the game, buttons and edit bar fit without scrolling at 375×667 and 1440×900.

## Phase 6: share, shared game page, gallery, OG images, store

- **Upstash is not configured here**, so the app runs on the **in-memory store** (`lib/store.ts`), with a console warning. It keeps the latest 200 games per server process and is lost on restart; on Vercel each serverless instance has its own memory, so **set the Upstash variables in production** or shared links will break.
- **Storage layout (Redis):** `game:{id}` holds `{id, html, title, createdAt, promptVersion}`; `thumb:{id}` holds the doodle PNG (base64) separately so the gallery never loads 30 full games; `games:recent` is a list of ids trimmed to 200. Saves use one pipeline.
- **Ids:** `nanoid(10)`. Routes reject ids that don't match `^[A-Za-z0-9_-]{10}$` before touching the store.
- **Share validation:** `/api/share` re-runs `validateGameHtml` on the HTML, so only games that pass the same checks as generated ones can be stored and served to other people. Thumbnails must be PNG and at most 1 MB. Titles come from the game description (first 60 chars) or "Untitled doodle".
- **Thumbnail = the original doodle**, re-rendered at 640×480 from the stroke data when Share is pressed. A new route, **`/api/thumb/[id]`** (not in the SPEC folder list), serves it as `image/png` with an immutable cache header. It is both the gallery image and the Open Graph image.
- **Open Graph:** `/g/[id]` uses `generateMetadata` for title, description, `og:image` and a `summary_large_image` Twitter card. Absolute URLs use `metadataBase` from `NEXT_PUBLIC_SITE_URL` (new optional variable in `.env.example`), else Vercel's production URL, else localhost.
- **Shared page** plays the game in the same `GameFrame` (same sandbox and CSP) with Restart and a "Make your own" button. Unknown ids render a friendly not-found message. Because the page streams (Cache Components), that message is sent with HTTP 200 rather than 404.
- **Gallery** reads the latest 30 at request time (`connection()` inside `<Suspense>`), 2 columns on phones and 3 on desktop, with an empty state.
- **Share UX:** after saving, the button turns into the link plus "Copy link"; on touch devices the native share sheet opens too. Editing the game afterwards resets the button so a new link is made for the new version.
- Added a shared `SiteHeader` with Draw / Gallery navigation.

## Phase 7: rate limiting, error states, loading animation

- **Limits per IP per rolling hour:** 10 generations, 30 edits (both from the spec) and 20 shares (added to stop gallery spam). Upstash `slidingWindow` when Upstash is configured, otherwise an in-memory sliding-window log (`MemoryLimiter`), which is per-process only.
- **Order of checks:** input is validated before the limit is counted, so a malformed request doesn't use up someone's quota.
- **Fail open:** if the limiter itself errors (e.g. Redis outage), the request is allowed and the error is logged, so a limiter problem can't take the app down. Claude's own rate limits still apply.
- **429 responses** carry `Retry-After` and a friendly message ("You've made 10 games this hour, which is our limit. Take a breather and try again in 12 minutes.").
- **IP source:** first entry of `x-forwarded-for` (set by Vercel), then `x-real-ip`, else "unknown".
- **Error states:** one error screen with an icon and headline per code (rate limited, invalid image, offline, engine down/busy, timeout, refusal, failed checks) and the server's message. "Try again" is hidden for rate limits. Checked by hand: a bad API key shows "The game engine is down", the 11th generation shows the rate-limit screen, and a non-PNG upload returns `invalid_image`.
- **Loading animation:** `LoadingState` replays the user's own strokes in drawing order (proportional to point count), holds, and loops, with a sweeping accent bar, rotating messages every 2.5 s, and a live count of code characters written. With `prefers-reduced-motion` it shows the finished doodle without animation (a global CSS rule also shortens other animations).

## Phase 8: touch controls, design and accessibility pass

- **Touch controls** (`components/TouchControls.tsx`) sit over the bottom corners of every game (◀ ▶ on the left, Jump on the right) and only appear on coarse pointers (Tailwind `pointer-coarse:`), so mouse users never see them. They post `{type:'key', key:'ArrowLeft'|'ArrowRight'|'Space', down}` to the iframe with target origin `"*"`: the sandboxed frame has an opaque origin, so no specific origin can match, and the message carries nothing sensitive. Pointer capture makes a press release cleanly even if the finger slides off. Verified in mobile emulation: tapping Jump starts the game and holding ▶ moves the player.
- **Mock game fix:** hitting a hazard now gives 1.2 s of invulnerability (the player blinks) and respawns at the start, instead of respawning beside the spike and losing every life in a second.
- **Logo font:** Caveat 700 via `next/font/google`, downloaded at build time and self-hosted, used only for the logo. Everything else stays on the system UI stack.
- **Accessibility:** skip-to-content link; a single `<h1>` per page (visually hidden on the draw page); color swatches became `aria-pressed` toggle buttons labelled "Red pen" etc. instead of radio buttons without arrow-key support; every icon button has a label; visible accent focus rings everywhere; `aria-live` on loading and edit progress; errors use `role="alert"`; the game iframe has a title; animations respect `prefers-reduced-motion`. Text colors are black or neutral-600/700 on white (all above 4.5:1); the Play button uses black on the accent orange (6.7:1).
- **Viewport:** `width=device-width, initial-scale=1`, zoom left enabled (disabling pinch zoom hurts accessibility). The canvas and pads use `touch-action: none`, so drawing and playing never scroll or zoom the page.
- Checked at 375×667 and 1440×900: the draw, loading, play, error and gallery screens fit without page scrolling (gallery scrolls by design).

## Phase 9: Playwright smoke test

- **`npm run test:e2e`** runs `tests/e2e/smoke.spec.ts` on a desktop Chrome and a Pixel 7 profile. It builds and starts the app on port 3100 (or reuses a running one locally).
- **Claude is mocked at the network layer:** the test intercepts `/api/generate` with `page.route` and replies with the real NDJSON stream format and a tiny fixture game. The web server also runs with `MOCK_CLAUDE=1`, so even an unmocked request can't reach the real API or cost money.
- **What it checks:** Play is disabled on an empty canvas; strokes drawn programmatically enable it; the request carries a PNG and the description; the game iframe appears with `sandbox="allow-scripts"` exactly and the exact CSP meta tag; the game's canvas renders inside the frame; Restart and "Back to drawing" work and the doodle survives.
- **Browser:** Playwright's own Chromium by default (`npx playwright install chromium` once). Set `PLAYWRIGHT_CHROMIUM_PATH` to use an installed Chrome instead; that is how it was run here, since the browser download host is blocked in this environment.
- `npm test` stays unit-only (fast, no browser); e2e is a separate script.

## Phase 10: evals and README

- **Sample doodles are drawn in code** (`scripts/doodles.ts`): a tiny rasteriser plus a dependency-free PNG encoder, with a slight wobble so lines look hand-drawn. Ten levels cover ground+flag, stairs with coins, spikes, lava, an enemy, a tower, islands with water, a corridor, a star goal and an abstract scribble (to test "make a creative choice"). Files are written once to `evals/doodles/` and reused.
- **`npm run eval`** (`tsx --conditions=react-server scripts/eval.ts`, the condition lets it import the `server-only` modules) calls the same `runGamePipeline` as the API, so it measures exactly what users get, including the retry. It loads `.env.local` itself.
- **Pass = validates AND renders:** each valid game is also opened in headless Chromium with the CSP, sent Space and ArrowRight, and must throw no JS errors and paint the canvas. "Winnable" can't be judged automatically; the results file says to play each once.
- **The committed `evals/results.md` is a mock-mode run** because there is no API key here. It is clearly labelled, and the README says so above the table. The SPEC target (8/10 playable) is therefore **not yet verified against Claude**.
- **README** follows SPEC section 10. The demo GIF is a placeholder path (`docs/demo.gif`) and the Vercel button needs the real GitHub repo URL filled in.
