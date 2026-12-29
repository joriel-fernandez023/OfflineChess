# Offline Chess

A quiet, installable chess app for focused play. Challenge Stockfish at one of eleven strength levels or share the
board with a friend in local multiplayer. Everything runs on your device: no account, no server, no ads, and no
internet connection needed after the app has been loaded once.

Opening the site in a normal browser tab shows a minimal website page with a general description of the app and an
**Install app** button. Once installed, launching Offline Chess opens the app itself: a main menu with **Play**,
**Settings** and **Exit**. When a new build is published, an **Update available** button appears on the main menu and
on the website page only while that new version is waiting; clicking it reloads into the update.

Built with React 19, TypeScript, Vite, Tailwind CSS 4, `chess.js`, a local Stockfish 19 WebAssembly engine, and
`vite-plugin-pwa`.

## Features

- **Two modes only** — Single Player against Stockfish, or Local Multiplayer for two people on one screen.
- **Eleven single-player opponents** — from Beginner to Modern Chess Engine, each with its own distinct engine profile.
- **Adjustable clocks in both modes** — nine timed presets, a **No timer** option (untimed casual play) and a custom
  time control (1–90 minutes per side, 0–60 seconds increment per move).
- **Complete rules** — legal move generation, castling, en passant, promotion with a piece picker, check, checkmate,
  stalemate, threefold repetition, the fifty-move rule and insufficient material (handled by `chess.js`).
- **Move review during play** — step backwards and forwards through the game with the controls under the board or the
  `←` / `→` keys while live clocks and the opponent keep going; reviewed positions are read-only and there is no undo or
  takeback. `Live` or `Escape` returns to the current position.
- **Pre-moves in both modes** — while the opponent is thinking, select your piece and destination to queue your next
  move. It is validated and played automatically when your turn arrives, or cleared with a notice if it is no longer
  legal. A queued pre-move can be cancelled before it runs.
- **Manual board arrows** — hold the right mouse button on any square (empty or occupied), drag to another square and
  release to draw a green arrow. Multiple arrows can be drawn; right-click without dragging or `Escape` clears them,
  and they clear automatically when the position changes, the board flips or you step through review.
- **Adjustable bot thinking time** - before a single-player game, choose how long Stockfish may think per move
  (Default, 0.5s, 1s, 2s, 3s, 5s or 10s). A chosen time makes every level search for that budget by time alone;
  Default keeps each level's built-in depth cap. The choice persists through Rematch and Change setup.
- **Board orientation** — in Single Player your chosen colour always stays at the bottom (White, Black or Random).
  Local Multiplayer starts with White at the bottom and flips after every move so the side to move is always at the
  bottom.
- **Post-game evaluation analysis** — when a game ends, choose **Analyze game** to review every position with
  full-strength Stockfish: evaluation bar and graph, White-perspective scores, move quality labels, the engine's best
  move, and a replay board you can step through with the buttons or arrow keys. It runs locally and works offline.
- **Synthesized sound effects** — button clicks, quiet moves, captures (including en passant), castling, check and
  checkmate, generated with the Web Audio API. No audio files are bundled.
- **Six color themes** — Emerald Club, Ocean Blue, Royal Violet, Rosewood, Amber Hall and Graphite. Sound and theme
  choices are saved in `localStorage`.
- **Installable PWA** — the app shell, icons and the Stockfish engine files are precached by a service worker, so the
  installed app starts and plays without a network connection. In a browser tab, the website shows the app
  description and its **Install app** button; the Play / Settings / Exit menu belongs to the installed app.
- **Manual updates** — updates never apply on their own and never interrupt a game. When a new version is waiting, an
  **Update available** button appears at the top of the installed app's main menu and below **Install app** on the
  website page; clicking it activates the update and reloads.
- **Small, focused UI** — the installed app's main menu has only Play, Settings and Exit in its normal state; Settings
  has only Sound Effects, Theme Color and Fullscreen; Local Multiplayer setup has only the time control.
