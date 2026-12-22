# FoundyChess interface

The playable board is the central object. Let users make a move or open a game before asking them to read instructions. Keep DevFoundy orange for the selected destination, primary action and key result. Use classification colours only where the chess meaning is visible in a label or icon.

## Tokens and ownership

The root theme is applied by SettingsContext on the document element. System, light and dark preferences still use the existing storage keys. The import order in src/main.tsx is intentional. Tailwind and shared tokens load first, followed by the feature styles.

| Stylesheet in src/styles | Responsibility |
| --- | --- |
| index.css | Theme variables, Archivo text and headings, JetBrains Mono notation, shared panel and motion utilities |
| controls.css | Interactive feedback, tabs, dialog motion, source choices and settings |
| shell.css | Brand row, navigation rail, mobile tabs and drawer |
| play.css | Board frame, instrument column, engine and analysis tabs |
| workspace.css | Home, profile counters and library and report toolbars |

Use bg, sidebar, surface, raised and well for depth. Use line for separation and line-strong for stronger boundaries. Primary actions pair accent with on-accent. Use accent-text for text on neutral backgrounds. Positive and negative labels use pos and neg. The ten c-* variables map to engine classifications. Run tests/unit/palette.test.ts after changing any of these. The test covers solid backgrounds only.

Use display for headings, stat-num for important figures, eyebrow for short overlines. Keep paragraph text at normal width. Use the Tailwind spacing scale within groups, --space-row between related controls and --space-section between work areas. Use --radius-control for fields and board frames, --radius-panel for enclosing surfaces. Separate adjacent metrics with a line instead of stacking shadows.

## Composition and interactions

- The guest workspace stacks on narrow screens and pairs the board with actions from 52rem. The sidebar appears at 64rem. The returning dashboard uses three columns from 80rem. Use minmax(0, 1fr) for shrinkable tracks.
- Keep the board square and all positioning layers inside BoardFrame. The control dock switches to two rows below 21rem of available width. Engine preferences use the console width independently of the viewport.
- Reuse Button, IconButton, Notice, Segmented, Tabs and the native dialog wrapper. Preserve focus, disabled and busy states. Provide visible names for destructive and irreversible actions.
- Use --duration-fast for press and hover feedback and --duration-enter with --ease-out for entry. Stagger small groups by 20ms up to 100ms. Reduced motion removes delays and effectively disables transitions. Piece travel also checks the OS preference.
- Keep the chart's accessible readout and table alternative in sync. Arrow keys move the cursor, Home and End jump to bounds. Enter opens a game where supported.

## Verification

Run npm test, npm run lint, npm run typecheck and npm run build. Run npm run test:e2e against that build on a browser-capable host. Inspect both themes at 360, 768, 1024 and 1440 CSS pixels, including zoom, touch, focus and reduced motion. Check a guest, an imported PGN and a signed-in account with a configured test project.

[Previous design research and historical notes](FORGE_HISTORY.md)
