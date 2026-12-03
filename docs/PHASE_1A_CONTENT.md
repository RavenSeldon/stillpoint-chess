# Phase 1A — Corrected curriculum, contracts and verification

Status: **implemented and verified at the Phase 1A content gate**. This package does not implement the Phase 1B lesson state machine, lesson presentation, session advancement or attempt-recovery semantics.

> Phase 1B correction note: `transfer-fork-1` is now content version 2, its declared exchange is `e5 Nxe5 Nxe5 Bxe5`, and declared-line material claims use `material-after-declared-reply`. Capture prompts and recapture validation were also tightened. The counts and command results below remain the historical Phase 1A record; current verification is documented in `docs/PHASE_1B_STATE_MACHINE.md`.

Implementation sources:

- `src/data/curriculum.ts` — canonical records, response contracts, family/pool/context metadata and coverage matrix.
- `src/core/learning/content-validation.ts` — legality, geometry, material, metadata, pool and coverage validation.
- `src/core/srs/keys.ts` — legacy opening keys, namespaced lesson keys and opening-only readers.
- `tests/unit/curriculum.test.mjs` and `tests/unit/srs-keys.test.mjs` — positive and negative fixtures.
- `scripts/review-curriculum.mjs` — bounded, author-time Stockfish review; never required at runtime.
- `artifacts/phase1a-content-validation.json` and `artifacts/phase1a-stockfish-review.json` — actual results.

## 1. Inherited royal-fork correction

The canonical Foundation ID `transfer-fork-2` is preserved and its curriculum content version is now **2**. Its exercise is `fork-royal-contrast` in the teaching pool, not a positive application.

The verified sequence is:

```text
Nc7+ Qxc7
final FEN: r1b1k2r/ppqp1ppp/2n5/4p3/4P3/8/PPPP1PPP/R1BQKBNR w KQkq - 0 2
material delta for White: -3
```

`Nc7+` still has rule-verified fork geometry. The inherited statement that the rook must be lost is false. The English, Chinese, French and Dutch Foundation copy now says that Black can play `Qxc7`; `validateContent()` still returns the original **32** content items. Existing attempt keys and raw outcomes are not rewritten.

A separate canonical position, `fork-royal-apply`, supports only this declared conversion:

```text
Nc7+ Ke7 Nxa8
final FEN: N1b4r/pp1pkppp/2n5/4p3/4P3/8/PPPP1PPP/R1BQKBNR b KQ - 0 2
material delta for White: +5
```

This proves the rook capture **along the declared king escape**. It does not prove that `Ke7` is forced or that `Nc7+` is globally best. Both royal-fork positions share the honest authored family `fork-nc7-e8-a8`.

## 2. Contract model

Each record contains a stable canonical ID, positive content version, exact position identity, authored family, exercise/objective/review-item IDs, pool, allowed presentation contexts, competencies, provenance, response contract and separate verification fields.

`positionIdentity(fen)` retains board, side to move, castling and en passant; clock fields do not affect identity. Six Foundation positions are canonical references derived from `transferPuzzles`, not duplicated records: `transfer-hang-1`, `transfer-hang-2`, `transfer-fork-1`, `transfer-fork-2`, `transfer-pin-1`, `transfer-pin-2`.

### 2.1 Evidence categories

- **Geometric recognition:** the submitted move demonstrates the target rule-supported fork, absolute pin or loose-material geometry.
- **Tactical discrimination:** the learner judges the displayed capture under the declared recapture sequence.
- **Tactical decision-making:** overall move merit requires separate evidence. Phase 1A does not infer it from geometry, a forcing reply or a material sequence.

`candidate-decision`, `immediate-material`, `material-after-declared-reply` and `relative-pin-contrast` are distinct claim types. `relative-pin-contrast` remains outside absolute-pin geometry credit. `soundness` is separately `rules-refuted` or `not-assessed` in this inventory; no record is promoted to `stockfish-supported` merely because a bounded search was run.

### 2.2 Move responses

