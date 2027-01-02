# Solo mobile and Pixy verification

Compared with the First Light build at `e5620e2`. The [mobile checklist and measurement method](docs/MOBILE-PLAY.md) cover the scope and limitations. These numbers are medians from five fresh Chromium profiles per cell, with 4× CPU slowdown. The two builds used their respective touch defaults, including live coaching on the earlier version.

| Browser measurement | Earlier, new player | Pixy, new player | Earlier, 12 saved games | Pixy, 12 saved games |
|---|---:|---:|---:|---:|
| Home view created, ms | 646.8 | 188.4 | 1,404.8 | 600.3 |
| Piece selection handler, ms | 4.1 | 0.2 | 3.8 | 0.1 |
| e4 handler, ms | 22.1 | 10.4 | 20.8 | 9.4 |
| Main thread task time through reply and optional coaching, ms | 161.9 | 96.4 | 1,299.3 | 90.8 |
| New grids for 15 selections | 15 | 0 | 15 | 0 |
| App shell replacements for e4 and reply | 4 | 0 | 4 | 0 |
| Stockfish search requests for that turn | 3 | 1 | 3 | 1 |

The opponent kept its Club search limit. An explicit coach choice can add further searches. Saved games still cost time on the first read. A physical device is needed to assess heat, battery life, perceived motion and comfort.

- 196 unit tests passed. Chromium, WebKit and Firefox each passed 114 browser cases. After the final endgame resume guard, all three phone cases passed on each browser, including the additional drill-preview regression.
- An earlier Firefox run reported an interrupted hero download when skipping a lesson. The updated Today panel keeps the four scenes mounted. Six repeated Firefox runs and the subsequent full suites passed. An offline test also needed to handle a restored board on reload.
- The final production build checked 39 exercises. Static and offline browser checks passed with 66 precached files (6,910,650 uncompressed bytes), down from 111 (7,828,928 bytes). All 24 panoramas and the Stockfish worker remain available. The solo preview returned 404 on the retired tournament route.
- A disposable Chromium profile upgraded from `e5620e2`, with saved games, settings, repairs, active attempts and learning history intact. Both backup modes, export and offline reload passed.

---

# First Light 2 · Six Worlds verification