- **Fullscreen toggle** — Settings includes an On/Off button that enters or leaves browser fullscreen, so the game can
  use the whole display without browser bars.

## Playing

### Controls

- Click a piece, then click its destination square (legal targets are marked; captures are ringed).
- Or drag a piece onto its destination.
- While the opponent is thinking, click or drag one of your own pieces to its destination to queue a **pre-move**. The
  queued move shows under the board with **Cancel pre-move**; clicking the origin square again or pressing `Escape`
  also cancels it. Once the opponent moves, the pre-move is checked against the real position and played immediately if
  legal; otherwise it is dropped with a "Pre-move cleared" notice.
- Use the **Previous move** / **Next move** arrows under the board (or `←` / `→`) to review earlier positions, and
  **Live** (or `Escape`) to return. Reviewed positions are read-only; the live game — including clocks and the engine —
  keeps running. There is no undo or takeback.
- Hold the **right mouse button** on any square (empty or occupied), drag to a target square and release to draw a
  green annotation arrow. Draw as many as you like; right-click without dragging or press `Escape` to clear them. They
  are purely visual and disappear when the position changes, the board flips or you step through review.
- When a pawn reaches the last rank, pick Queen, Rook, Bishop or Knight. Cancel (or Escape) aborts the move. In timed
  games your clock keeps running while the picker is open.
- **Resign** ends the game (in Local Multiplayer you choose who resigns). After the result dialog opens, **Analyze game**
  reviews the finished game, **Rematch** starts a fresh game with the same settings, **Change setup** returns to setup
  with your previous choices and **Main menu** leaves the game. Leaving or resigning asks for confirmation first.
- During play there is deliberately no undo, takeback, hint, evaluation bar or draw-offer button. Draws by rule are
  detected automatically.

### Single Player

1. Choose **Play → Single Player**.
2. Pick one of the eleven opponents.
3. Pick your side: White, Black or Random.
4. Optionally choose the bot's thinking time: Default, 0.5s, 1s, 2s, 3s, 5s or 10s.
5. Pick a time control (or **No timer**), then **Start game**.

The Stockfish engine loads in a Web Worker; opponent cards become interactive once "Stockfish is ready" appears.
Your chosen colour is always shown at the bottom of the board, including when you play Black and the engine moves
first. Choosing a thinking time (`0.5s`–`10s`) makes every level search by time alone for that full budget, so even
Beginner actually thinks for the selected time; **Default** keeps each level's built-in depth cap and pacing. Search
time is also bounded by the safety limit from the remaining clock and by time trouble: with the bot's own clock above
`3:00` it uses 100% of its configured thinking time, from `3:00` down to `1:00` inclusive it uses 75% (25% faster), and
under `1:00` it uses 25% (75% faster). With **No timer**, Stockfish uses the full chosen budget (or the level's built-in
default) without time-trouble scaling. The chosen thinking time is kept through **Rematch** and **Change setup**.

| # | Opponent | Style | How it plays |
| - | -------- | ----- | ------------ |
| 1 | Beginner | First steps | Fixed depth 1; chooses among four candidate moves with Skill 0. |
| 2 | Average | Casual | Fixed depth 2; four candidates, Skill 1. |
| 3 | Intermediate I | Improving | Fixed depth 3; three candidates, Skill 3. |
| 4 | Intermediate II | Club player | Elo-limited to 1400, depth cap 4. |
| 5 | Advance I | Tournament hopeful | Elo-limited to 1550, depth cap 6. |
| 6 | Advance II | Tournament player | Elo-limited to 1700, depth cap 8. |
| 7 | Expert | Expert | Elo-limited to 1900, depth cap 10. |
| 8 | Master | Master | Elo-limited to 2100, depth cap 12. |
| 9 | Grandmaster | Grandmaster | Elo-limited to 2300, depth cap 16. |
| 10 | Super Grandmaster | World class | Elo-limited to 2550, depth cap 20. |
| 11 | Modern Chess Engine | Maximum | Unrestricted Stockfish at full strength (Skill 20, no Elo cap, no depth cap). |