A move contract names the task, accepted target move, optional target pattern, optional authored reflection continuation, verified alternatives, narrow-task misses and unresolved responses.

- A legal move demonstrating another supported geometry can be recorded as that observation.
- Only the target geometry receives target-competency evidence.
- A legal move without supported geometry means only that this narrow objective was not completed; it is not automatically a chess misunderstanding.
- Insufficiently understood responses remain `unverified`.
- Authored replies are reflection material, not automatic soundness proofs.

In `assess-pin-new`, `Bb5` receives target-pin credit. `Bxb7` is explicitly legal and rule-verified as `hanging-piece`; it receives alternative loose-material observation credit, not target-pin credit. No generalized semantic reasoning engine was added.

### 2.3 Capture-choice responses

All six capture assessments use the same choice format: judge whether the **displayed candidate capture** gains material immediately or after the **declared reply**. They do not ask whether another tactic exists elsewhere and do not measure uncued move generation.

The material delta is computed from the board for the initial mover, using pawn 1, knight/bishop 3, rook 5 and queen 9. In particular:

| Position | Declared sequence | Actual delta | Narrow conclusion |
|---|---|---:|---|
| `assess-loose-new` | `Qxb4` | +3 | Immediate gain |
| `assess-defended-new` | `Qxb4 cxb4` | −6 | No immediate gain; not an equal trade |
| `assess-loose-new-2` | `Qxa3` | +5 | Immediate gain |
| `assess-defended-new-2` | `Qxa3 bxa3` | −4 | No immediate gain; not an equal trade |
| `assess-capture-loose-3` | `Bxg5` | +3 | Immediate gain |
| `assess-capture-defended-3` | `Bxg5 fxg5` | 0 | No immediate gain |

## 3. Exact family and pool manifest

Context sets:

- **T** — `guided`, `familiar-mixed`, `open-exploration`.
- **C** — `motif-cued`, `contextually-cued`, `familiar-mixed`, `open-exploration`.
- **H** — `contextually-cued`, `neutral-mixed`, `familiar-mixed`.

Exact identities below omit only halfmove/fullmove clocks. All new positions are composed for Stillpoint except `pin-relative-contrast`, whose provenance is the authored Queen's Gambit sequence `d4 d5 c4 e6 Nc3 Nf6 Bg5`; the six Foundation references retain their source IDs. Redistribution metadata is `project-authored` throughout.

### 3.1 Teaching — 8 positions

| Canonical ID · version | Exercise / objective | Family | Exact position identity | Accepted response / claim | Context |
|---|---|---|---|---|---|
| `transfer-hang-1` · 1 | `ad-demo` / `objective.ad.observe-loose` | `capture-nxd4-e6` | `r1bqkb1r/pppp1ppp/4p3/8/3nP3/5N2/PPPP1PPP/RNBQKB1R w KQkq -` | `Nxd4`; immediate +3 | T |
| `ad-defended-contrast` · 1 | `ad-defended-contrast` / `objective.ad.defended-contrast` | `capture-nxd4-e6` | `r1bqkb1r/pppp1ppp/8/4p3/3nP3/5N2/PPPP1PPP/RNBQKB1R w KQkq -` | `Nxd4 exd4`; no gain, 0 | T |
| `transfer-fork-1` · 2 | `fork-demo` / `objective.fork.pawn-geometry` | `fork-e5-d6-f6` | `r1bqk2r/pp2pppp/2nb1n2/2p5/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq -` | `e5`; fork geometry | T |
| `fork-unsound` · 1 | `fork-unsound` / `objective.fork.consequence-refutation` | `fork-nf6-d7-h5` | `8/3r2k1/8/7q/4N3/8/5PPP/6K1 w - -` | `Nf6 Qd1#`; geometry, mate refutation | T |
| `transfer-fork-2` · 2 | `fork-royal-contrast` / `objective.fork.royal-capture-contrast` | `fork-nc7-e8-a8` | `r1bqk2r/pp1p1ppp/2n5/1N2p3/4P3/8/PPPP1PPP/R1BQKBNR w KQkq -` | `Nc7+ Qxc7`; geometry, no forced rook loss | T |
| `transfer-pin-1` · 1 | `pin-demo` / `objective.pin.absolute-geometry` | `pin-b5-c6-e8` | `r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq -` | `Bb5`; absolute-pin geometry | T |
| `pin-relative-contrast` · 1 | `pin-relative-contrast` / `objective.pin.relative-contrast` | `pin-g5-f6-d8` | `rnbqkb1r/ppp2ppp/4pn2/3p2B1/2PP4/2N5/PP2PPPP/R2QKBNR b KQkq -` | `Nh5`; legal relative-pin contrast | T |
| `pin-unsound` · 1 | `pin-unsound` / `objective.pin.consequence-refutation` | `pin-b5-c6-e8` | `4k3/8/B1n5/7q/2P5/8/5PPP/6K1 w - -` | `Bb5 Qd1#`; geometry, mate refutation | T |

