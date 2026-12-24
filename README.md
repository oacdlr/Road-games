# Road Games Arcade 🎮

A mobile-first, offline-capable pocket arcade (PWA). Open it once with signal, add it to your
home screen, and every game works on the bus with no connection.

- **Static site, no backend**: Vite + vanilla TypeScript, no UI framework.
- **Offline PWA**: a service worker precaches every file, including each lazily loaded game.
- **Saves everything** in `localStorage`: settings, favorites, stats and in-progress games.
  Close the tab and tap **Continue** later.
- **Touch first**: big tap targets, swipe/drag, no double-tap zoom or pull-to-refresh, and
  support for iPhone safe areas. Sound is **off** by default.

## Games

<!-- GAMES:START -->
| Game | Category | Modes |
| --- | --- | --- |
| ♞ Chess | Board | vs AI (easy/medium/hard, 0x88 engine in a Web Worker) · pass & play |
| 🚢 Sea Battle | Board | vs AI (random / hunt-target / probability map) · pass & play with hidden boards |
| 🔴 Four in a Row | Board | vs AI (minimax) · pass & play |
| 👑 Checkers | Board | vs AI · pass & play (forced captures, multi-jumps, kings) |
| ⚫ Reversi | Board | vs AI (endgame solver on hard) · pass & play |
| 🎲 Ludo | Board | 2–4 players, any mix of people and AI |
| 🥜 Mancala | Board | vs AI · pass & play (Kalah rules) |
| ❌ Tic-Tac-Toe | Board | Classic 3×3 and Ultimate 9×9 · vs AI · pass & play |
| 🎲 Backgammon | Board | vs AI (easy/medium/hard) · pass & play · doubling cube, gammons |
| 🔳 Dots & Boxes | Board | 3 board sizes · vs AI (chain-aware on hard) · pass & play |
| ⚫ Five in a Row | Board | 11/13/15 boards · vs AI (threat search on hard) · pass & play |
| ⭕ Nine Men's Morris | Board | vs AI (negamax) · pass & play · flying phase |
| 🃏 Solitaire | Cards & Tiles | Klondike, draw 1 / draw 3, tap-to-move + drag |
| 🁫 Dominoes | Cards & Tiles | Draw game vs 1–3 AI, match to 50/100 |
| 🂡 FreeCell | Cards & Tiles | Numbered deals, supermoves, tap-to-move + drag, undo |
| 🕷️ Spider | Cards & Tiles | 1 / 2 / 4 suits, hints, undo |
| 🎴 Crazy Eights | Cards & Tiles | vs 1–3 AI, wild eights, single round or race to 100/200 |
| ♥️ Hearts | Cards & Tiles | You + 3 AI, passing, shooting the moon, to 50/100 |
| 🀄 Tile Match | Cards & Tiles | Stacked tile matching, 4 layouts, always-solvable deals, hint / shuffle / undo |
| 🔢 2048 | Puzzle | 3×3 / 4×4 / 5×5 |
| 💣 Minesweeper | Puzzle | 3 sizes, long-press to flag, chording, best times |
| 9️⃣ Sudoku | Puzzle | Generator with 4 levels (unique solutions), notes, hints |
| 🖼️ Pixel Logic | Puzzle | Nonograms 5×5 – 15×15, unique logic-solvable generator, daily puzzle |
| 🔤 Letter Lock | Puzzle | Five-letter word guess, offline word list, daily word + endless, hard mode |
| 🔗 Pipe Link | Puzzle | Connect the dots, generated levels on 5×5 – 9×9 grids |
| 🐍 Snake | Arcade | Swipe or D-pad, wrap/walls, 3 speeds |
| 🍓 Gem Swap | Arcade | Match-3: swipe swaps, striped / bomb / orb specials, 30 moves · 90 s · zen |
| 🫧 Bubble Pop | Arcade | Aim-and-shoot with bounce guide, levels with a descending ceiling |
| 🌼 Sprout Siege | Action | Lane defense: 10 levels, 7 defenders, 6 enemy types, boss wave |
| 🍳 Kitchen Kerfuffle | Action | Cooking rush: chop / cook / plate / serve, 2½-min rounds, stars, 4 unlockable kitchens |
| 🦔 Critter Clash | Action | Creature battler: 18 critters, 9 types, status effects, 8-trainer ladder, quick battle, secret-team pass & play |
| 🧱 Brick Blitz | Action | Brick breaker: 20 levels, 6 power-ups, drag paddle |
<!-- GAMES:END -->

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests for the game rules (Vitest)
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ (with the service worker) on http://localhost:4173
```

`npm run icons` re-renders the PNG app icons from `public/favicon.svg`. It needs Playwright,
which is not a project dependency.

## Deploy (free)

The build uses a relative base path (`base: './'`) and hash routing (`#/play/chess`), so `dist/`
works from any sub-path with no server rewrites.

**GitHub Pages**
1. Push to GitHub and make `main` the default branch.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The included `.github/workflows/deploy.yml` tests, builds and publishes on every push to
   `main`. Your arcade is then at `https://<user>.github.io/<repo>/`.

**Netlify**: “Add new site → Import from Git”. `netlify.toml` already sets `npm run build` and
the `dist` folder. You can also drag the `dist/` folder onto app.netlify.com/drop.

**Vercel**: “Add New → Project”, import the repo, and deploy. `vercel.json` sets the build and
output directory.

**Install on your phone**: open the URL, then use *Share → Add to Home Screen* (iOS) or
*⋮ → Install app* (Android). After the first load it works fully offline. New deployments
update automatically the next time you open it with signal.

## Architecture

```
src/
  main.ts              hash router: hub ⇄ game shell, service-worker registration
  core/
    types.ts           GameMeta / Game / GameContext contracts
    registry.ts        the list of games (one line per game, lazy import)
    shell.ts           top bar, pause menu, how-to, overlays, hand-over + setup screens
    storage.ts         namespaced localStorage (saves, prefs)
    settings.ts        sound / vibration / favorites / recents
    stats.ts           per-game played / wins / best score
    sound.ts           WebAudio synth blips + vibration (no audio files)
    dom.ts             h() element helper, swipe, long-press, RNG helpers
    timer.ts           rAF game loop, pausable stopwatch
    ai/minimax.ts      generic negamax + alpha-beta
  hub/hub.ts           search, category chips, favorites, recently played, continue
  games/<id>/
    meta.ts            title, icon, category, how-to text
    index.ts           export create(ctx) → { mount, unmount, restart, pause?, resume? }
    logic.ts           pure, unit-tested rules / AI
tests/                 Vitest specs for game rules
```

### Adding a game

1. Create `src/games/mygame/meta.ts`, which exports a `GameMeta`, and `index.ts`, which exports
   `create(ctx: GameContext): Game`.
2. Add one line to `src/core/registry.ts`:
   `{ ...mygame, load: () => import('../games/mygame/index') }`.

The shell provides the top bar, the pause/restart/how-to/back-to-hub controls and the overlays.
Use `ctx.save(state)` after each move, `ctx.loadSave()` when `ctx.resume` is true, and
`ctx.reportEnd({ outcome, score })` when the game finishes.

### Credits

Letter Lock's word lists are derived from [SCOWL](http://wordlist.aspell.net/) (via the
`wordlist-english` package), Copyright 2000-2016 Kevin Atkinson, used under its permissive licence.
All game names, art and rules text in this repo are original; tiles and pieces are drawn with CSS,
SVG, canvas or emoji.
