# Test report

Run on 22 December 2026, branch `feat/production-overhaul`, macOS, headless Chromium only.

## Results

| Check | Before (`main` 217f923) | After |
| --- | --- | --- |
| `npm run build` | pass | pass |
| `npm run typecheck`, `npm run lint` | pass | pass |
| `npm test` (Vitest) | 237 passed | 305 passed, 25 files |
| `npm run test:e2e` (Playwright, desktop and Pixel 7) | 54 passed | 124 passed |
| `npm run check:secrets` | not run | clean |
| `npm audit` | not run | 0 vulnerabilities |

## What the browser tests cover

Legal moves, castling, en passant, promotion and underpromotion, checkmate, stalemate, flip and drag
orientation, keyboard play, square marks, FEN and PGN import and export, live analysis and move
classification, piece and board preview with persistence, settings migration, reduced motion,
Lichess search (mocked success, not found, rate limit, empty, paging), axe WCAG A/AA checks, and no
horizontal overflow at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px.

## Visual review

Every route was captured at those eight widths in dark and light, plus pages with imported and
reviewed games. Problems found this way and fixed: coordinates over pieces, clipped welcome
buttons, a cramped board at 1024 px, a wide gap at 1920 px, a rating line mixing sites.

## Not tested

- Safari, Firefox, real phones and tablets, safe-area insets, audible sound.
- Live Chess.com import (it blocks headless browsers).
- Live Lichess rate limiting, `since` filtering and OAuth sign-in. Anonymous profile and game search,
  unknown user and paging were checked against the live API with `curl`.
- `npm run test:rules` (Firestore rules are unchanged).

## Note

`npm run test:e2e` fails to start if another `vite preview` of this project is already running.