### 3.2 Independent application — 3 positions

| Canonical ID · version | Exercise / objective | Family | Exact position identity | Accepted response / claim | Context |
|---|---|---|---|---|---|
| `transfer-hang-2` · 1 | `ad-apply` / `objective.ad.independent-application` | `capture-qxc4-bishop` | `r1bqk2r/pp1p1ppp/2n5/4p3/2b1P3/2N2N2/PPP1QPPP/R1B1KB1R w KQkq -` | `Qxc4`; immediate +3 | C |
| `fork-royal-apply` · 1 | `fork-royal-apply` / `objective.fork.royal-application` | `fork-nc7-e8-a8` | `r1b1k2r/pp1p1ppp/2n5/1N2p3/4P3/8/PPPP1PPP/R1BQKBNR w KQkq -` | `Nc7+ Ke7 Nxa8`; +5 on declared line | C |
| `transfer-pin-2` · 1 | `pin-apply` / `objective.pin.independent-application` | `pin-b4-c3-e1` | `rnbqkb1r/pppp1ppp/4pn2/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq -` | `Bb4`; absolute-pin geometry | C |

### 3.3 Held-out assessment — 13 positions

| Canonical ID · version | Exercise / objective | Family | Exact position identity | Accepted response / claim | Context |
|---|---|---|---|---|---|
| `assess-loose-new` · 1 | `assess-loose-new` / `objective.safety.capture-qxb4` | `capture-qxb4-c5` | `6k1/8/8/8/Qb6/8/8/6K1 w - -` | `Qxb4`; immediate +3 | H |
| `assess-defended-new` · 1 | `assess-defended-new` / `objective.safety.defended-qxb4` | `capture-qxb4-c5` | `6k1/8/8/2p5/Qb6/8/8/6K1 w - -` | `Qxb4 cxb4`; no gain, −6 | H |
| `assess-loose-new-2` · 1 | `assess-loose-new-2` / `objective.safety.capture-qxa3` | `capture-qxa3-b4` | `6k1/8/8/8/8/r7/8/Q5K1 w - -` | `Qxa3`; immediate +5 | H |
| `assess-defended-new-2` · 1 | `assess-defended-new-2` / `objective.safety.defended-qxa3` | `capture-qxa3-b4` | `6k1/8/8/8/1p6/r7/8/Q5K1 w - -` | `Qxa3 bxa3`; no gain, −4 | H |
| `assess-capture-loose-3` · 1 | `assess-capture-loose-3` / `objective.safety.capture-bxg5` | `capture-bxg5-f6` | `6k1/8/8/6n1/8/8/8/2B3K1 w - -` | `Bxg5`; immediate +3 | H |
| `assess-capture-defended-3` · 1 | `assess-capture-defended-3` / `objective.safety.defended-bxg5` | `capture-bxg5-f6` | `6k1/8/5p2/6n1/8/8/8/2B3K1 w - -` | `Bxg5 fxg5`; no gain, 0 | H |
| `assess-fork-new` · 1 | `assess-fork-new` / `objective.fork.neutral-nf5` | `fork-nf5-e7-h6` | `6k1/4r3/7q/8/3NP3/8/8/6K1 w - -` | `Nf5`; fork; `Qg5+` reflection | H |
| `assess-fork-new-2` · 1 | `assess-fork-new-2` / `objective.fork.neutral-be4` | `fork-be4-a8-h7` | `r5k1/7q/8/8/8/5P2/2B5/6K1 w - -` | `Be4`; fork; `Qg7+` reflection | H |
| `assess-fork-reserve-3` · 1 | `assess-fork-reserve-3` / `objective.fork.neutral-re1` | `fork-re1-e7-h1` | `6k1/4q3/8/8/8/8/6K1/R6r w - -` | `Re1`; fork; `Rxe1` reflection | H |
| `assess-pin-new` · 1 | `assess-pin-new` / `objective.pin.neutral-bb5` | `pin-b5-c6-e8` | `4k3/1p6/B1n5/8/8/8/5PPP/6K1 w - -` | `Bb5`; pin; `Bxb7` alternative loose material | H |
| `assess-pin-new-2` · 1 | `assess-pin-new-2` / `objective.pin.neutral-ra1` | `pin-a1-a7-a8` | `k7/n7/8/8/8/8/4K3/7R w - -` | `Ra1`; absolute-pin geometry | H |
| `assess-pin-reserve-3` · 1 | `assess-pin-reserve-3` / `objective.pin.neutral-bd5` | `pin-d5-f7-g8` | `6k1/5n2/8/8/4B3/8/8/6K1 w - -` | `Bd5`; absolute-pin geometry | H |
| `assess-pin-reserve-4` · 1 | `assess-pin-reserve-4` / `objective.pin.neutral-qf6` | `pin-f6-g7-h8` | `7k/6n1/6Q1/8/8/8/8/6K1 w - -` | `Qf6`; absolute-pin geometry | H |

