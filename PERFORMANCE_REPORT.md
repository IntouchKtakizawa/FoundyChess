# Performance report

Production builds served by `vite preview` on the same machine, cold load in headless Chromium at
1440x900, median of five. Timings are from localhost with no network or CPU throttling, so compare
them with each other only. No Lighthouse run was made.

| Route | First contentful paint | DOM content loaded | Transferred | Requests |
| --- | --- | --- | --- | --- |
| `/` before | 84 ms | 42 ms | 462 KB | 33 |
| `/` after | 76 ms | 40 ms | 310 KB | 21 |
| `/analysis` before | 80 ms | 39 ms | 513 KB | 33 |
| `/analysis` after | 76 ms | 40 ms | 531 KB | 49 |
| `/settings` before | 80 ms | 39 ms | 321 KB | 17 |
| `/settings` after | 76 ms | 39 ms | 359 KB | 69 |

| Chunk (gzip) | Before | After |
| --- | --- | --- |
| Main script | 119.01 KB | 119.85 KB |
| Stylesheet | 19.74 KB | 18.45 KB |
| Analysis page | 12.69 KB | 15.77 KB |
| Import panel | 8.71 KB | 11.40 KB |
| Settings page | 5.42 KB | 7.09 KB |

The extra requests are piece images, one small SVG each. Only the chosen set is downloaded on a
board; Settings loads all sets for its previews. The engine is unchanged.
