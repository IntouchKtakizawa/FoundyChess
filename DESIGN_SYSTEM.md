# FoundyChess design system

The board and the player's own data are the focus; everything around them stays quiet. Keep this
file current when a token or a primitive changes.

## Principles

1. Flat surfaces, hairline borders, one soft shadow. No glows, lattice textures or gradient text.
2. Orange marks the primary action and the current item. It is not a background colour.
3. Depth is used only where it means something: menus, dialogs, the board.
4. Nothing invented: a value that cannot be computed shows a dash or says why.
5. Tables and hairlines before cards. A card holds one question, and never another card.
6. Every figure names its sample. Below the minimum it is a dash, and a change within chance has no colour.
7. Motion is short, uses transform and opacity, never delays input, and stops under
   `prefers-reduced-motion` or the Reduced motion setting.

## Tokens

Defined for dark and light in `src/styles/index.css`. Use the Tailwind names (`bg-surface`,
`text-muted`) rather than hex values.

| Token | Use |
| --- | --- |
| `--bg`, `--sidebar` | Page and navigation |
| `--surface`, `--raised`, `--well` | Cards, raised controls, recessed tracks |
| `--line`, `--line-strong` | Hairlines |
| `--accent`, `--accent-text` | Primary action, accent text that passes contrast in both themes |
| `--pos`, `--neg` | Win and loss, success and error |
| `--hue-*` | Section colours for `IconTile` |

## Type

Archivo Variable. `.display` for titles (105% width, 650), `.stat-num` for figures (108% width,
700, tabular), `.eyebrow` for small labels. JetBrains Mono only for notation, FEN and engine lines.

## Shape and spacing

4 px spacing base. Radius: 8 wells, 10 cards, 12 feature panels and buttons. Touch targets are at
least 44 px on coarse pointers (`pointer-coarse:min-h-11`).

## Primitives (`src/components/ui`)

`Button`, `IconButton`, `Segmented`, `Tabs`, `Select`, `Switch`, `PageHeader`, `Section`,
`Card`, `Stat`, `Badge`, `IconTile`, `ProgressBar`, `OutcomeBar`,
`ResultStrip`, `EmptyState`, `Skeleton`, `Loading`, `Notice`, `Modal`, `ConfirmModal`.

## Board

| Theme | Light | Dark |
| --- | --- | --- |
| Classic Green (default) | `#ebe9d0` | `#6f9256` |
| Walnut | `#e6cfa8` | `#9a6a43` |
| Tournament Blue | `#dce4ec` | `#5b7fa3` |
| Slate | `#cfd3da` | `#6d7889` |
| Midnight | `#a9b4cb` | `#54627f` |
| Sandstone | `#efe0c4` | `#bd9769` |
| Foundy Signature | `#ecd9b8` | `#b8692f` |
| High contrast | `#f7f7f7` | `#666666` |

Piece sets and their licences are in [CHESS_ASSETS.md](CHESS_ASSETS.md).

Board layers: last move (yellow), selected square (amber), right-click mark (red), check (radial
red), legal-move dot and capture ring. Arrows: blue for the engine's move, green for the better
move in a review. Coordinates sit in the square corners.

Animation speeds are 120, 220 and 380 ms (`ANIMATION_MS` in `src/contexts/settings.ts`). Badges
and celebrations wait for the piece to arrive.

## Rules

- Both themes must pass WCAG AA.
- Keep the roles, labels, test ids and headings that `tests/e2e` rely on.
- Never build class names from variables: Tailwind cannot see them.
