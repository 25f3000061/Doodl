# Doodle Arcade

**Draw anything. Play it 10 seconds later.**

![Doodle Arcade demo: a doodle turning into a game](docs/demo.gif)
<!-- GIF placeholder: record a 10–15 s clip of drawing → Play → playing, save as docs/demo.gif -->

Sketch a stick figure, a few platforms, some spikes and a flag. Press **Play ▶**. Claude looks at your drawing and writes a complete little platformer that matches it, which runs right in the page. Then type changes like "make it harder" or "the dragon breathes fire", share the link, and see what everyone else drew in the gallery.

## How it works

1. You draw on a canvas (smooth strokes with `perfect-freehand`, mouse, touch or stylus).
2. The drawing is exported as a white-background PNG (max 1024 px) and sent to `/api/generate`.
3. Claude reads the image (vision) and writes one self-contained HTML file with the game (code generation). Progress streams back to the page.
4. The HTML is checked by `lib/validate.ts`. If a check fails, Claude gets the list of problems and one automatic retry.
5. The game runs in a sandboxed iframe with a strict Content Security Policy.

```mermaid
flowchart LR
    A[✏️ Doodle canvas] -->|PNG + description| B[/api/generate]
    B -->|image + system prompt| C[Claude API<br/>vision + code generation]
    C -->|HTML in a code block| D{validate.ts}
    D -->|fails: errors fed back, 1 retry| C
    D -->|passes| E[🔒 Sandboxed iframe<br/>allow-scripts + CSP]
    E --> F[🎮 Play / edit / share]
```

Edits go through `/api/edit` the same way (current HTML + instruction → full new HTML), and the browser keeps a version history so "Undo change" steps back. Shared games are stored under a 10-character id and served at `/g/{id}` with the doodle as the Open Graph image.

## Built with Claude

- **Claude API**: vision (reading the doodle) and code generation (writing the game), called only from server route handlers through one wrapper, `lib/claude.ts`. Model: `claude-sonnet-5-5` by default, set with `CLAUDE_MODEL`.
- **Claude Code**: built this project, phase by phase, from `SPEC.md`. Every judgement call is logged in [DECISIONS.md](DECISIONS.md).

## Security

Generated code is untrusted, so it gets three layers of protection:

- **Sandbox:** the game iframe uses `sandbox="allow-scripts"` and nothing else. No `allow-same-origin` (so it can't read the app's cookies, storage or DOM), no `allow-top-navigation`, `allow-forms` or `allow-popups`.
- **CSP:** a `<meta>` Content Security Policy is injected as the first thing in the game's `<head>`: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:`. The game can't load or send anything over the network.
- **Validation:** before a game is shown or shared, `lib/validate.ts` rejects network APIs (`fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, dynamic `import()`), external scripts, `<link>` tags, external URLs, `localStorage`/`sessionStorage`/`indexedDB`, `document.cookie`, and any `window.parent`/`window.top` access other than `postMessage`, plus files of 200 KB or more. `/api/share` re-validates, so nothing unchecked reaches other people.

Also: the API key is only read on the server (the Claude modules import `server-only`, so the build fails if they are ever bundled for the browser), all inputs are validated with zod, and generation is rate limited per IP (10 games and 30 edits per hour).

## Eval results

`npm run eval` runs 10 sample doodles (`evals/doodles/*.png`, drawn by `scripts/doodles.ts`) through the real pipeline and checks that each game validates and renders in a headless browser. Latest run, from [evals/results.md](evals/results.md):

> ⚠️ The run below was made without an API key, in **mock mode**, so it tests the pipeline rather than Claude. Run `npm run eval` with your key to get real numbers.

| Doodle | Valid | Attempts | Time (s) | Renders | Notes |
|---|---|---|---|---|---|
| 01-ground-and-flag | ✅ | 1 | 0.6 | ✅ |  |
| 02-staircase-coins | ✅ | 1 | 0.6 | ✅ |  |
| 03-spike-run | ✅ | 1 | 0.6 | ✅ |  |
| 04-lava-pit | ✅ | 1 | 0.6 | ✅ |  |
| 05-blob-enemy | ✅ | 1 | 0.6 | ✅ |  |
| 06-tower-climb | ✅ | 1 | 0.6 | ✅ |  |
| 07-floating-islands | ✅ | 1 | 0.6 | ✅ |  |
| 08-corridor | ✅ | 1 | 0.6 | ✅ |  |
| 09-star-goal | ✅ | 1 | 0.6 | ✅ |  |
| 10-abstract-scribble | ✅ | 1 | 0.6 | ✅ |  |

## Setup

```bash
git clone <your-repo-url> doodl
cd doodl
npm i
cp .env.example .env.local   # add ANTHROPIC_API_KEY (Upstash is optional locally)
npm run dev                  # http://localhost:3000
```

Without `ANTHROPIC_API_KEY` the app still runs, using a built-in stand-in game, so you can try the whole flow offline. Without Upstash it uses an in-memory store and rate limiter.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript (strict) |
| `npm test` | Vitest unit tests (validator, CSP, retry, rate limits) |
| `npm run test:e2e` | Playwright smoke test with Claude mocked (run `npx playwright install chromium` once) |
| `npm run eval` | The 10-doodle eval → `evals/results.md` |

### Environment variables

| Variable | Required | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | For real games | Server-side only |
| `CLAUDE_MODEL` | No | Default `claude-sonnet-5-5` |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | In production | Shared games, gallery and rate limits. Falls back to memory when unset. |
| `NEXT_PUBLIC_SITE_URL` | No | Absolute base for share-link previews |
| `CLAUDE_EFFORT` | No | `low` (default, fastest) to `max` |

### Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYOUR_GITHUB_USER%2Fdoodl&env=ANTHROPIC_API_KEY,UPSTASH_REDIS_REST_URL,UPSTASH_REDIS_REST_TOKEN&envDescription=Claude%20API%20key%20and%20Upstash%20Redis%20credentials)

Replace `YOUR_GITHUB_USER` in the button link once the repo is on GitHub. Add the Upstash integration in Vercel (or paste the two Upstash variables): without it, shared links only live as long as one serverless instance.

## Ideas for the future

- Multiplayer: race a friend through the same doodle.
- "Remix" button on shared games that loads the doodle back into the canvas.
- Sound effects generated per game.
- Level packs: draw several pages and chain them.
- Automated "winnability" checks by letting an agent play each game.
- Likes and a "most played" sort in the gallery, with moderation.