Structural siblings deliberately share families. `pin-demo`, `pin-unsound` and `assess-pin-new` are the same `pin-b5-c6-e8` family. Mirroring or rotating the edge-rook pin does not create a new conceptual family; `assess-pin-new-2` and any future mirror must remain one authored family. Manual metadata is sufficient here; no general position-similarity detector is claimed.

## 4. Cue and novelty policy

| Presentation | Meaning | Evidence consequence |
|---|---|---|
| `guided` | Instruction with concept and steps visible | Teaching evidence, not uncued transfer |
| `motif-cued` | The target motif is named | Motif-cued application only |
| `contextually-cued` | A neutral title follows same-motif teaching, repair or a revealing recommendation | Contextually cued; not uncued transfer |
| `neutral-mixed` | General mixed recommendation/pool with no same-competency lead-in | Eligible for uncued transfer when other conditions hold |
| `familiar-mixed` | Mixed practice with known exposure | Practice/review, not observed-new transfer |
| `open-exploration` | Learner freely inspects teaching/application content | Exploration, not assessment |

A neutral title alone never removes context. The presentation context, pool, content version and novelty must be frozen when Phase 1B presents an attempt. Held-out content cannot enter guided or open-exploration presentation without losing assessment eligibility.

Exact-position novelty and authored-family novelty remain separate:

- Position-new + family-familiar may be recorded as **position transfer**, but does not satisfy different-family transfer.
- Position-new + different authored family can satisfy family transfer only with independent, `neutral-mixed`, observed-new evidence.
- Missing exposure history means `unestablished`, not new.
- A failed, assisted, skipped or abandoned presented position remains exposed; later improvement is real learning but cannot regain observed-new status.
- Capture-choice success claims uncued **discrimination only**, not uncued move generation.

## 5. Competency coverage and frozen evidence semantics

Minimum evidence:

