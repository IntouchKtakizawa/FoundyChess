# Release notes: production overhaul

## New

- Seven piece sets (six image sets and Letters) and eight board themes, with preview before apply.
- Game review: accuracy by phase, consistency, turning points, missed and strongest moves, advice.
- Captured pieces and material lead, PGN download, keyboard shortcut list.
- Lichess search without sign-in: ratings, filters, older games, rate-limit countdown.
- Dashboard built from your saved games.
- Animation speed, move sounds, reduced motion, right-click square marks.

## Changed

- Calmer visual design in both themes; bottom-sheet navigation on phones.
- Saved settings are migrated: old piece sets become Classic Staunton, and Ember, Moss, Harbor and
  Steel boards become Classic Green, Classic Green, Tournament Blue and Slate. The old Ember colours
  are available as Foundy Signature.
- The home page's replay board and opening shelf were removed.

## Before and after

![Home](docs/screenshots/home-desktop.jpg)
![Analysis](docs/screenshots/analysis-desktop.jpg)
![Analysis on a phone](docs/screenshots/analysis-mobile.jpg)
![Settings](docs/screenshots/settings-desktop.jpg)
![Game review](docs/screenshots/review-desktop.png)

## Known limitations

- Chess.com games imported before this version keep a time class guessed from the clock, and
  undated PGN games keep their import date. Delete and import again to correct them.
- The "rated" filter applies when searching a site, not inside your library.
- Lichess records the rating before each game, so rating charts show that value.
- Reports splits phases by counting from the first reviewed move.
- A swing in the review can fall on a move classed Best, because each position is searched
  separately.
- Foundy Signature is RhosGFX artwork under the FoundyChess name, not original artwork.
- No Content-Security-Policy yet, and Firestore has no per-user storage limit (only relevant once a
  Firebase project is configured).
- See [TEST_REPORT.md](TEST_REPORT.md) for what was not tested.

## Deploying

Nothing has been pushed. `deploy.yml` runs the checks and then publishes every push to `main` to
<https://foundychess.is-local.org/>, so review first:

```sh
git push -u origin feat/production-overhaul
```

Open a pull request and merge it when you are satisfied. For a manual build, run `npm ci` and
`BASE_PATH=/ npm run build`, then publish `dist`.

## Suggested next steps

1. Try it on a real iPhone and in Safari.
2. Add a Content-Security-Policy.
3. Store the "rated" flag on saved games so the library can filter by it.