Lower tiers use Stockfish's multi-PV output and pick from the top candidates with weighted randomness so they make
believable human-like mistakes. Stronger tiers enable `UCI_LimitStrength`/`UCI_Elo`; Modern Chess Engine turns every
limiter off. The exact profiles live in `src/game/levels.ts`.

### Local Multiplayer

1. Choose **Play → Local Multiplayer**.
2. Adjust the time control (including **No timer**) and select **Start game**. There are no difficulty, color or online
   options.

White moves first, with White at the bottom of the board. Both players share the board and clocks (or play untimed).
After every move the board flips so the player whose turn it is sits at the bottom: after White's move Black is at the
bottom, after Black's reply White is at the bottom, and so on. The waiting player can select their own pieces to queue
a pre-move; it executes automatically once the opponent's move lands and the pre-move is still legal. Move review and
right-drag green arrows work here too, and review keeps the live board orientation instead of flipping. When the game
ends, choose **Analyze game**, **Rematch**, **Change setup** (which reopens Local Multiplayer setup with your previous
time control) or **Main menu**.

### Post-game analysis

Every finished game — checkmate, resignation, flag fall, stalemate or another automatic draw — offers **Analyze game**
in the result dialog. Analysis also works in Local Multiplayer, with the review board always shown from White's side.

- Stockfish evaluates every position in the game one by one at full strength (Skill 20, no Elo limit) for a short,
  fixed time per position. A progress bar shows how many positions are done; you can browse reviewed moves while it
  runs, and closing the dialog stops the analysis.
- The **evaluation bar** and **evaluation graph** show the score from White's point of view (positive favours White;
  `M` marks a forced mate). Click the graph or use the first / previous / next / last buttons (or `←`, `→`, `Home`,
  `End`) to move through the game.
- The **move review** list shows each played move with its post-move evaluation and a quality label — Best, Excellent,
  Good, Inaccuracy, Mistake or Blunder — measured by how many centipawns the move lost compared with the engine's
  preferred move. Each move row names the engine's best alternative once that position is reviewed, and the board
  buttons or keyboard step through every position. The Best/Excellent/Good/Inaccuracy/Mistake/Blunder thresholds are
  ≤10, ≤25, ≤50, ≤100, ≤250 and more than 250 centipawns of loss, and a move matching the engine's first choice is
  always labelled Best.
- **Back to result** (or Escape / clicking outside the dialog) closes the review and returns to the result dialog.

Analysis never feeds back into live play: evaluations stay hidden until the game is over.

### Time controls

| Preset | Category |
| ------ | -------- |
| 1 + 0 | Bullet |
| 3 + 0, 3 + 2, 5 + 0, 5 + 3 | Blitz |
| 10 + 0, 10 + 5, 15 + 10 | Rapid |
| 30 + 0 | Classical |
| No timer | Untimed |

**No timer** is available in both Single Player and Local Multiplayer: no clock runs, both player bars read
"No timer", and nobody can lose on time. **Custom** lets you set minutes per side (1–90) and increment per move
(0–60 seconds). The active side's clock counts down in real time; when a move is completed the elapsed time is
deducted and the increment is added, then the clock passes to the opponent. A clock that reaches zero loses on time
unless the opponent has already been checkmated, in which case the checkmate stands. Clocks show tenths of a second
under 20 seconds and freeze when the game ends. Checkmate, flag fall (timed games only), resignation and automatic
draws decide the result; kings are never captured.

### Sound, themes and fullscreen

**Settings** contains only three sections:

- **Sound Effects** — an on/off switch and a master volume slider (0–100%). When sound is off the slider is disabled.
  Browsers require a first click or key press before audio can start, so the very first interaction unlocks audio.
- **Theme Color** — six palettes that restyle the interface, the board, and the browser/PWA theme color.
- **Fullscreen** — an On/Off switch that requests browser fullscreen or leaves it again. The switch follows the real
  fullscreen state, so pressing `Esc` or using the browser's own fullscreen control updates it too. If the browser or
  window does not allow fullscreen, the switch is shown as unavailable.