- **Independent:** independent evidence at two distinct positions.
- **Retained:** independent delayed evidence at two distinct review items.
- **Transferred:** the independent requirement plus two independent, neutral-mixed, observed-new successes from different eligible authored families.
- Retention and transfer are independent dimensions; neither requires a fixed order, and Transferred does not first require Retained.

| Competency | Teaching | Application | Distinct delayed items | Mixed assessments | Different-family transfer supply |
|---|---|---|---|---|---|
| `tactics.safety-counting` | `ad-demo`, `ad-defended-contrast` | `ad-apply` | 9: all three plus `assess-loose-new`, `assess-defended-new`, `assess-loose-new-2`, `assess-defended-new-2`, `assess-capture-loose-3`, `assess-capture-defended-3` | 6 positions | 3 families |
| `tactics.loose-material` | `ad-demo` | `ad-apply` | 5 | 3 positive positions | 3 families |
| `tactics.fork` | `fork-demo`, `fork-unsound`, `fork-royal-contrast` | `fork-royal-apply` | 7 | 3 positions | 3 families |
| `tactics.pin` | `pin-demo`, `pin-relative-contrast`, `pin-unsound` | `pin-apply` | 8 | 4 positions | 3 positions/families after excluding taught `pin-b5-c6-e8` |

Every competency retains at least two eligible transfer families after any one eligible family becomes unavailable. Two families would emit a review-required warning because no reserve remains; fewer than two is blocking. This is a supply check, not a learner score.

Delayed failure weakens current retention but does not delete historical peak evidence or prior transfer observations. Explicit legacy `independent` outcomes remain valid; missing cue, family or content-version metadata is unknown only for claims needing those dimensions. Limited or contradictory observations must reduce confidence rather than be hidden. Exact current/peak projection and confidence formulas belong to Phase 1D.

When observed-new content is exhausted, stronger states remain **unestablished because evidence is unavailable**, not because the learner is weak. Failed or assisted items can be reviewed honestly, but novelty cannot be recycled and independence thresholds cannot be lowered.

## 6. Validator behavior

`validateCurriculum()` returns `{ errors, warnings, notes, checkedPositions, checkedExercises }`.

**Blocking errors** cover invalid FEN/continuations, incorrect target or alternative geometry, material claims contradicted by the declared sequence, duplicate canonical/exercise/objective IDs, exact-position and cross-pool duplication, canonical-reference drift, invalid provenance/metadata, pool/context conflicts, unsupported mate refutations and inadequate minimum coverage.

**Review-required warnings** cover a competency that meets two transfer families but has no reserve. **Notes** preserve intentional narrow claims and verified alternative observations. `soundness: not-assessed` is not silently strengthened.

Positive fixtures verify all 24 positions, the six canonical Foundation references, both royal-fork sequences, `Bxb7`, structural siblings, exact material deltas and family-removal reachability. Negative fixtures verify rejection of:

1. false declared-reply material explanation (`Nc7+ Qxc7` produces −3, not +5);
2. illegal authored continuation;
3. incorrect declared geometry;
4. accidental exact-position duplication across pools;
5. contradictory objective/material metadata;
6. missing reserve warning and below-minimum blocking shortage.

Actual authored result: **24 positions, 24 exercises, 0 errors, 0 warnings, 19 notes**. The notes comprise intentional narrow-claim records and the explicit `Bxb7` alternative.

## 7. Scheduler isolation

Legacy opening IDs remain bare keys such as `italian`. Lesson items use `lesson:[a-z0-9-]{1,40}` through `lessonSrsKey()`. No second scheduler was introduced.

Opening-only readers now filter `openingSrsEntries()` in:

- opening readiness aggregation;
- due-opening recommendation selection;
- opening competency due state;
- Today and Learning Path due-line counts;
- Settings trained-line counts.

Opening dojo reads/writes still use their existing bare IDs. Backup validation accepts both key forms and rejects malformed namespaced keys; merge keeps keys and values unchanged. Focused tests prove that a due lesson cannot become an opening recommendation, inflate opening readiness or mark opening competency due. Old/new backup fixtures merge without rewriting keys. Full lesson presentation, active-attempt recovery and duplicate-finalization behavior remain Phase 1B, not claims of this package.

