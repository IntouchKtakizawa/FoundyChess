# Test report: 0.2.0

Run on 22 December 2026, branch `feat/analytics-platform`, macOS, headless Chrome only.

| Check | Result |
| --- | --- |
| `npm run build`, `npm run lint` | pass |
| Vitest, unit and integration (some with the real Stockfish) | 617 passed, 48 files |
| Playwright, desktop and Pixel 7 | 137 of 138 passed. `classification.spec.ts` missed a two-second animation once on a heavily loaded machine; the file then passed five times in a row |
| `npm run check:secrets` | clean |
| `npm audit` | 0 vulnerabilities |

## What is covered

- **Rules**: castling, en passant, promotion, mate, stalemate, repetition, set-up positions, PGN and FEN both ways.
- **Engine**: the same review with one and with three real engines; an engine that fails, goes silent or is cancelled; the background queue through pause, page change, deleted games and edited moves.
- **Classification**: real positions searched by Stockfish 19 lite, with the class each must and must not get.
- **Statistics**: hand-counted examples for each figure, minimum samples, undated games, unknown sides, White and Black, clocks with increments, stages and berserk.
- **Layout**: no sideways scrolling from 320 to 1920 px, axe WCAG A and AA checks, keyboard use, reduced motion.
- **By eye**: home, library, analysis, reports, training, openings, puzzles and play, dark at 1440, 820 and 390 px and partly in light, with 72 games played by the engine for this purpose.

Two independent code reviews reported 25 findings. They were corrected, with tests for the main ones. A search for another player still becomes the account that "Get new games" uses; the button now names it.

## Not tested

- Safari, Firefox, real phones and tablets, audible sound, animation smoothness on weak devices.
- Live Lichess sign-in and "Get new games", and live Chess.com import. These run against recorded and made-up replies. An anonymous Lichess game list answered 404 once during development.
- Whether strong players agree with the brilliant and great classes.
- How much faster reviews are with several engines: the machine was too busy for a fair measurement, so no figure is given.
- `npm run test:rules` (Firestore rules are unchanged).
