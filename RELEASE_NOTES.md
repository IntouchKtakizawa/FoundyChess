# Release notes: 0.2.0

## New

- Review your whole library in the background, on several processor cores where the device has them.
- Reports: progress against the period before, opponents, openings with variations, time management, and two games side by side.
- A training plan ranked by what your mistakes cost, with the positions to redo.
- Library search language, filters, bulk actions and annotated PGN export.
- "Get new games" from the Lichess and Chess.com accounts used before.
- Analysis: key moments, retry a mistake, add engine lines as variations, time per move under the graph.

## Changed

- Review method 3. Brilliant and great are rarer. Older reviews stay as they are until you review the game again; the library offers that.
- Puzzles solved with a hint no longer count as solved on the first try, so that share can be lower than before.
- Figures from very few games are now a dash.

## Screens

![Home](docs/screenshots/home-desktop.jpg)
![Analysis](docs/screenshots/analysis-desktop.jpg)
![Reports](docs/screenshots/reports-desktop.jpg)
![Library](docs/screenshots/library-desktop.jpg)
![Analysis on a phone](docs/screenshots/analysis-mobile.jpg)

The games in these pictures were played by the engine for testing. They are not a real player's.

## Known limitations

- The rules for brilliant and great were checked against the engine's own numbers in test positions. No strong player has judged them.
- Lichess sometimes refuses to list games without sign-in. The app then asks you to connect.
- Chess.com games imported before 0.1.0 was finished keep a time class guessed from the clock. Delete and import them again to correct it.
- The background queue ends when the page is reloaded. Finished reviews are saved.
- No Content-Security-Policy yet, and Firestore has no per-user storage limit (only relevant once a Firebase project is configured).
- See [TEST_REPORT.md](TEST_REPORT.md) for what was not tested.

## Deploying

`deploy.yml` checks and then publishes every push to `main` to <https://foundychess.is-local.org/>. Merging the pull request is therefore the release.
