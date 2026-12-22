# FoundyChess

Analyze your games, see where they were decided, and practice exactly that. FoundyChess runs entirely in the browser, works without an account, and keeps your data on your device.

By **DevFoundy**. Developed by Intouch Kenta Takizawa.

## Interface

Start with the practice board or import a game. With saved activity, Home shows your next exercise, recent games and weekly progress. On phones, use More for the full menu. In Openings, search by name or ECO code, use the arrow keys to browse matches and press Enter to choose one or Escape to dismiss.

See the [design system](DESIGN_SYSTEM.md) and [implementation and verification report](UI_OVERHAUL_REPORT.md). The [older review screenshot](docs/review.png) predates this revision.

## What it does

- **Analysis**: live Stockfish 19 with several lines, variations, comments, position editor, FEN and PGN.
- **Game review**: every move classified and an accuracy from 0 to 100, using [a documented method](docs/ANALYSIS.md). One game at a time, or your whole library in the background.
- **Play**: two players on one device, or the computer at seven levels. These games are casual: there is no online play and no rating.
- **Puzzles**: 9,441 puzzles in ten themes, a daily puzzle, hints and explanations. The puzzle level is a practice number, not a rating.
- **Openings**: 3,865 named lines, statistics from masters, Lichess players or your own games, and a repertoire.
- **Training**: a plan ranked by what your mistakes cost you, the mistakes from your own games, calculation, 21 endgame lessons and opening drills.
- **Library**: a search language, filters, ready-made views, bulk actions, plain and annotated PGN export.
- **Reports**: progress with a chance test, opponents, openings, mistakes, conversion, time management and two games side by side. Every figure names its sample and is a dash when that is too small.
- **Import**: Lichess (often without sign-in, with ratings, filters and paging), Chess.com, PGN and FEN.
- **Make it yours**: seven piece sets, eight board themes, dark and light, animation speed, sounds and reduced motion.

## Run it

Needs Node.js 22 or newer.

```bash
npm install
npm run dev
```

| Command | Does |
| --- | --- |
| `npm run build` | Type check and production build in `dist` |
| `npm run preview` | Serve the build at `http://localhost:4173/FoundyChess/` |
| `npm test` | Unit and integration tests, some with the real engine |
| `npm run test:e2e` | Headless browser and accessibility tests (run `npm run build` and `npx playwright install chromium` first) |
| `npm run test:rules` | Firestore rules in the emulator (needs Java 21 or newer) |
| `npm run lint` | Lint |
| `npm run check:secrets` | Look for credentials in the source and the build |
| `npm run check:endgames` | Compare the endgame lessons with the Lichess tablebase |
| `npm run data:openings`, `npm run data:puzzles` | Rebuild the files in `public/data` |

## Accounts (optional)

Without configuration the app runs in guest mode. To add Google sign-in and sync:

1. Create a Firebase project, add a web app, enable Google in Authentication, and create a Firestore database.
2. Add your site's domain to the authorized domains in Authentication.
3. Deploy the rules: `npx firebase-tools deploy --only firestore --project <project-id>`.
4. Copy `.env.example` to `.env.local` and fill in the four `VITE_FIREBASE_` values. For GitHub Pages, add them as repository **variables**.

These values identify the web app and are public by design. Never add a service account key.

## Deploy

[`deploy.yml`](.github/workflows/deploy.yml) tests and publishes `main` to GitHub Pages. Choose **GitHub Actions** as the source under Settings > Pages once. The expected address is `https://foundychess.is-local.org/`.

For Cloudflare Pages or another host that serves from the root, build with `BASE_PATH=/ npm run build` and publish `dist`.

## More

[Architecture](docs/ARCHITECTURE.md) · [Design system](DESIGN_SYSTEM.md) · [Chess assets](CHESS_ASSETS.md) · [Test report](TEST_REPORT.md) · [Performance](PERFORMANCE_REPORT.md) · [Release notes](RELEASE_NOTES.md) · [Review method](docs/ANALYSIS.md) · [Coach](docs/COACH.md) · [Changelog](CHANGELOG.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## License

[GPL-3.0-or-later](LICENSE), because the Stockfish engine that ships with the app uses the GPL.
