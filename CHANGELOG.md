# Changelog

## Unreleased

### Production overhaul
- Pieces replaced with six local SVG sets plus Letters; eight board themes; saved settings are migrated.
- Calmer design system, documented in `DESIGN_SYSTEM.md` (replaces `docs/DESIGN.md`).
- Board: right-click square marks, move sounds, animation speed, corner coordinates.
- Game review: phase accuracy, consistency, turning points, strongest moves and advice; captured material; PGN download.
- Home rebuilt as a dashboard from stored data; ratings are never mixed across sites.
- Lichess search works without sign-in, with ratings, filters, paging and rate-limit handling.
- Settings preview a board and piece set before applying; bottom-sheet navigation on phones.
- Removed the unused `recharts` dependency and the home page's replay board and opening shelf.
### Workspace redesign
- Put the practice board beside the guest actions and combined returning-player metrics into one summary. Updated the sidebar, mobile menu, settings, import, game search and report filters.
- Unified board frames, made control rows adapt to available width and added visible turn and keyboard cues. Added keyboard browsing to opening search.
- Refined light and dark palettes, motion preferences, feedback and chart labels. Fixed a chart selection that could fall outside filtered results.
- Added route, PGN workflow, keyboard and contrast regression tests. See [verification status](UI_OVERHAUL_REPORT.md).

### Identity redesign ("Forge")
- New design system documented in `docs/DESIGN.md`: ember-lit hero panels, recessed wells, section-coloured icon tiles, tactile buttons, shimmer skeletons, CSS tooltips. New primitives: `Hero`, `IconTile`, `Badge`, `Tip`, `Ring`, `Sparkline`; `EmptyState` takes artwork.
- Original SVG artwork built from the Foundry pieces on a tilted board (`HeroScene`, `EmptyArt`). New default board theme "Ember"; existing choices are kept.
- Sidebar: section-coloured tiles, profile card, fixed duplicate icon; phones get a bottom tab bar.
- Every page restructured: Home (next best move, rating, results, week streak, train next, opening shelf), Games (cover-board cards, record header), Import (source cards), Analysis (framed board, player strips, tactile eval gauge, review rings, interactive trace), Play (card setup), Training (plan, mode cards, shared exercise layout), Puzzles (hint and skip), Reports (hero figure, insights, interactive chart with keyboard reading), Openings (explorer bars, move chips), Profile and Settings (swatch pickers, sticky index).
- Puzzles gained a Skip button (records nothing). `MiniBoard` follows the board theme.

### UI overhaul
- New neutral palette and tokens (`--sidebar`, `--pos`, `--neg`, tactile button shadow) in `src/styles/index.css`; light theme kept.
- Sidebar with Main, Training, Tools and Account groups. Groups collapse (`foundychess:nav-groups`), compact mode keeps `foundychess:sidebar`, mobile uses a drawer. Routes are unchanged; Overview is labelled Home, Library is Games, Statistics is Reports.
- Games page: player card (name, platform and ratings read from your games), result strip, search, sort, filters, compact and detailed views, day grouping, whole-card links, Refresh from remembered accounts.
- Import: platform cards, search and result filter, already-imported markers, paged lists, progress bar, remembered usernames, and an import drawer on the Games page. Duplicate prevention is still `importGames`.
- Reports: tabs for Overview, Blunders, Tactics, Conversion, Time management and Openings; rating line, White and Black split, activity heatmap, opening cards with a board. Metrics without data say "unavailable". Average centipawn loss is not shown because reviews store expected-score loss, not centipawns.
- Home: weekly practice calendar, daily training with rough time estimates, training progress, ratings.
- New reusable UI: `Card`, `Stat`, `Tabs`, `OutcomeBar`, `ResultStrip`, `GameCard`, `MiniBoard`, `OpeningCards`.

## 0.1.0 (unreleased)

First version.

- Board with dragging, clicking, touch, keyboard and typed moves, variations, position editor, FEN and PGN
- Live Stockfish 19 analysis with several lines, and game review with a documented method
- Every move on the analysis board is classified and explained as it is played, with a steady evaluation bar. The engine starts by itself and can be turned off
- Review method 2: Book and Missed Opportunity are classes, and forced mates are compared by length
- Play against a second person or seven computer levels, with clocks
- 9,441 puzzles in ten themes, daily puzzle, hints, retry and a practice level
- Opening search with 3,865 named lines, explorer, and a repertoire with spaced practice
- Training: calculation, 21 endgame lessons, opening drills and your own mistakes
- Statistics with filters, and weaknesses named only when there is enough data
- Import from Lichess, Chess.com, PGN and FEN
- Guest mode with backup files; optional Google accounts with sync