Sound and theme choices are stored under `offline-chess:settings:v1` in `localStorage` and apply immediately.
Fullscreen is a live browser state rather than a stored preference.

## Use as an installed, fully offline app

The app must be served over `http://localhost` or HTTPS for the service worker (which makes offline play and
installation possible) to be allowed. Opening `dist/index.html` directly from disk will not work.

### Try the production build locally

```bash
pnpm install
pnpm run build
pnpm run preview
```

Open the printed URL (default `http://localhost:4173/`) in Chrome or Edge. While the page is open the service worker
installs and precaches the app shell, icons and the Stockfish engine (`/engine/stockfish-19-lite-single.js` and
`.wasm`). In a normal browser tab you see the slim website page with the app description and the **Install app**
button:

- When the browser offers its native install prompt, the button opens it. Accepting installs Offline Chess and the
  page confirms it is installed.
- When the browser does not offer a prompt (for example Firefox, or Safari on iPhone/iPad), the button reveals short
  manual instructions: browser menu → "Install Offline Chess" or "Add to Home Screen" (Chrome/Edge desktop also
  offer an install icon in the address bar).

After installing, launch Offline Chess from your desktop, Start menu, home screen or app list. It opens in standalone
mode with the Play / Settings / Exit menu. You can then close the server, disconnect the network and keep playing.

You can also verify offline behavior in a browser tab: after the first load, switch the network to Offline in
DevTools and reload.

### Deploying to a phone or another device

Run `pnpm run build` and host the contents of `dist/` on any HTTPS static host or local HTTPS server. Open it once to
install, then it works offline. The manifest uses `/` as the start URL and scope, so deploy at the domain root
(or adjust `base`/`start_url`/`scope` in `vite.config.ts` for a subpath).

### Updates

The service worker is registered in prompt mode, so a new build is downloaded in the background and then waits. The
app checks for a waiting update when it regains focus or becomes visible again, and every 60 seconds while online.
While a new version is waiting, an **Update available** button appears in the installed app's main menu and on the
website page. Nothing reloads until you click it (or refresh/relaunch the page), so an update can never interrupt a
game or discard setup choices. Clicking **Update available** activates the new worker, reloads into the new version
and preserves your saved sound/theme settings. After updating, the button disappears until another build is deployed.

On a local preview this means: make a change, run `pnpm run build` again (or restart the preview server), reopen or
focus the installed app and click **Update available** when it appears.

### Exit button

**Exit** calls `window.close()`. Installed PWAs and script-opened windows close normally. Regular browser tabs usually
refuse to close; in that case a toast explains that the browser blocked automatic closing and asks you to close the
tab or install the app.

## Development

Requirements: Node.js 22 or newer (developed on Node 24) and pnpm.

```bash
pnpm install
pnpm run dev          # Vite dev server with hot reload (HMR)
pnpm run lint         # ESLint
pnpm test             # Vitest unit tests
pnpm run build        # Type-check, build and generate the service worker
pnpm run preview      # Serve the production build locally
pnpm run icons        # Regenerate PWA icons from scripts/generate-icons.mjs (needs sharp)
pnpm run test:e2e     # Headless end-to-end check of the production build
```

The dev server does not register the service worker; use `pnpm run build` + `pnpm run preview` when testing PWA
installation, offline mode or service-worker behavior. In development, the engine files are fetched from the Vite dev
server when the Play setup screen opens, so Single Player works there too.

### End-to-end check

`pnpm run test:e2e` drives an installed Chrome or Edge headlessly through `playwright-core`. It expects a fresh
`dist/` from `pnpm run build` and does not download a browser. It looks for Chrome/Edge in standard locations; set
`CHROME_PATH` to point at another Chromium-based executable if needed. Optional environment variables:

