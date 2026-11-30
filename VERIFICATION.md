# Verification record — November 30, 2026

## Release scope

This release deepens the existing Play/review flow with independent MultiPV alternatives, a legal interactive continuation explorer, and durable reviewed-match memories. The previous learning-integrity work remains covered: chess.js rules, bundled Stockfish, existing training modes, four themes, four languages, accessibility behavior, local persistence, v1 backup interoperability, and offline/PWA architecture remain in place.

## Environment and build

- Node.js 20 or later is required by `package.json`; dependencies remain pinned in `package-lock.json`.
- TypeScript 5.9.3, Vite 8.3.5, chess.js 1.4.0, Stockfish.js 19.0.1 Lite single-threaded, and Playwright 1.64.1 are installed locally.
- Browser automation ran on Chromium 156.0.8078.4 and WebKit 27.2.
- Production build: strict TypeScript and Vite succeeded; 32 modules transformed; the main JavaScript bundle is 479.94 kB before gzip.
- The final offline package contains 57 assets, including the local engine worker/WASM, piece artwork, manifest, icons, course data, and testable core modules. Stale generated hashed entry bundles were removed before the final build; the observed cache version is `63317a557abd`.

## Final observed checks

The complete `npm run verify` sequence passed in this order: unit tests with production build, static HTTP smoke, then all browser tests.

| Check | Observed result |
|---|---|
| `npm run test:unit` | PASS — 78 passed, 0 failed/skipped |
| `npm run test:static` | PASS — all 57 precached assets, Stockfish WASM, manifest, and icons served beneath `/sample-repository/` |
| `npm run test:e2e` | PASS — 80 passed, 0 failed/skipped: 40 Chromium + 40 WebKit |
| Real MultiPV coaching | PASS in both browsers — three useful candidates returned; rank-specific scores/depths remained separate; candidate switching, SAN stepping, previous/next, and safe return changed the preview board legally |
| Match memory | PASS in both browsers — a completed custom-PGN game analyzed, persisted, reloaded, and reopened with two unique reviewed plies and no new engine worker; stopping and resuming preserved honest partial coverage |
| Offline production reentry | PASS — service worker cached the local engine and artwork; offline reload, board rendering, training, and Stockfish reply worked |
| Keyboard operation | PASS in Chromium and WebKit — navigation, move forms, square selection, promotion, Escape, and focus preservation |
| Localization | PASS in Simplified Chinese, French, and Dutch — all existing views plus dynamic coach-memory counts, review summaries, and SAN controls |
| Learning persistence | PASS — graded Blunder Bank hints and revealed calculation positions survived navigation and reload; assistance remained attached to the attempt |
| Repair and transfer | PASS — duplicate submission protection, unsuccessful first responses, corrected retries, archive/restore, deferral, observed-new transfer, familiar practice, and unestablished novelty |
| Backup compatibility | PASS in unit coverage — legacy v1 state without memories imports cleanly; newest memories win by game ID during merge; tampered FEN, PV/SAN, score, and coverage data are rejected |
| Visual inspection | PASS at 1440 × 1000 and 390 × 844 — real alternative explorer, review summary, critical decisions, and expanded Match memory inspected; no horizontal overflow or page errors observed |
| Workspace check | PASS — `git diff --check` reported no whitespace errors; no commit was created |

## Coach and memory behavior verified

- MultiPV rows retain independent ranks, achieved depth, nodes, typed centipawn/mate scores, and legal UCI PVs. Ordinary opponent searches explicitly reset MultiPV to one.
- The original same-position played-versus-preferred comparison remains the grading basis. Alternatives do not replace its achieved-depth evidence gate.
- Alternative PVs are bounded to eight plies and legally replayed into SAN. Shallow rows are not promoted as established evidence; impossible imported lines and inconsistent score data are rejected.
- Mean accuracy and blunder totals use only comparable entries. Limited-evidence entries remain visible as limited but cannot inflate measured claims.
- Match memories contain their own PGN, game metadata, engine identity, review entries, alternatives, total player moves, and complete/partial coverage. Up to 100 are retained.
- Memory persistence occurs at game finish and during post-game review. Cancellation keeps completed comparisons as partial; resume skips existing plies instead of duplicating them.
- Saved games, memories, and captured Blunder Bank occurrences share game provenance. Reopening a memory restores the review without rerunning Stockfish.

## Existing learning-integrity behavior still verified

- Outcomes distinguish independent, corrected, assisted, revealed, unsuccessful, skipped, unverified, and invalid responses. Illegal input is not treated as a chess misunderstanding.
- Same-session independent success is reinforcement, not proof of retention. Delayed independent recall, corrected completion, and answer exposure remain distinct evidence.
- Position identity uses board, side to move, castling rights, and en passant state while ignoring clock fields. A new exercise ID cannot make an exposed position new.
- “Observed-new” transfer requires no exposure in the observed local history. Incomplete exposure history produces “unestablished,” not a novelty claim.
- Ten playable competencies report current state, peak state, evidence counts, and confidence separately. Delayed failure can regress current state without erasing earlier accomplishments.

## Intentionally not claimed

- A PV is one bounded engine continuation, not a forced prediction, proof of optimal strategy, a complete strategic explanation, or an account of human intention. Terminal or shallow positions may yield fewer than three usable alternatives.
- Review covers the learner’s moves, live or post-game; engine replies are not separately graded. Accuracy remains an estimate, not Lichess game accuracy.
- Match-memory “complete” describes reviewed-move coverage, not engine certainty or mastery. Browser storage can still be evicted; important backups should be exported.
- Competency states and learning fractions are local evidence summaries, not calibrated Elo, diagnoses, learning-science guarantees, or proof of unobserved durable learning.
- Opening content remains a six-line starter repertoire. Calculation exercises are opening-memory sequences, and endgames use practice objectives without tablebase-certified WDL claims.
- Automated WebKit coverage is not a physical iOS/Safari device test. Physical phones, low-memory devices, installed standalone sessions, native installation-prompt acceptance, screen-reader certification, and live GitHub Pages hosting remain unverified.
