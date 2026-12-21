# Changelog

## Unreleased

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