- `E2E_PORT` — port for the preview server (default `4189`; the script picks a port so it won't collide with `4173`).
- `E2E_SHOTS` — directory for screenshots (default: `<os tmpdir>/offline-chess-e2e`).

The check verifies:

- the plain-browser website page starts with only the Offline Chess description and its single **Install app** button
  (no app navigation), reveals manual install instructions when no browser prompt exists, uses the native install
  prompt when one is offered, and fits a desktop and a 390 × 844 mobile viewport without horizontal overflow;
- the installed/standalone app's main menu contains exactly Play, Settings and Exit (no `Ready offline` badge, no
  install/GitHub/online buttons or links) and its hero cards sit below the board card without overlapping or clipping;
- Settings sections (Sound Effects, Theme Color, Fullscreen) with the removed copy absent, six themes (applied,
  persisted, updating `meta[name="theme-color"]`), On/Off switch knobs that stay inside their tracks in both states,
  fullscreen On/Off round-trip, the sound switch, volume slider persistence, and that the Web Audio context actually
  starts and produces click sounds;
- all eleven opponent names in order, interactive selection and engine readiness, side selection, presets, No timer,
  custom time inputs, bot thinking-time options and the match panel summary, and a full single-player game with an
  engine reply, running clock, resign, locked result and rematch that keeps the chosen thinking time, plus an untimed
  single-player game that keeps playing after an hour-long clock jump;
- single-player pre-moves (queued while the engine thinks, then played automatically when its turn arrives) and
  thinking-time persistence through "Change setup";
- a single-player game as Black with a flipped board (chosen colour at the bottom) and an engine opening move;
- local multiplayer rule flows with measured audio cues: quiet moves, castling, captures, check, en passant, promotion
  picker, Scholar's mate, locked result dialog, post-game analysis (progress, classifications, mate review, keyboard
  stepping and returning to the result), rematch, resignation, "Change setup" and flag fall, plus an untimed local game
  that never flags even after a 24-hour clock jump;
- in-game move review in Local Multiplayer: Previous/Next/Live controls, keyboard stepping, counter text, live
  orientation preserved, read-only reviewed board, and no Undo/takeback button;
- manual right-drag green arrows from occupied and empty squares, multiple arrows, right-click and Escape clearing,
  clearing on review step and on live position change, and green-only arrow colours;
- local pre-moves: waiting-side selection, queued indicator, Cancel pre-move, automatic execution after the opponent's
  move, and clearing with the notice when the pre-move becomes illegal;
- board auto-flipping in Local Multiplayer (White at the bottom first, then flipping to the side to move after each
  move);
- manifest fields, icon files and dimensions, service-worker control, precache contents (including the engine JS/WASM),
  and an offline reload where a full Beginner game is played with the engine replying while the browser is offline;
- the manual update flow: no update button before a change is waiting; a temporarily modified `dist/sw.js` (restored
  afterwards) produces a real waiting worker, the update button appears only then on both the website page and the
  installed app main menu, and clicking it reloads into the updated version and removes the button;
- the Exit fallback toast;
- board geometry on desktop and mobile: the board is square and all 64 tiles have identical width and height;
- a 390 × 844 mobile pass (menu, mode chooser, setup, board, settings) with no horizontal overflow, including
  finishing a local game and reviewing it in the analysis dialog.

Screenshots of every screen are written to the screenshot directory for visual review.

### Project layout

```
public/
  engine/                Stockfish 19.0.2 lite single-threaded JS + WASM (+ GPLv3 Copying.txt)
  favicon.svg, pwa-*.png, apple-touch-icon.png
scripts/
  generate-icons.mjs     Renders the PWA/app icons with sharp
  e2e-check.mjs          Production-build end-to-end check
src/
  assets/pieces/         Cburnett SVG chess pieces
  components/            AnalysisDialog, Button, Board, Dialog, Icons, PieceIcon, PlayerBar, TimeControlPicker
  game/                  analysis, clock, engine client, levels, premove helper, rules wrapper, result copy, time controls, types
  screens/               MainMenu, PlaySetup, SettingsScreen, GameScreen, WebsiteLanding
  settings/              settings persistence, themes, Web Audio sound engine
  App.tsx, main.tsx, pwa.ts, index.css
tests/                   Vitest unit tests for analysis, clock, time controls, levels, pre-moves, rules, result copy, engine helpers, settings, PWA updates
```

