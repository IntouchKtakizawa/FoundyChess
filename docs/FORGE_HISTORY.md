# FoundyChess design system ("Forge")

Research, audit and rules for the visual identity. Keep this file current when you change a token or a primitive.

## 1. Research summary

Method: headless Chromium screenshots of public pages and written breakdowns. Competitor screenshots are kept out of the repository. Blocked by Cloudflare for automated browsers and therefore not inspected live: Lichess, Chess.com, ChessTempo (and ChessBase timed out). For those the notes below rely on long-standing public knowledge of their layouts, not on a fresh capture. Product screens behind a login (Chessigma reports, Duolingo lessons, Strava feed, Linear app, Notion app) were not reachable; the observations come from their public pages.

| Platform | What it does well | What we take | What we avoid |
|---|---|---|---|
| Chessigma | Chunky tactile nav, illustrated icons, mascot voice, board as the hero, right rail of mode cards, streak widget in the sidebar | Dimensional buttons, section-coloured icon tiles, the board as the centre of gravity, a streak/week strip | Upsell banners and modal paywalls, advent clutter, a mascot we do not own |
| Chess.com | Dense but legible review panel, move classification icons, strong "next action" per screen | One clear next action per screen, classified move list | Ad density, many competing CTAs |
| Lichess | Fast, no-nonsense, three-column analysis (tools, board, moves), themeable boards, openness | Analysis layout logic, board themes, honesty about data | Visual austerity that hides hierarchy |
| Chessable | Spaced repetition framing, course cards with progress, white space around learning | Progress on cards, "due today" framing | Light marketing look; blue/green palette |
| ChessTempo / ChessBase | Deep data tables, filters, opening trees | Opening explorer density, filter bar patterns | Table-only presentation |
| Aimchess | 3D hero art, skill radar, "what to practise" recommendations | Recommendation cards driven by real stats | Purple gradient SaaS look |
| Duolingo | Chunky buttons with a hard bottom edge, streak flame, tiny celebratory feedback, one task per screen | Press-down buttons, streaks, celebratory micro feedback (kept restrained) | Childish tone, heavy confetti |
| Linear | Quiet chrome, tight type scale, subtle borders, fast transitions, keyboard focus | Restraint in chrome, 1px hairlines, consistent radii, focus rings | Monochrome with no identity |
| Strava | Activity feed, personal records, sparklines, a single brand colour (orange) used on data, not chrome | Sparklines in cards, orange reserved for the data that matters | Social feed (we have none) |
| Spotify | Cover-art cards, clear hierarchy of shelves, hover reveals | Card shelves for openings and games, miniature boards as "cover art" | Infinite scroll |
| Notion | Calm density, clear empty states that teach | Empty states with one explanation and one action | Plain-document feel |
| Vercel | Consistent system, mono for numbers, crisp dark UI | Tabular figures, strict spacing grid | Pure black and white |

Principles that follow:

1. The board and the player's own data are the hero. Chrome stays quiet.
2. Orange marks action and the single most important figure. It is not a wallpaper colour.
3. Each section has its own accent hue on its icon tile (play orange, analysis blue, training green, puzzles gold, openings tan, reports violet). This gives variety without a rainbow UI.
4. Depth is physical and consistent: a lit top edge, a hard dark bottom edge, a soft drop shadow. Pressed means the element moves down onto its edge.
5. Every empty state is honest (no sample numbers), shows an illustration, says what appears here, and offers the action that fills it.
6. Motion is short (120 to 340 ms), uses transform and opacity, and is off under `prefers-reduced-motion`.

## 2. Audit of the previous redesign (before this pass)

- Everything was the same grey card on grey ground: no focal point, no rhythm.
- The board used neutral steel squares, so the product's most-viewed element had no identity.
- Home spent a third of its width on a half-empty column; empty states were dashed boxes with a grey icon.
- Fourteen nav items looked identical, and two used the same book icon.
- Headings were small and flat; numbers had no emphasis; charts were plain lines.
- Mobile used a hamburger only.

## 3. Tokens

Defined in `src/styles/index.css` (dark and light). Use the Tailwind names (`bg-surface`, `text-muted`, ...) rather than hex values.

| Token | Dark | Use |
|---|---|---|
| `--bg` | `#141414` | Page |
| `--sidebar` | `#101010` | Navigation (darker than the page so it recedes) |
| `--surface` | `#1e1e1e` | Cards |
| `--raised` | `#292929` | Elevated: hovered cards, selected rows, buttons |
| `--well` | `#101010` | Recessed tracks and inputs |
| `--accent` / `--hl` / `--accent-deep` | `#ff8c32` / `#ffad59` / `#c85b12` | Action, highlight, the hard edge under primary buttons |
| `--pos` / `--neg` | `#45bf89` / `#e66b70` | Win and loss, success and error |
| `--hue-*` | play, analysis, train, puzzle, open, report, neutral | Section colours for `IconTile` |

Typography: Archivo Variable. Titles use `.display` (expanded width 118%, 680). Big figures use `.stat-num` (width 125%, 800, tabular). Small labels use `.eyebrow`. Body is 15 px. Mono (JetBrains Mono) only for notation, FEN and engine output.

Spacing: 4 px base (`gap-1` to `gap-8`). Cards pad `p-4 sm:p-5`; page sections are `gap-5` or `gap-6` apart. Radius: 10 (small controls), 12 (buttons, inputs), 16 (cards), 20 (hero).

Elevation: `panel` (card), `panel-hero` (ember-lit feature), `panel-well` (recessed). Buttons use `tactile` (hard bottom edge, sinks 3 px when pressed).

## 4. Primitives (`src/components/ui`)

`Button` (primary, secondary, ghost, danger; sizes sm, md, lg), `IconButton`, `Segmented`, `Tabs`, `Select`, `Switch`, `PageHeader` (title, intro, actions, `eyebrow`, `icon`, `hue`), `Section`, `Card` (title, `eyebrow`, action), `Hero` (ember panel with lattice and art slot), `Stat` (tone: pos, neg, accent), `Badge` (neutral, accent, pos, neg, info, gold), `Tip` (hover/focus hint), `IconTile`, `Ring` (circular progress), `Sparkline`, `ProgressBar`, `OutcomeBar`, `ResultStrip`, `EmptyState` (with `art`), `Skeleton`, `Loading`, `Notice`, `Modal`, `ConfirmModal`.

Artwork (`ChessArt.tsx`): `HeroScene` (large), `EmptyArt kind=games|analysis|training|puzzles|openings|reports|import`, `BoardStrip`, `PieceDuo`. All are original SVG built from the Foundry piece castings, decorative and `aria-hidden`.

Board: the default theme is `ember` (parchment and burnt orange). Existing themes remain in Settings.

Utilities: `panel`, `panel-hero`, `panel-well`, `lattice`, `eyebrow`, `heat-text`, `chip`, `stagger` (children rise in turn), `tactile`, `cta`, `ring-accent`, `card-link`, `skeleton` (shimmer).

## 5. Rules

- No invented numbers. A value that cannot be computed shows a dash and, where useful, why.
- Both themes must pass WCAG AA. Orange text on dark uses `text-accent-text`; on light it resolves to `#a84300`.
- Keep roles, labels, test ids and headings that `tests/e2e` rely on.
- Never build class names from variables (`hue-${x}`): Tailwind cannot see them. Use `hueStyle()` or a literal map.
- Interactive targets are at least 40 px high (44 px on touch layouts).