This release keeps the solo trainer at [Stillpoint](https://ravenseldon.github.io/stillpoint-chess). The standalone art book is a separate [release download](https://github.com/RavenSeldon/stillpoint-chess/releases/tag/first-light-2-six-worlds). Arena stays out of the Pages package.

- A clean build passed 192 unit tests. Static and Pages checks covered all 24 paintings, offline navigation, Stockfish WASM, old caches and retired Arena routes. All 111 trainer files, including the service worker, were byte-identical with and without the Arena source tree.
- Disposable Chromium profiles upgraded from `829f653`, `df4d660` and `2e38db9`. Checks covered saved games and learning data, old and new backups, offline reload and engine startup.
- All 99 browser cases passed in each of Chromium, WebKit and Firefox across runs. The first run passed 296 of 297. Firefox reported an interrupted font request during a fast reload. The follow-up passed 174 of 175, with an interrupted image in a different Firefox case. The tests now check font loading, service worker control and image decoding before the relevant transitions. Both cases passed three times in each engine, 18 of 18, with console errors still treated as failures.
- Keyboard tests exercise board focus after New game and promotion. The separate offline book reproduced byte for byte and passed Chromium and WebKit checks for all 24 images, keyboard navigation and narrow layouts.

These checks use automated browsers, including emulated touch. Physical devices, real screen-reader speech and human comfort still need hands-on review.

---

# Verification record — December 4, 2026

## First Light finishing release

This finishing pass preserves the established chess, curriculum and evidence contracts. It adds the First Light presentation layer, locally bundled Fraunces with a Space Mono reading alternative, five persistent palettes, responsive control refinements, and localized appearance settings. It also fixes Black-opening autoplay when entering from Today or changing lines, with cancellation guards for stale opening timers.

### Final observed checks

| Check | Observed result |
|---|---|
| Clean production build | PASS — strict TypeScript and Vite; main bundle 644.22 kB, 215.63 kB gzip |
| Unit tests | **186/186 passed** |
| Static HTTP smoke | PASS at `/sample-repository/`; Stockfish WASM and manifest icons served |
| Chromium + WebKit regression | **168/168 passed** (84 per browser) |
| Focused course + responsive-copy gate | **42/42 passed** after the lesson-selector layout correction |
| Offline package | **74 precached assets**; deployed cache `2a2d5f3871dd` |
| Real old-version upgrade | PASS — legacy settings/data, old export, old-backup merge, new export/overwrite, cache activation and offline reload |
| Production navigation and layout | PASS — all 10 destinations at 375, 768, 1024 and 1440 px; no page-level horizontal overflow |
| Fresh visual inspection | PASS — Today, Lessons, Settings and Play inspected in settled desktop/mobile frames across Neon Dao and Cosmic Aletheia |
| Sampled contrast | PASS — selected body/muted/accent/primary pairs; lowest observed ratio **8.70:1** |
| Runtime cleanliness | PASS — no browser console errors, page errors or HTTP errors in the final production capture and real upgrade |
| `git diff --check` | PASS |

The upgrade check initially compared the untouched legacy in-browser record against the migrated shape. It was corrected to compare the old build against the old schema, validate the migrated state with the new validator, and explicitly assert the visible `fraunces` default. The final upgrade run passed without weakening the other preservation assertions.

The release deliberately retains the bounded 24-position curriculum and all prior evidentiary limitations. Automated WebKit and responsive tests are not physical-device or screen-reader certification; sampled contrast is not a complete accessibility audit. Existing non-fatal Vite CSS/chunk-size and Playwright color-environment warnings remain.

---

# Verification record — November 30, 2026

## Release scope

This corrective release preserves the existing local-first architecture while tightening learning-evidence integrity, opponent-first cancellable background coaching, active-interaction preservation, a narrowly verified absolute-pin instructional slice, and matching Chinese, French, and Dutch localization. Existing chess rules, bundled Stockfish, training modes, themes, persistence, reviewed-match memories, and offline/PWA architecture remain in place. The proposed future curriculum is outside this release.

## Environment and build

- Node.js 20 or later is required by `package.json`; dependencies remain pinned in `package-lock.json`.
- TypeScript 5.9.3, Vite 8.3.5, chess.js 1.4.0, Stockfish.js 19.0.1 Lite single-threaded, and Playwright 1.64.1 are installed locally.
- Browser automation ran on Chromium 156.0.8078.4 and WebKit 27.2; both versions were queried directly after the final run.
- Production build: strict TypeScript and Vite succeeded; 32 modules transformed; the main JavaScript bundle is 490.82 kB before gzip and 167.32 kB after gzip.
- The final offline package contains 57 assets, including the local engine worker/WASM, piece artwork, manifest, icons, course data, and testable core modules. The prior hashed entry bundle was removed before the final complete verification run; the observed cache version is `920e60f8ec3a`.

## Final observed checks

The complete clean-package `npm run verify` sequence passed in this order: unit tests with production build, static HTTP smoke, then all browser tests.

| Check | Observed result |
|---|---|
| `npm run test:unit` | PASS — 86 passed, 0 failed/skipped |
| `npm run test:static` | PASS — all 57 precached assets, Stockfish WASM, manifest, and icons served beneath `/sample-repository/` |
| `npm run test:e2e` | PASS — 92 passed, 0 failed/skipped: 46 Chromium + 46 WebKit |
| Decision Explorer freeze gate | PASS in both browsers — while the following move’s coaching was delayed, an earlier `e4` review was opened at Alternative 2, Step 2; completion added the new `a3` review without changing the selected review, continuation, historical board, or return-to-game position |
| Obsolete opponent replies | PASS in both browsers — delayed opponent responses released after takeback, new game, and custom-position import produced no coaching search, review entry, or captured blunder; the imported board remained usable |
| Active coaching interactions | PASS in both browsers — feedback-only updates preserved partial SAN, selected square, drag source, and board DOM through analysis completion; the pending `g2–g4` drag then completed legally |
| Document visibility | PASS in both browsers — hiding the document removed obsolete coaching progress from the displayed interface; releasing the delayed result did not complete cancelled analysis |
| Invalid SAN during coaching | PASS in both browsers — malformed input was announced, game history stayed unchanged, and coaching remained active; a subsequent legal move still cancelled it |
| Opponent-first live coaching | PASS in both browsers — the opponent search preceded coaching; a new legal move cancelled obsolete analysis and reached four move chips while coaching had been active |
| Real MultiPV coaching | PASS in both browsers — three useful candidates returned; rank-specific scores/depths remained separate; candidate switching, SAN stepping, previous/next, and safe return changed the preview board legally |
| Match memory | PASS in both browsers — a completed custom-PGN game analyzed, persisted, reloaded, and reopened with two unique reviewed plies and no new engine worker; stopping and resuming preserved honest partial coverage |
| Offline production reentry | PASS — service worker cached the local engine and artwork; offline reload, board rendering, training, and Stockfish reply worked |
| Keyboard operation | PASS in Chromium and WebKit — navigation, move forms, square selection, promotion, Escape, and focus preservation |
| Localization | PASS in Simplified Chinese, French, and Dutch — existing views plus dynamic coach progress, absolute-pin activity labels, and motif-credit limitations |
| Learning persistence | PASS — graded Blunder Bank hints and revealed calculation positions survived navigation and reload; assistance remained attached to the attempt |
| Repair and transfer | PASS — duplicate submission protection, unsuccessful first responses, corrected retries, archive/restore, deferral, observed-new transfer, familiar practice, and unestablished novelty |
| Backup compatibility | PASS in unit coverage — legacy v1 state without memories imports cleanly; newest memories win by game ID during merge; tampered FEN, PV/SAN, score, and coverage data are rejected |
| Visual inspection | PASS at 1440 × 1000 in production Chromium and WebKit — the preserved `e4` exploration was captured and inspected at Alternative 2, Step 2 of 8 with the completed `a3` review present; no horizontal overflow, page errors, or failed requests observed. Mobile viewport regressions also passed in the complete suite |

The required freeze-gate regression and both optional interaction checks passed. No new substantive correctness defect was found; this implementation cycle is frozen as the known-good release checkpoint for the next educational development phase.

No commit, publication, or deployment was created.

## Learning-integrity behavior verified

- Targeted personal-blunder recommendations exclude archived records and records whose deferral is still active. Generic tactics recommendations do not claim to target an excluded record.
- Blunder-pattern persistence uses the shared tactic-pattern taxonomy, so a validated `pin` record is not rejected by a separate storage allowlist. Pin blunders and their game provenance survive backup validation round trips.
- Legacy successful binary events without an explicit outcome remain `unverified`; legacy `#assisted` keys remain assisted, and legacy unsuccessful binary events remain unsuccessful. Explicitly recorded outcomes remain distinct.
- Legacy SRS and solved counters reconcile against all corresponding recorded attempts. Genuine residual aggregate activity contributes only capped, half-weight, low-value context to the general readiness heuristic. It never enters competency attempts or competency confidence, independent recall, delayed retention, or transfer counts, and cannot recreate verified readiness or independent success.
- Tactical independent, retained, transferred, integrated, and aggregate observed-new transfer credit requires `demonstratedPattern` to match the target motif. Engine equivalence can establish a successful decision without being mislabeled as motif-recognition evidence.
- Outcomes distinguish independent, corrected, assisted, revealed, unsuccessful, skipped, unverified, and invalid responses. Illegal input is not treated as a chess misunderstanding.
- Same-session independent success is reinforcement, not proof of retention. Delayed independent recall, corrected completion, and answer exposure remain distinct evidence.
- Position identity uses board, side to move, castling rights, and en passant state while ignoring clock fields. A new exercise ID cannot make an exposed position new.
- “Observed-new” transfer requires no exposure in the observed local history. Incomplete exposure history produces “unestablished,” not a novelty claim.
- Eleven playable competencies report current state, peak state, evidence counts, and confidence separately. Delayed failure can regress current state without erasing earlier accomplishments.

## Absolute-pin instructional slice verified

- The transfer library contains eight authored positions across four recognized families: mate in one, loose material, forks, and absolute pins.
- Both pin positions are parser-legal and historically reachable through their declared ordinary opening sequences; unit tests replay those sources and verify the declared best moves.
- Detection is deliberately narrow: it compares absolute king pins before and after the move and counts only a newly established pin by the moved bishop, rook, or queen. Maintained pins and obstructed rays do not count, and file/rank bounds prevent board-edge wrapping. This is not a general pin classifier.
- The `tactics.pin` competency, transfer lessons, success descriptions, and localized feedback avoid claiming motif credit when only engine equivalence was demonstrated.

## Coach and memory behavior verified

- The live sequence is player move, terminal check, awaited opponent reply, then optional coaching. Background coaching does not block the learner’s next legal move.
- Before coaching starts, the original game identity, revision, exact history length, played-ply UCI, and original position must still match. Takeback, new game, custom import, navigation, document hiding, and game finish invalidate obsolete work.
- Invalid SAN is checked on a cloned position before coaching is cancelled. Only a subsequent legal move invalidates useful background analysis.
- Coaching start and completion update only the Play feedback region. They do not reconstruct the board or pending-move controls, preserving partial SAN, square selection, active drag state, and board DOM identity.
- Decision Explorer selection is keyed by stable review ply rather than array position. Coaching auto-selects the newly graded review only when no valid historical exploration is active; the selected alternative, continuation step, historical board, and return-to-game path otherwise remain unchanged.
- Document hiding clears coaching state and refreshes only the feedback region, so obsolete progress is removed from the displayed interface without reconstructing the board.
- Custom-position import clears stale opponent-thinking state; delayed replies from the replaced game cannot coach the imported position.
- MultiPV rows retain independent ranks, achieved depth, nodes, typed centipawn/mate scores, and legal UCI PVs. Ordinary opponent searches explicitly reset MultiPV to one.
- The original same-position played-versus-preferred comparison remains the grading basis. Alternatives do not replace its achieved-depth evidence gate.
- Mean accuracy and blunder totals use only comparable entries. Limited-evidence entries remain visible as limited but cannot inflate measured claims.
- Match memories contain their own PGN, game metadata, engine identity, review entries, alternatives, total player moves, and complete/partial coverage. Up to 100 are retained.
- Memory persistence occurs at game finish and during post-game review. Cancellation keeps completed comparisons as partial; resume skips existing plies instead of duplicating them.
- Saved games, memories, and captured Blunder Bank occurrences share game provenance. Reopening a memory restores the review without rerunning Stockfish.

## Intentionally not claimed

- Browser lifecycle tests establish ordering, stale-response rejection, and interaction preservation, not a physical-device latency benchmark or low-memory performance profile.
- Aggregate scores and competency states are local evidence summaries, not calibrated Elo, diagnoses, mastery claims, learning-science guarantees, proof of teaching efficacy, or proof of unobserved durable learning.
- A PV is one bounded engine continuation, not a forced prediction, proof of optimal strategy, a complete strategic explanation, or an account of human intention.
- Review covers the learner’s moves, live or post-game; engine replies are not separately graded. Accuracy remains an estimate, not Lichess game accuracy.
- Match-memory “complete” describes reviewed-move coverage, not engine certainty or mastery. Browser storage can still be evicted; important backups should be exported.
- Opening content remains a six-line starter repertoire. Calculation exercises are opening-memory sequences, and endgames use practice objectives without tablebase-certified WDL claims.
- Automated WebKit coverage is not a physical iOS/Safari device test. Physical phones, low-memory devices, installed standalone sessions, native installation-prompt acceptance, screen-reader certification, and live GitHub Pages hosting remain unverified.