### How it works

- **Rules**: `chess.js` is the source of truth for legality, SAN history and game-over detection. `src/game/rules.ts`
  wraps it into an immutable snapshot consumed by React. `GameScreen` keeps one snapshot per ply for read-only move
  review; `src/game/premove.ts` previews waiting-side moves on a turn-flipped FEN and validates them against the real
  position when the turn arrives.
- **Engine**: `src/game/engine.ts` runs `public/engine/stockfish-19-lite-single.js` in a Web Worker over UCI, with
  handshake/guard timers, MultiPV parsing, weighted low-tier move selection and per-level think budgets. Default
  pacing sends `go movetime` together with the level's depth cap; an explicitly chosen thinking time sends
  `go movetime` alone so every level uses the full budget. `computeThinkBudget` applies the chosen thinking time, a
  clock-safety share and the low-clock speed-up. The architecture is intentionally local-only: there is no server
  component.
- **Audio**: `src/settings/sound.ts` synthesizes every cue from oscillators and a generated noise buffer, with a
  master gain node and a piecewise cue map. Button clicks are played by the shared `Button` component and sound-aware
  raw controls; board moves trigger exactly one cue (checkmate overrides, check overlaps a delayed chime).
- **PWA and install flow**: `vite-plugin-pwa` generates the manifest and Workbox service worker.
  `maximumFileSizeToCacheInBytes` is raised to cache the ~1.8 MB WASM binary. `src/pwa.ts` captures
  `beforeinstallprompt` for the website's Install button and detects standalone display mode. A plain browser tab
  renders the minimal `WebsiteLanding` page; only a standalone launch (installed PWA or an iOS home-screen app)
  renders the Play / Settings / Exit application. The same service worker precaches everything for offline use.
- **Manual update flow**: `src/pwa.ts` stores the waiting-worker state from Workbox, polls the registration on focus,
  visibility changes and every 60 seconds, and exposes an explicit `applyWaitingUpdate()` action. `App.tsx` subscribes
  once and passes `UpdateState` down to `MainMenu` and `WebsiteLanding`, which render the **Update available** button
  only while a new version is waiting. Activating it sends skip-waiting to the new worker and reloads into it; there is
  no automatic reload path.
- **Manual board annotations**: `Board` handles right-button pointer events on a board-relative grid, keeps a list of
  arrows in an SVG overlay, and remounts its surface keyed by position and orientation so annotations and drags clear
  on every move, review step, flip or new game.
- **Fullscreen**: the Settings switch calls the browser Fullscreen API on the document root and listens to
  `fullscreenchange`, so it stays in sync with `Esc` and native browser controls.

## Limitations and notes

- Offline installation requires a secure context: `localhost` or HTTPS.
- The website page intentionally offers only the app description and Install app in its normal state; an
  **Update available** button joins it only while a new version is waiting. In browsers without an install prompt it
  shows manual installation steps instead.
- Fullscreen depends on browser support and permissions; it can be unavailable in some embedded windows or browsers.
- A game in progress lives in memory only; refreshing or closing the page discards it. Settings persist, games do not.
- Clocks use wall-clock time (`Date.now()`), so putting a device to sleep during a timed game will cost the player
  whose clock is running.
- `window.close()` is controlled by the browser; see "Exit button" above.
- The app contains no telemetry, analytics, ads or network calls to third parties. Once loaded, it makes no external
  requests.

## Third-party notices

Stockfish (GPL-3.0), `chess.js` (BSD-2-Clause) and the Cburnett chess piece set are used by this project. See
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution and license details. The full GPLv3 text that
accompanies the bundled engine is at `public/engine/Copying.txt` (copied to `dist/engine/Copying.txt` on build).
#OfflineChess
