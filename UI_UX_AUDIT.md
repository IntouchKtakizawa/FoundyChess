# UI/UX audit

Audit of the version on `main` (commit `217f923`) before this overhaul, from headless screenshots
of every route at 320 to 1920 px in dark and light, and from reading the code.

## Findings and what changed

| Area | Finding before | Change |
| --- | --- | --- |
| Pieces | Hand-drawn castings with flat outlines; only two usable sets | Six local SVG sets plus Letters, default Classic Staunton |
| Board | Orange squares, heavy wooden frame with rivets; orange engine arrow hard to see | Classic Green default, eight themes, hairline frame, blue arrow |
| Coordinates | Collided with pieces on small boards | Placed in square corners; hidden on small previews |
| Visual style | Gradient hero, sparkle art, giant step numbers, lattice textures, glows, chunky buttons | Flat surfaces, compact headings, one accent |
| Home | Marketing hero for every visitor, little data for returning players | Dashboard from stored games, FEN/PGN quick analysis, separate empty state |
| Analysis | Welcome buttons clipped at 1440x900; 41 px overflow at 320 px; cramped board at 1024 px | Fixed; narrower panel below 1280 px, centred above 1536 px |
| Review | One accuracy figure per side and a class table | Phase accuracy, consistency, critical moments, swings, missed and best moves, advice |
| Import | Player search hidden behind Lichess sign-in, which the API does not require | Search without sign-in, ratings, filters, paging, rate-limit countdown |
| Settings | Three piece sets, six boards, no preview before applying | Preview then apply; speed, sound, motion, engine and shortcut reference |
| Mobile | Drawer navigation, several controls under 44 px | Bottom sheet, safe areas, 44 px targets |
| Ratings | One line mixed Lichess, Chess.com and PGN ratings | Each site kept separate |

## Already good and kept

Legal-move engine, variation tree, Stockfish integration, the documented review method, classification
icons, puzzles, training, opening explorer, offline storage and optional sync.