## 8. Bounded Stockfish author review

Command:

```sh
node scripts/review-curriculum.mjs 12
```

Actual engine: **Stockfish 19 Lite WASM**, npm package `stockfish@19.0.1`, `lite-single`, depth **12**, MultiPV **3**. Scores below are typed centipawn scores from the root side-to-move perspective. Each authored move also received a separate fixed-root `searchmoves` review. Full PVs and per-line nodes are in `artifacts/phase1a-stockfish-review.json`.

| Position | Root best; score; nodes | Authored fixed-root score; nodes | Relevant authored/PV observation |
|---|---|---|---|
| `transfer-fork-2` | `b3`; +1011; 23,929 | +747; 932 | `Nc7+ Qxc7` appears directly in the PV |
| `fork-royal-apply` | `b3`; +2445; 26,985 | +2271; 1,220 | PV begins `Nc7+ Kd8 Nxa8`; authored `Ke7 Nxa8` also replays legally |
| `assess-fork-new` | `Nf5`; −761; 20,453 | −749; 1,837 | Fixed-root PV begins `Nf5 Qg5+` |
| `assess-fork-new-2` | `Bxh7+`; −503; 10,618 | −890; 2,108 | `Be4` was MultiPV rank 3; fixed-root PV begins `Be4 Qg7+` |

Neither royal fork entered the root MultiPV top three. `Nf5` ranked first and `Be4` third. These findings do not convert geometry exercises into best-move tasks, and a forcing reply alone is not used as an unsoundness verdict. Runtime rule-based and stored-objective exercises do not search Stockfish.

## 9. Actual verification commands and results

```sh
npm run test:unit
npm run verify
```

Observed results:

- **105/105 unit tests passed**, including 19 new Phase 1A tests.
- Static HTTP smoke passed with **62 precached assets**, Stockfish WASM and manifest icons.
- **92/92 browser tests passed**: 46 Chromium and 46 WebKit.
- Production build: **33 modules**, main bundle **491.42 kB**, gzip **167.63 kB**.
- Offline cache: **`8215742e3dfd`**.
- `npm run verify` wall time: approximately **136.0 seconds**.
- Non-fatal existing Vite warning: `./styles.css doesn't exist at build time, it will remain unchanged to be resolved at runtime`; static and offline checks passed.
- Non-fatal Playwright warnings: `NO_COLOR` is ignored because `FORCE_COLOR` is set.

## 10. Decision register and remaining uncertainty

1. **No best-move upgrade.** Bounded engine findings are retained as author evidence; positive geometry records remain `soundness: not-assessed` unless a separate rule refutation exists.
2. **Declared line, not forced opponent play.** `material-after-declared-reply` is the internal material-claim label for the authored conversion; learner-facing copy says “along the declared king escape,” not that every reply loses the rook.
3. **Manual families only.** Family metadata is reviewed and frozen for these 24 records, but no automated cognitive-similarity claim is made.
4. **Cue integrity is contextual.** Phase 1B/1E must freeze actual recommendation and lead-in context; neutral DOM alone cannot establish uncued evidence.
5. **Persistence is not complete.** Stable attempt identity, presentation exposure, assistance recovery, idempotent finalization/scheduling and session advancement are Phase 1B acceptance items.
6. **Competency projection is not integrated.** The evidence thresholds and regression semantics are frozen here; raw-attempt mapping, current/peak summaries and confidence formulas are Phase 1D work.
7. **Localization scope is bounded.** The inherited royal-fork correction is translated in all four existing locales. New curriculum-facing copy awaits the Phase 1C lesson presentation rather than shipping unused dictionaries now.
8. **No learner-efficacy claim.** Rule, content, engine and software regression checks do not prove educational efficacy, screen-reader certification or physical installed-app behavior.

**Phase 1A gate: passed on the evidence above. Phase 1B has not started.**
