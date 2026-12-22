# FoundyChess UI overhaul

**22 December 2026 · design/tempo · Unreleased · base 217f923**

Implemented locally. Release verification is incomplete. No push or deployment was made. The GitHub HEAD matched the local source used to create this independent checkout.

## Audit and changes

The React application uses 11 lazy routes in a shared shell, local IndexedDB collections, optional Firebase sync and a browser Stockfish worker. The audit covered the route registry, page composition, shared controls, styles and relevant interaction logic. Visual review of every state was unavailable.

| Area | Initial issue | Change |
| --- | --- | --- |
| Home | A banner and three cards repeated actions before the playable board | Put a live practice board alongside primary actions and a short training list. Grouped returning-player metrics and next steps. |
| Shell | Coloured tiles competed with active navigation. Nested drills needed clearer location cues. | Compact rail, orange selection mark, collapsible sections, mobile tab indicator and modal drawer |
| Play, analysis, puzzles and training | Nested board frames and narrow control rows competed with the position | Shared square frame, responsive dock, move sheet headers, turn indicators, engine controls and puzzle feedback |
| Imports and settings | Large source cards and a long settings page made switching cumbersome | Keyboard-operated source tabs, denser forms and a mobile section index |
| Games, profile and reports | Repeated boxed counters, crowded filters and an unsafe chart index after filtering | Divided summaries, live result count, wrapping toolbars, bounded chart selection and responsive axis ticks |
| Openings | Search results could obscure the board without a keyboard dismissal path | Arrow navigation, Escape, focus return, bounded menu height and board shortcut metadata |
| Shared feedback | Deep button shadows and large hover motion competed with status feedback | Flatter controls, clearer focus, semantic notices, safer toast placement and shorter stagger delays |

Routing, engine algorithms, game rules, account services, persistence schema and dependencies were left intact. No production data was added. The package stays at 0.1.0 under the existing Unreleased convention. See docs/DESIGN.md for token ownership, responsive thresholds and motion guidance.

## Verification

| Check | Result |
| --- | --- |
| npm test | 249 passed in 25 files, including existing Stockfish integration tests |
| New route coverage | All 11 primary destinations mounted through React Router in jsdom. Imported a PGN into fake IndexedDB, opened analysis, filtered the library and verified the report and returning dashboard. |
| Accessibility | Keyboard tests cover navigation, source tabs and opening selection. The palette test checks 164 foreground/background pairs at 4.5 to 1 or better. It caught a faint light-theme label during development. This is partial coverage of WCAG AA. |
| npm run lint, typecheck, build and check:secrets | Passed |
| Vite and Playwright | Blocked before browser tests. Local listeners on 5173 and 4179 returned EPERM. Standalone Chromium, Firefox and WebKit launches also failed. No screenshot comparisons, rendered viewport checks or browser axe results are available. The existing docs/review.png has no confirmed baseline revision. |
| Firestore rules | The package registry was unavailable. Retried using cached Firebase CLI 15.40.0 and Java 21. Emulator port 8787 and supporting listeners returned EPERM. |
| Live services | The endgame check could not resolve tablebase.lichess.org. Google authentication, cross-device sync, live imports and external APIs remain unverified. |

## Production asset impact

Same checkout, dependencies and Vite configuration, gzip kB reported by the build. These are selected assets, not total page weight or runtime timings.

| Asset | Before | After |
| --- | ---: | ---: |
| CSS | 19.74 | 21.74 |
| Entry JS | 119.01 | 118.83 |
| Overview JS | 7.51 | 7.15 |

## Assessment

Provisional engineering judgments out of 100. Each area reserves 20 points for direct browser or user verification. The remaining 80 reflect implementation coverage and available automated evidence. These are not Lighthouse scores or a release certification.

| Area | Score | Evidence and gap |
| --- | ---: | --- |
| Visual quality | 60 | Board-first composition and restrained elevation. Final spacing, type rendering and balance unseen. |
| Consistency | 73 | Shared palette, controls and board frame. Local Tailwind size overrides remain. |
| User experience | 76 | Primary route and full PGN workflow passed. Live sign-in and network recovery untested. |
| Animation | 62 | Transform and opacity transitions with reduced motion handling. No frame or interruption measurements. |
| Responsiveness | 65 | Viewport and container layout rules, wrapping filters and a mobile drawer. Actual clipping and touch unverified. |
| Accessibility | 74 | Keyboard, status and contrast tests pass. Native dialog behavior, screen readers and rendered contrast still need review. |
| Performance | 72 | No added packages, slightly smaller JS and 2 kB more compressed CSS. No device profiling. |
| Maintainability | 76 | Separate style responsibilities and regression tests. Some feature-specific overrides still depend on DOM structure. |

## Next verification

1. Run Playwright and axe in a browser-capable environment on the base and candidate. Capture both themes at phone, tablet and desktop widths with identical states. Inspect the compact sidebar, long names, modal focus return, promotion picker and board touch gestures.
2. Run the Firestore rules suite and test sign-in, sync conflicts, remote imports and reload persistence with a test account.
3. Profile chart interactions on a large library and animation frame pacing on a lower-power phone. Replace the historical screenshot once validated.

## Changed files

- CHANGELOG.md
- README.md
- UI_OVERHAUL_REPORT.md
- docs/DESIGN.md
- docs/FORGE_HISTORY.md
- src/components/analysis/EnginePanel.tsx
- src/components/analysis/EvalBar.tsx
- src/components/analysis/MoveSheet.tsx
- src/components/analysis/ReviewPanel.tsx
- src/components/analysis/Welcome.tsx
- src/components/board/BoardControls.tsx
- src/components/board/BoardFrame.tsx
- src/components/board/ChessBoard.tsx
- src/components/board/MoveInput.tsx
- src/components/board/PlayerStrip.tsx
- src/components/board/PuzzleBoard.tsx
- src/components/board/SlimHeader.tsx
- src/components/games/GameCard.tsx
- src/components/home/FormCards.tsx
- src/components/home/GuestSteps.tsx
- src/components/home/HomeHero.tsx
- src/components/home/TrainNext.tsx
- src/components/imports/ImportPanel.tsx
- src/components/imports/SourcePicker.tsx
- src/components/layout/AppShell.tsx
- src/components/layout/Logo.tsx
- src/components/openings/OpeningSearch.tsx
- src/components/reports/FilterBar.tsx
- src/components/reports/ReportHero.tsx
- src/components/reports/TrendChart.tsx
- src/components/training/Layout.tsx
- src/components/ui/index.tsx
- src/contexts/ToastContext.tsx
- src/main.tsx
- src/pages/AnalysisPage.tsx
- src/pages/LibraryPage.tsx
- src/pages/OpeningsPage.tsx
- src/pages/OverviewPage.tsx
- src/pages/PlayPage.tsx
- src/pages/ProfilePage.tsx
- src/pages/SettingsPage.tsx
- src/styles/controls.css
- src/styles/index.css
- src/styles/play.css
- src/styles/shell.css
- src/styles/workspace.css
- tests/integration/routes.test.tsx
- tests/unit/palette.test.ts
- tests/unit/shell.test.tsx
- tests/unit/tempoControls.test.tsx
- tests/unit/workspace.test.tsx
