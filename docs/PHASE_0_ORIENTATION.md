# Stillpoint: The Art of Seeing

## Phase 0 — Orientation and Design Freeze

**Status:** proposed implementation plan; no production implementation is claimed
**Foundation:** `829f6538ee2bd9aed2e37b25c90b5b15850502c8` (`main`, matching `origin/main` when audited)
**Observed:** 2026-12-01
**Directive:** `stillpoint-the-art.txt`

This package distinguishes four kinds of statement:

- **Implemented:** present in the Foundation source.
- **Verified now:** observed in the current workspace during this audit.
- **Proposed:** a design decision for a later implementation phase.
- **Unverified:** not established by the available evidence.

The central design decision is to build one small, complete educational loop on the existing evidence architecture. Stillpoint does not need a second learning system, a new framework, a large puzzle import, or a more opaque learner model.

---

# 1. Foundation audit

## 1.1 Checkpoint and workspace

The approved Foundation is the current commit `829f6538ee2bd9aed2e37b25c90b5b15850502c8`, with subject `Deepen learning mechanics and harden usefulness for new players`. No tag was present. At the start of the audit, `main` matched `origin/main`; there were no tracked or staged modifications. The copied directive and Phase 0 planning artifacts are untracked additions, not changes to the Foundation.

The existing commit is the preservation boundary. No reset, rewrite, new tag, publication, deployment, or production-code change was made during Phase 0.

## 1.2 Current implementation inventory

| Area | Implemented at Foundation | Current evidence and limits |
|---|---|---|
| Legal chess | `chess.js` 1.4.0 behind `src/core/chess/Chess.ts`; SAN/UCI, castling, en passant, promotion, repetition and PGN | Unit and browser tests passed. The custom facade remains appropriate; no replacement is proposed. |
| Play and review | Local practice, timed/untimed play, custom positions, takeback, PGN export, coach grading and post-game review | Verified by the existing browser suite. Review grades the learner's moves, not every engine reply. |
| Local engine | Stockfish 19 Lite single-threaded JS/WASM in a Web Worker; queued UCI jobs, cancellation, bounded search and MultiPV | Real engine paths passed in Chromium and WebKit. Search evidence remains bounded, not perfect chess knowledge. |
| Decision Explorer | Candidate tabs, legal SAN playback, previous/next stepping, stable review-ply identity and safe return | Implemented as bounded line playback, not an arbitrary user-authored variation sandbox. |
| Today | One explainable next step, free practice and unfinished-board resumption | Implemented. No configurable, resumable multi-item daily session yet. |
| Learning Path | Seven readiness domains, four recommendations, trends, evidence summaries and eleven playable competencies | Implemented. Current transfer offers are motif-cued; area scores are heuristics, not proficiency or Elo. |
| Attempt evidence | Explicit outcomes, stable attempt IDs, assistance persistence, duplicate-completion protection and invalid-input distinction | Implemented in `attempts.ts`, `db.ts` and the UI controller. This is the primary extension point for lessons. |
| Exposure and novelty | Exact position identity, exposure history, observed-new/familiar/unestablished labels | Implemented. A different FEN or exercise ID alone is not treated as meaningful conceptual novelty. |
| Scheduling | Acquisition, reinforcement, delayed review and relearning; 1/3/7/14/30-day intervals | Implemented. Only delayed independent success advances long-term intervals. |
| Tactical geometry | Conservative recognition of mate in one, loose material, forks and newly established absolute king pins | Four supported classifiers, deliberately narrow. No general tactical classifier exists. |
| Content | 6 openings, 8 opening-sequence calculations, 5 endgames, 5 master games, 8 transfer positions and 3 starter blunders | Legality and authored coverage tests passed. Current calculation is opening recall, not an adversarial calculation laboratory. |
| Blunder Bank | Personal provenance, occurrences, repair, hints, relearning, archive/restore, deferral and cued pattern transfer | Implemented. Motif links can support lesson referral without changing provenance. |
| Beginner support | Dismissible first-game guidance and concrete move explanations | Useful, but not a complete interactive Stage I curriculum. |
| Persistence | IndexedDB, strict v1 backup validation, merge/overwrite import and legacy compatibility | Implemented. New optional evidence requires equally strict validation and conservative merge behavior. |
| Accessibility and locales | Keyboard board operation, focus handling, reduced motion, larger text, English/Chinese/French/Dutch | Automated coverage passed. Screen-reader certification and physical assistive-technology testing remain unverified. |
| Visual system | Four themes, responsive layouts, dominant custom board, restrained arrows/highlights | Existing interaction and viewport tests passed. No visual redesign is needed. |
| Offline/PWA | Versioned precache, local engine/WASM, local content and diagnostics | Static and offline browser reentry tests passed. Physical installed-app sessions remain unverified. |

## 1.3 Reproduced verification

Commands run from the workspace:

```sh
node --version
npm --version
npm run verify
node --input-type=module -e 'import { chromium, webkit } from "@playwright/test"; /* launch and query versions */'
```

Observed environment and results:

| Check | Verified now |
|---|---|
| Runtime | Node.js 23.6.1; npm 11.12.1 |
| Browsers | Chromium 156.0.8078.4; WebKit 27.2 |
| Production build | PASS; strict TypeScript and Vite; 32 modules transformed |
| Main JavaScript | 490.82 kB before gzip; 167.32 kB after gzip |
| Unit tests | PASS — 86 passed, 0 failed/skipped |
| Static subpath smoke | PASS — all 57 precached assets, WASM, manifest and icons under `/sample-repository/` |
| Browser tests | PASS — 92 executions: 46 Chromium + 46 WebKit |
| Offline package | 57 assets; cache `920e60f8ec3a` |
| Full sequence | `npm run verify` exited 0 in approximately 2 minutes 18 seconds |

The build emitted a non-fatal Vite diagnostic `./styles.css doesn't exist at build time, it will remain unchanged to be resolved at runtime`. The stylesheet is a public runtime asset; static delivery and offline tests passed. This is recorded rather than hidden, and packaging changes must recheck it.

These results reproduce the documented software checkpoint. They do not establish educational efficacy, physical-device behavior, screen-reader certification, live GitHub Pages behavior, or low-memory performance.

## 1.4 Material gaps the plan must address

1. The eight transfer positions are offered by known motif, so they support **cued application**, not genuinely unlabelled assessment.
2. Current content has only limited positive/negative discrimination and no reusable eight-part instructional unit.
3. Geometry, exercise success and soundness are partly separated, but new content needs an explicit soundness field so `best` never becomes an unsupported claim.
4. Current competency milestones can advance on very small samples; stronger states need distinct-context evidence requirements.
5. Today recommendations do not yet compose a resumable, length-aware practice session.
6. Provenance is not uniformly structured across all current tactical content. This must be completed before new content is released.
7. The main UI controller is already large. Lesson state, content validation and recommendation policy must live in core/data modules rather than adding another parallel controller inside `app.ts`.

---

# 2. Architecture reuse map

| Existing system | Reuse decision | Bounded addition |
|---|---|---|
| `core/chess/Chess.ts` | Remain the sole legality and replay layer | Add validation helpers only where a missing rule query is required. |
| `ui/board.ts` | Reuse tap, drag, keyboard, SAN/UCI-compatible moves, square selection, highlights and one restrained arrow | Add no second board. Assessment mode simply omits instructional cues. |
| `core/learning/attempts.ts` | Reuse active/final attempt identity and outcome semantics | Add task context frozen at presentation: cue, pool, content version and soundness/objective evidence. |
| `core/learning/exposure.ts` | Reuse exact position identity and exposure records | Resolve authored position-family exposure from content metadata; keep exact-position novelty as the minimum guarantee. |
| `core/srs/scheduler.ts` | Reuse delayed/relearning behavior for lesson review items | Use stable lesson-item keys; do not invent a second scheduler. |
| `core/learning/competencies.ts` | Extend the existing playable graph | Add only safety-counting and newly playable coverage; version evidence thresholds without deleting raw history. |
| `core/learning/engine.ts` | Keep readiness summaries and evidence metrics | Extract candidate generation into a transparent policy shared by Today, Learning Path and sessions. |
| `core/storage/db.ts` | Extend strict validation and merge rules | Prefer additive optional v1 fields with defaults; use a versioned migration if semantics later become breaking. |
| `data/content.ts` | Keep existing legal content and transfer IDs | Add a separate typed curriculum module rather than overloading every existing content type. |
| `ui/localization.ts` and locale dictionaries | Keep source-English keys, composed-text translation and local dictionaries | Require every new visible/dynamic/accessibility string in zh, fr and nl before the gate. |
| Blunder Bank and provenance | Keep personal repair and original response history | Map verified motifs to the appropriate lesson and contrasting example; never overwrite personal evidence. |
| Engine adapter | Reuse only when an objective genuinely needs bounded evaluation | Do not run Stockfish for rule/stored-objective steps or preload searches for the content library. |
| Decision Explorer | Preserve unchanged in Phase 1 | Arbitrary branches belong to the later Calculation Laboratory. |

### Proposed module boundaries

- `src/data/curriculum.ts`: typed units, positions, objectives, provenance, pool assignments and localization keys.
- `src/core/learning/lessons.ts`: reusable step transitions and answer evaluation; no DOM code.
- `src/core/learning/content-validation.ts`: legality, solutions, continuations, geometry, objectives, duplicates, pools, provenance and translation coverage.
- `src/core/learning/policy.ts`: eligible activity candidates, deterministic ranking, reason codes and session composition.
- `src/ui/app.ts`: rendering and wiring only for the new lesson workspace; existing play/coach behavior remains intact.

No new runtime dependency or framework is justified.

---

# 3. Curriculum proposal

## 3.1 Six-stage progression

| Stage | Intended capability | Foundation to preserve | Next bounded work |
|---|---|---|---|
| I — Language of the Board | Orientation, coordinates, legal movement, captures, check/mate/stalemate, special moves, notation and contextual material | Coordinate trainer, legal board, beginner guidance and move explanations | Interactive micro-lessons and a complete legal-game path; short diagnostics allow experienced learners to bypass material. |
| II — Seeing Relationships | Attackers/defenders, loose and overloaded pieces, king safety, threats, activity and tactical geometry | Four tactical classifiers, Blunder Bank and eight positions | **Phase 1 slice:** safety counting, loose material, forks and absolute pins with contrasts and uncued assessment. |
| III — Making Decisions | Opponent-first thinking, candidates, anticipation, comparison, forcing/non-forcing positions and defensive choices | Decision Explorer, MultiPV and hidden-board opening replay | Candidate comparison, response prediction and short hidden-board continuations. |
| IV — Understanding the Game | Opening purpose, structures, files, weak squares, activity, exchanges and plans | Six explained opening families and master commentary | Understanding-oriented opening branches and authored strategic positions; principles remain contextual. |
| V — Conversion and Resistance | Basic mates, king/pawn technique, passed pawns, active kings, rook activity and defense | Five objective-based endgames | Guided/playable contrasts from both sides; no unsupported tablebase claims. |
| VI — Independent Practice | Full games, personal repair, mixed assessment, delayed recall, master decisions and reflection | Play, match memory, Blunder Bank, masters and evidence history | Integrated sessions and recurring-decision reflection; independence is a continuing practice, not graduation. |

Curriculum navigation is subordinate to chess interaction. Learners may inspect any stage, take a short diagnostic, skip, substitute or leave without penalty. Curriculum completion is not proficiency.

## 3.2 Initial tactical taxonomy

The long-term first-release envelope is limited to fifteen distinguishable families:

1. Checks and escapes
2. Mate in one
3. Loose material
4. Defended material and unsafe captures
5. Forks
6. Absolute pins
7. Relative pins
8. Skewers
9. Discovered attacks
10. Double checks
11. Removal of defenders
12. Overload
13. Deflection
14. Back-rank weaknesses
15. Interference

Attack/defender counting is a foundational relationship shared by families 3 and 4, not an excuse for an extra label. Escaping threats, defensive counterplay, false combinations, quiet defense and recognizing the absence of a sound immediate tactic are cross-cutting instructional behaviors rather than a race to create more labels.

Only families with playable, validated content appear as competencies. In Phase 1, relative pins appear **only as a contrast**; they do not become a claimed playable competency.

---

# 4. Reusable instructional unit

## 4.1 Content contract

Each unit and position needs, where applicable:

- Stable ID and content version.
- Legal starting FEN and, for positions claimed to arise from ordinary play, a reproducible move sequence or documented source.
- `teaching`, `cued`, `held-out`, or `personal` pool assignment.
- Declared instructional objective and prerequisites.
- Qualitative difficulty description, not a fabricated rating.
- Accepted responses or an objective condition, including alternative handling.
- Concrete explanation and relevant concept/family metadata.
- Original/composed/historical provenance and redistribution status.
- Geometry, objective and soundness verification status as separate fields.
- Estimated active minutes for session composition; this is not a countdown or a learning prediction.
- English source copy plus zh/fr/nl coverage before release.

`best` is reserved for appropriately supported best-move tasks. The first slice uses `acceptedResponses` and `refutation` instead of silently treating every authored tactical move as objectively best.

## 4.2 Interaction model

The reusable loop is:

**Observe → Understand → Experiment → Contrast → Apply → Reflect → Retain → Transfer**

It is one board-centered workspace, not eight mandatory screens:

1. **Observe:** inspect a neutral position and answer a concrete perception question, such as attackers/defenders on `d4`.
2. **Understand:** show a short explanation after the observation; highlight only the relationship being taught.
3. **Experiment:** make a legal move, try a pinned piece, or play the authored reply.
4. **Contrast:** compare a defended lookalike, relative pin, or rule-verified unsound combination.
5. **Apply:** complete a different position without a motif label or answer-specific cue.
6. **Reflect:** see the actual relationship, consequence and uncertainty; exploratory moves now become instruction, not independent evidence.
7. **Retain:** schedule exact-position independent reassessment with the existing scheduler.
8. **Transfer:** later enter a mixed held-out pool without a motif cue.

Guided steps may be combined. A learner spends most of the time on the board, with one concise side panel and progressive disclosure.

## 4.3 Assessment exposure rules

Before an independent held-out response:

- Use a neutral title such as `Position 3`, never the motif or solution title.
- Do not show target arrows, destination highlights, motif text, source-lesson hints, solution SAN, or answer-specific accessibility labels.
- Freeze cue type, pool, novelty and family context in the active attempt when the position is first presented.
- Record presentation exposure immediately; reload must not convert a familiar position back into an observed-new assessment.
- Keep normal board labels (`e4, White pawn`) so accessibility does not become a covert hint channel.
- If help is requested, preserve the first-response context and mark subsequent completion assisted.

After the response, reveal the relationship, alternatives and verification limits. Open exploration is always separated from the independent attempt.

---

# 5. First complete educational vertical slice

## 5.1 Scope and journey

The slice contains four linked units:

**Attacked and defended pieces → loose material → forks → absolute pins**

It includes 18 positions: six existing positions reused in teaching/application, four newly authored instructional contrasts, and eight newly composed held-out assessment positions. This is a complete small loop, not a content quota for later phases.

Entry is from Today or Learning Path. Existing Play, Opening Dojo, Visualization, Endgames, Blunder Bank and Masters remain directly available. The lesson opens inside the Learning Path experience rather than adding another top-level navigation destination.

The first Observe response provides a low-stakes baseline without blocking later material. This slice assumes that the learner can make basic legal moves; learners who cannot are directed to the existing beginner guidance and free board. A complete Stage I diagnostic and remediation path remains Phase 2 work rather than an undocumented prerequisite invented here.

## 5.2 Exact teaching and application content

Existing IDs refer to `transferPuzzles` in the Foundation. New IDs below were authored during Phase 0: the relative-pin contrast replays the existing Queen's Gambit sequence, and the other new positions are composed proposals. The final content check verified legal moves, declared continuations and the stated narrow geometry; it did **not** prove that every positive move is engine-best.

> **Phase 1A correction:** the reviewed inventory now contains 24 positions. The old `transfer-fork-2` is a geometry/capture contrast, not the positive `fork-apply`; `fork-royal-apply` is a separate position. Reserve assessments and explicit family/cue policies supersede the proposed counts below. See `PHASE_1A_CONTENT.md` for the authoritative manifest and verification ledger.

| ID | FEN | Verified action and instructional purpose | Soundness status proposed for release |
|---|---|---|---|
| `ad-demo` — existing `transfer-hang-1` | `r1bqkb1r/pppp1ppp/4p3/8/3nP3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1` | Observe one attacker and no verified defender on `d4`; experiment with `Nxd4`. Introduces loose material without claiming every capture is best. | Stored objective + rules geometry; soundness not assessed |
| `ad-defended-contrast` — new | `r1bqkb1r/pppp1ppp/8/4p3/3nP3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1` | Compare the same knight on `d4`, now defended by the `e5` pawn. Play `Nxd4 exd4`: the capture is legal but does not gain a piece. | Candidate material gain refuted by rules |
| `ad-apply` — existing `transfer-hang-2` | `r1bqk2r/pp1p1ppp/2n5/4p3/2b1P3/2N2N2/PPP1QPPP/R1B1KB1R w KQkq - 0 1` | Independent application: `Qxc4`, followed by concrete feedback about the undefended bishop. | Stored objective + rules geometry; soundness not assessed |
| `fork-demo` — existing `transfer-fork-1` | `r1bqk2r/pp2pppp/2nb1n2/2p5/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 1` | Experiment with `e5`; identify the two attacked targets and distinguish double attack from automatic victory. | Stored objective + rules geometry; soundness not assessed |
| `fork-unsound` — new | `8/3r2k1/8/7q/4N3/8/5PPP/6K1 w - - 0 1` | `Nf6` geometrically attacks `d7` and `h5`, but `Qd1#` ends the game. A real fork can still be a losing move. | Geometry verified; soundness refuted by rules |
| `fork-apply` — existing `transfer-fork-2` | `r1bqk2r/pp1p1ppp/2n5/1N2p3/4P3/8/PPPP1PPP/R1BQKBNR w KQkq - 0 1` | Independent application: `Nc7+`; compare the forcing king attack with the rook attack. | Stored objective + rules geometry; soundness not assessed |
| `pin-demo` — existing `transfer-pin-1` | `r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4` | Play `Bb5`; try moving the `c6` knight off the diagonal and show why exposing the king is illegal. Establishing a pin does not itself win material. | Stored objective + rules geometry; soundness not assessed |
| `pin-relative-contrast` — new | `rnbqkb1r/ppp2ppp/4pn2/3p2B1/2PP4/2N5/PP2PPPP/R2QKBNR b KQkq - 3 4` | From `d4 d5 c4 e6 Nc3 Nf6 Bg5`, compare pressure against the queen with an absolute king pin. `Nh5` is legal, though it has consequences. | Relative relationship authored; legality verified |
| `pin-unsound` — new | `4k3/8/B1n5/7q/2P5/8/5PPP/6K1 w - - 0 1` | `Bb5` newly pins `c6` to `e8`, but `Qd1#` refutes the move. Geometry and merit remain separate. | Geometry verified; soundness refuted by rules |
| `pin-apply` — existing `transfer-pin-2` | `rnbqkb1r/pppp1ppp/4pn2/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq - 1 3` | Independent application from the other side: `Bb4`, followed by legal/illegal pinned-knight experiments. | Stored objective + rules geometry; soundness not assessed |

The two unsound combinations are especially important: their declared motifs are genuine, and their refutations are mate verified by the rules. No engine certainty is needed to support those narrow claims. The defended contrasts likewise claim only that the shown capture is recaptured, not that the whole position contains no other tactic.

## 5.3 Exact held-out mixed assessment pool

These eight positions never appear in the teaching path, cued recommendations, personal-mistake examples, localization screenshots, or answer-bearing previews. There are two positions for each measured relationship so one response cannot establish a broad transfer state.

| ID | FEN | Accepted observation | Verification |
|---|---|---|---|
| `assess-loose-new` | `6k1/8/8/8/Qb6/8/8/6K1 w - - 0 1` | `Qxb4`; the bishop has no defender | Legal move + loose-material geometry |
| `assess-loose-new-2` | `6k1/8/8/8/8/r7/8/Q5K1 w - - 0 1` | `Qxa3`; the rook has no defender | Legal move + loose-material geometry |
| `assess-fork-new` | `6k1/4r3/7q/8/3NP3/8/8/6K1 w - - 0 1` | `Nf5`; attacks `h6` and `e7`, with `e4` protecting the knight | Legal move + fork geometry |
| `assess-fork-new-2` | `r5k1/7q/8/8/8/5P2/2B5/6K1 w - - 0 1` | `Be4`; attacks `h7` and `a8`, with `f3` protecting the bishop | Legal move + fork geometry |
| `assess-pin-new` | `4k3/1p6/B1n5/8/8/8/5PPP/6K1 w - - 0 1` | `Bb5`; newly establishes the `b5–c6–d7–e8` absolute pin | Legal move + absolute-pin geometry |
| `assess-pin-new-2` | `k7/n7/8/8/8/8/4K3/7R w - - 0 1` | `Ra1`; newly establishes the `a1–a7–a8` absolute pin | Legal move + absolute-pin geometry |
| `assess-defended-new` | `6k1/8/8/2p5/Qb6/8/8/6K1 w - - 0 1` | Reject the proposed profitable capture; `Qxb4 cxb4` demonstrates why | Recapture refutation by rules |
| `assess-defended-new-2` | `6k1/8/8/8/1p6/r7/8/Q5K1 w - - 0 1` | Reject the proposed profitable capture; `Qxa3 bxa3` demonstrates why | Recapture refutation by rules |

The move tasks use a neutral prompt such as `Find the concrete tactical relationship. Its type is not named.` They grade the authored relationship, not an unsupported claim of unique best play. Defended tasks explicitly present a candidate capture and ask whether it gains material; they do not ask the learner to prove that no tactic exists anywhere.

## 5.4 Feedback and assessment logic

Every legal answer is decomposed before feedback:

1. Was the input legal?
2. Did it demonstrate the target geometric relationship?
3. Did it satisfy the exercise objective?
4. Is soundness supported, refuted, unverified, or intentionally not assessed?
5. Was the response independent, corrected, assisted, revealed, unsuccessful, skipped, or unverified?
6. What exact-position and authored-family novelty context was observed?

Consequences:

- The same SAN/UCI move is accepted for a stored objective.
- A different legal move may receive decision credit only when its objective is independently verified; engine equivalence alone never earns motif credit.
- A legal move that misses a narrow authored objective is unsuccessful for that task, not a moral failure or global chess rating.
- An unresolved alternative remains unverified rather than wrong.
- Invalid input stays an input error.
- On held-out defended tasks, the accepted action is the explicit `Do not capture for material` choice; playing the candidate triggers the recapture demonstration and an unsuccessful first objective result.
- No first-slice task requires a background engine search. Optional post-attempt exploration must use the existing revision/cancellation safeguards.

## 5.5 Retention, personal repair and sessions

- Both the demonstration and application item in each unit may later be reviewed as exact-position tasks. Prior exposure makes them familiar/exact, not new transfer.
- Review uses the existing acquisition/reinforcement/delayed/relearning distinctions and 1/3/7/14/30-day envelope. Immediate repetition cannot advance the interval.
- Personal `hanging-piece`, `fork` and `pin` records link to the corresponding lesson after independent repair. Unclassified personal mistakes remain in the existing repair flow; no diagnosis is invented.
- A personal sequence is: original decision → independent repair → concrete explanation → linked contrast → eligible uncued position → later original review. Reduced recurrence alone is not mastery.
- Today can compose 5-, 15-, 30-minute or open-ended sessions from eligible candidates. Fifteen minutes is the default proposal, not a demand.
- Sessions use authored time estimates only to avoid obvious overfilling. They may end short when suitable content is unavailable; they never insert arbitrary exercises to hit a timer.
- Skip, substitute, shorten, abandon and free practice remain available without penalty.
- One optional resumable `practiceSession` record stores the plan references, current index and status. Existing active-attempt state stores assistance and step context. Existing unfinished-board recovery remains unchanged and takes precedence when it is the explicit recovered context.

## 5.6 Phase 1 exit gate

The slice is complete only when:

- All 18 positions have validated content, provenance, pool separation and complete en/zh/fr/nl copy.
- The entire observe-to-transfer journey works on the existing board with persistence across navigation and reload.
- Assessment exposure tests demonstrate no visual, textual or accessibility cue leakage.
- Delayed review is tested with controlled time, not same-session repetition.
- Personal Blunder Bank referral preserves provenance and user control.
- Today and Learning Path use the same policy and sessions can be interrupted/resumed safely.
- Backup round trips preserve new evidence and old v1 imports remain valid.
- All Foundation regressions plus new tests pass from a clean production package in Chromium and WebKit, including offline and mobile paths.
- Keyboard operation, visible focus, announcements, reduced motion and larger text are manually inspected at desktop and 390 × 844 layouts; no screen-reader certification is claimed.
- Actual build size, asset count, commands, known defects and limitations are recorded.

---

# 6. Evidence and assessment policy

## 6.1 Evidence dimensions

| Dimension | Representation and interpretation |
|---|---|
| Legality | Existing invalid outcome and invalid-attempt counters. Illegal input is not treated as a chess misconception. |
| Geometry | Existing `demonstratedPattern`, expanded only where a narrow verifier is reliable. Unknown stays unknown. |
| Objective | Existing outcome plus an explicit objective status where needed. Assisted/corrected completion is useful but not first-attempt independence. |
| Soundness | Add `rules-supported`, `rules-refuted`, `stockfish-supported`, `stockfish-refuted`, `unverified`, or `not-assessed`, with existing search provenance where relevant. `stockfish-supported` remains bounded evidence, not proof. |
| Assistance | Existing hint level, answer exposure, incorrect attempts and prior outcome persist across navigation/reload. |
| Task context | Add `cueType: guided/cued/uncued/exploration`, pool, content version and objective ID. Freeze these at presentation. |
| Novelty | Preserve exact/familiar/new/unestablished and transfer type. Add authored-family relationship separately; never equate a new FEN with cognitive novelty. |
| Temporal context | Existing review kind, timestamps and response time. Response time is contextual only and does not drive difficulty or penalize accessibility accommodations. |
| Provenance | Existing exercise, source exercise, position and personal-game IDs; content provenance is validated statically. |

The legacy `correct` field remains a compatibility/display projection, never the sole source of mastery, independence, geometry or soundness.

## 6.2 Conservative novelty and near-duplicate policy

Phase 1 uses two complementary, inspectable mechanisms:

1. Existing exact position identity guarantees that an exposed position cannot become new through a new ID or clock-field change.
2. Authored `positionFamilyId` and manual pool review identify obvious structural siblings. Exposure records resolve through content IDs to distinguish `position-new / family-familiar` from `position-new / different-authored-family`; incomplete history remains unestablished.

The validator rejects exact FEN duplicates and any teaching/held-out overlap. It also flags shared family IDs for human review. Phase 1 does not claim a general board-similarity algorithm. Manual family metadata is sufficient for this small library and more honest than an unreliable automated classifier.

## 6.3 Competency evidence requirements

Add `tactics.safety-counting` and retain the existing loose-material, fork and absolute-pin IDs. Relative pin is not added yet.

For these slice competencies, proposed definition version 2 requirements are:

| State | Minimum observed evidence |
|---|---|
| Unexplored | No relevant recorded exposure |
| Introduced | Valid instructional exposure or attempt |
| Recognized | Corrected or assisted objective completion; no independence claim |
| Independent | At least two first-response independent objective successes on distinct positions, with required geometry where applicable |
| Retained | At least two delayed independent reviews on distinct review items; same-session reinforcement does not count |
| Transferred | Independent evidence plus at least two independent, uncued, observed-new positions with matching required geometry and distinct authored position families |
| Integrated | Direct evidence from actual independent gameplay opportunities; not awarded by this first slice and never inferred merely from non-recurrence |

Current and peak states remain separate. A failed delayed review can lower the current state without deleting earlier events. Confidence considers distinct contexts, independence, retention, transfer and recency, and remains visibly limited for sparse evidence. These thresholds are curriculum policy choices, not scientifically validated mastery boundaries.

Raw historical attempts are retained. Recomputing a state under a versioned definition is not rewriting history; the UI must explain the more conservative definition rather than silently presenting a learner with a loss or punishment.

Legacy aggregate counters remain capped, low-weight readiness context only. They do not satisfy any requirement above.

## 6.4 Persistence and migration

Phase 1 prefers an additive, backward-compatible v1 extension:

- New attempt/active-attempt fields are optional and strictly validated.
- Old v1 backups default absent context to unknown/unestablished, never to independent or observed-new.
- An optional `practiceSession` defaults to absent for old backups.
- Merges keep immutable attempts by ID, union exposure provenance, maximize assistance exposure, and choose the most conservative novelty interpretation.
- No existing setting, game, memory, blunder or attempt is discarded.

If implementation discovers that existing field semantics must change rather than be extended, the gate is an explicit versioned migration with v1 fixtures; silent semantic mutation of v1 is not acceptable.

---

# 7. Transparent adaptive policy

## 7.1 Candidate-based selection

The policy produces the same eligible activity candidates for Today, Learning Path and session composition. Existing readiness scores remain descriptive signals; they are not an opaque expected-learning-benefit prediction.

Each candidate has an activity reference, availability, prerequisite status, evidence references, reason code, optional due time, estimated minutes and stable tie-break ID. Selection is deterministic within the observed state.

Priority bands:

1. Resume the learner's active session/lesson or explicitly recovered board.
2. Address due relearning or an eligible personal mistake with provenance.
3. Complete due delayed independent review.
4. Repair a missing prerequisite indicated by relevant objective failures.
5. Continue the current instructional unit or independent application.
6. Offer uncued transfer when independent evidence and an eligible held-out position exist.
7. Gather sparse evidence with a short diagnostic or begin a learner-selected goal.
8. Offer balanced existing practice/free exploration without calling it assessment.

Within a band: earliest due time, least recent suitable practice, then stable ID. Archived/deferred/unavailable/exposed-held-out items are filtered before ranking. No candidate receives a fabricated probability of learning.

Reason codes map to localized plain language, for example:

- `DUE_DELAYED`: `You solved this independently earlier. Revisit it now without help before adding new material.`
- `WEAK_TRANSFER`: `Your familiar-position responses are stronger than your uncued evidence. Try one mixed position; its idea is not named.`
- `ASSISTANCE_DEPENDENCE`: `The last completion used a hint. Revisit a small example, then try independently.`
- `PERSONAL_RECURRENCE`: `A similar verified decision appears in your saved games. Repair it, then compare one contrasting example.`
- `SPARSE_EVIDENCE`: `There is too little evidence here for a confident recommendation. Try a short diagnostic.`

## 7.2 Required behavioral distinctions

| Synthetic learner evidence | Expected policy behavior |
|---|---|
| Strong recognition, weak delayed recall | Due exact review; do not add harder content merely because recent accuracy is high. |
| Strong familiar performance, weak transfer | Preserve independent application, then offer an uncued held-out item without a motif cue. |
| High hint dependence | Offer a small worked contrast and independent reassessment; do not turn assisted completion into ability. |
| Recurring personal mistakes despite puzzle success | Put the personal verified decision first and link the relevant contrast; retain game provenance. |
| Strong attacking patterns, weak defended-capture discrimination | Select defended/unsound contrasts rather than more attacking-only puzzles. |
| Sparse evidence | Offer a short diagnostic with low confidence language. |
| Contradictory or stale evidence | Lower confidence and gather evidence; avoid oscillating difficulty after one result. |
| No eligible new position | Offer familiar practice explicitly, not a new-transfer claim. |
| Learner skips or abandons | Preserve autonomy and evidence; no penalty, streak loss or repeated forced recommendation. |

## 7.3 Bounded policy evaluation

Before expanding personalization, compare the candidate policy against random-suitable, lowest-accuracy-first, due-review-first and fixed-curriculum-order baselines on synthetic histories. Independently vary recall, retention, transfer, assistance, recurrence, prerequisites and evidence sparsity.

Measure whether the policy selects the intended intervention, distinguishes equal overall success rates, respects availability, handles contradiction and never promotes unknown assistance. Ablate family metadata, recurrence and assistance signals; remove any signal that changes no decision and serves no evidence-integrity purpose.

This establishes policy behavior only, not human educational efficacy.

---

# 8. Implementation phases and acceptance gates

## Phase 1 — Complete vertical slice

| Work package | Dependencies | Acceptance gate |
|---|---|---|
| 1A. Typed curriculum and validator | Frozen Foundation; content contract | All 18 positions, solutions, refutations, provenance, exact/family duplicate checks and pool separation pass. |
| 1B. Reusable lesson state machine | 1A; existing attempts/exposure | Observe/understand/experiment/contrast/apply/reflect transitions, illegal/alternative handling and reload recovery pass without DOM dependencies. |
| 1C. Board-centered lesson UI and localization | 1B; existing BoardView/localizer | Full keyboard/tap/drag/SAN flow, neutral assessment DOM, four locales/themes, mobile and reduced-motion behavior pass. |
| 1D. Evidence and competency v2 | 1B; strict storage extension | Assistance, cue, novelty, family, objective and soundness survive backup/merge; distinct-evidence thresholds and regression pass. |
| 1E. Shared policy, Today sessions and Blunder links | 1D | Synthetic profiles receive meaningfully different recommendations; sessions persist and personal provenance remains intact. |
| 1F. Clean-package verification and freeze | 1A–1E | Full old/new suite, offline/static checks, manual desktop/mobile inspection and evidence ledger pass; substantive defects closed. |

**Dependency rule:** no additional tactical family, Stage I batch or Calculation Laboratory work begins before 1F.

## Later phases

1. **Phase 2 — Curriculum expansion:** complete Stage I and expand tactical/defensive families in small validated batches using the same unit and pools.
2. **Phase 3 — Calculation Laboratory:** candidate comparison, opponent-response prediction and hidden-board continuations; only then consider user-authored Decision Explorer branches.
3. **Phase 4 — Living Practice:** broaden policy/session coverage across all domains and run baseline/ablation evaluations on sparse, stale and contradictory histories.
4. **Phase 5 — Strategic breadth:** deepen openings, endgames and master decisions through the same educational abstractions.
5. **Phase 6 — Consolidation:** beginner/returning/club/experienced/keyboard/mobile/offline reviews, release-blocking fixes and one versioned verified checkpoint. Stop rather than pursue indefinite polish.

---

# 9. Verification plan

## 9.1 Content validation

Every batch must check:

- FEN parsing and exactly one king per side.
- Declared legal responses and all authored continuations.
- Ordinary-game sequences where claimed; composed/historical provenance otherwise.
- Narrow declared geometry, including negative maintained-pin and obstructed-ray cases.
- Objective consistency, alternative answers and explicit unverified outcomes.
- Positive, negative, defended and unsound examples where claimed.
- Exact FEN duplicates, authored-family conflicts and teaching/held-out overlap.
- Translation completeness, neutral assessment titles/labels and provenance fields.

Engine disagreement or insufficient evidence triggers inspection, not invented rejection or certainty. Positive Phase 1 geometry tasks are not relabelled as engine-best merely to simplify validation.

## 9.2 Unit and integration tests

Add targeted tests for:

- Every lesson transition and legal alternate path.
- Invalid, corrected, assisted, revealed, skipped and unverified outcomes.
- Duplicate submission, delayed callbacks and reload idempotence.
- Assistance and assessment context persistence.
- Exact and authored-family novelty, incomplete histories and conservative merge behavior.
- Teaching/held-out separation and assessment exposure at presentation.
- Same-session reinforcement versus delayed retention.
- Distinct-context competency thresholds and delayed regression.
- Candidate ranking, reason codes, unavailable content and learner substitution/abandonment.
- Session interruption/recovery and old/new backup compatibility.
- Personal-blunder referral without provenance loss.
- All new content and four-locale dictionaries.

Tests must exercise transitions and negative cases, not only element existence. Existing assertions may be strengthened or intentionally migrated for a versioned policy, but never weakened merely to make implementation convenient.

## 9.3 Browser, accessibility and offline tests

Run against the production build in Chromium and WebKit:

- Complete lesson journey by board and text input.
- No motif/solution leakage in visible text, DOM classes, arrows, highlights, titles, placeholders or ARIA labels before an independent response.
- Hint/reveal/navigation/reload history and duplicate prevention.
- Delayed-review simulation with controlled time.
- Mixed uncued selection and familiar/unestablished fallbacks.
- Today recommendation parity and 5/15/30/open session recovery.
- Blunder-to-lesson-to-contrast-to-transfer path.
- Keyboard-only completion, visible focus, focus restoration after explicit step changes and non-disruptive live announcements.
- Reduced motion, larger text, non-color-dependent cues and 390 × 844 layout.
- Offline reload with all lesson content and local assets.
- Existing opponent-first coaching, stable Decision Explorer and active-board regression gates unchanged.

When modifying the feedback region, address the known focus limitation deliberately: do not steal focus during asynchronous feedback, but restore it predictably after learner-initiated step transitions. Automated coverage is not a screen-reader certification.

## 9.4 Evidence ledger and learner evaluation

Each release gate records actual commands, results, build measurements, browser versions, content validation, known defects, limitations and unverified claims under these categories: implemented, statically reviewed, unit tested, browser tested, manually inspected, independently reproduced and evaluated with actual learners.

A later optional pilot may include 8–15 consenting learners over four weeks, held-out baseline/final positions, delayed reassessment and short burden/clarity feedback. Participation and export are voluntary; no hidden telemetry is added. An uncontrolled pilot does not support causal efficacy claims.

---

# 10. Scope decisions and non-goals

Phase 1 intentionally excludes:

- Mass content production or the full 100–150-position envelope.
- Empty curriculum/competency placeholders.
- A general automatic tactical classifier.
- Arbitrary FEN transformations or unlicensed puzzle imports.
- A second board, scheduler, learner database, localization system or recommendation path.
- Arbitrary Decision Explorer branch editing.
- Engine-architecture changes without measured need.
- Elo prediction, neural learner models or diagnoses of private cognition.
- Accounts, analytics, cloud inference, remote engines, payments, social mechanics or mandatory streaks.
- Claims that automated policy behavior proves educational efficacy.
- Screen-reader, physical-device, installed-app or live-hosting certification without the appropriate tests.

The finish line is a small coherent loop that works, not a visibly ambitious but weakly verified curriculum shell.

---

# 11. Critical review and resulting corrections

| Strongest objection | Resulting correction |
|---|---|
| Eighteen positions may already be too much for a first slice. | Six existing positions are reused; only four teaching contrasts and eight held-out items are added. No further family/content batch is allowed before the full loop passes. |
| Two-observation thresholds may feel like punishment or slow progress. | Show concrete evidence gained and next opportunities, not percentages or streaks. Navigation remains open. Thresholds are explicitly provisional and confidence stays separate. |
| Teaching and testing can leak each other even with different FENs. | Use disjoint pools, exact exposure identity, authored-family review, neutral DOM/accessibility labels and frozen presentation context. Do not claim general cognitive novelty. |
| A fork or pin can be real but terrible. | Include rule-verified `Qd1#` refutations and a separate soundness field. Never translate geometry into soundness or mastery. |
| A defended-capture task could overclaim “no tactic exists.” | Ask only whether the shown capture gains material. The refutation is the recapture; no position-wide absence claim is made. |
| The recommendation system could become more complicated than the lessons. | Use eight explicit priority bands, availability filters and stable tie-breaks. No expected-benefit model, neural representation or unexplained score is introduced. |
| New metadata may become unused surveillance-like bookkeeping. | Every added field must support validation, evidence integrity, feedback or an actual selection decision. Response time does not drive policy. No telemetry leaves the device. |
| Timed sessions could undermine calm practice. | Time is an estimate for composition only. Sessions may end short, and skipping/substitution/abandonment have no penalty. |
| Adding lesson logic to the current UI controller would create an unmaintainable parallel system. | Put content, validation, transitions and policy in core/data modules; reuse the same attempts, exposure, scheduler, board and localizer. |
| Additive v1 fields could hide a breaking migration. | Strict validators, conservative defaults and merge fixtures are gates. Any semantic break requires an explicit versioned migration instead. |
| Automated tests could create false confidence about teaching. | Keep engineering, policy behavior and learner efficacy in separate evidence categories. Actual learner claims await voluntary evaluation. |
| The first design may accidentally certify a maintained pin as new. | The Phase 0 content check caught exactly this error. The candidate was replaced with a genuinely newly established pin; this validates the need for negative classifier tests. |

---

# 12. Decision register

## Decisions accepted for Phase 1

- **D1 — No new top-level dojo:** lessons open through Today/Learning Path and use the existing board workspace.
- **D2 — No new dependencies:** current TypeScript, chess.js, Stockfish, Playwright and browser APIs suffice.
- **D3 — Manual family metadata:** appropriate for the small initial library; automatic near-duplicate detection is deferred.
- **D4 — No unsupported best-move claims:** positive stored-geometry tasks may remain `soundness: not-assessed`; best-move tasks require appropriate evidence.
- **D5 — Two held-out observations for Transferred:** the eight-position pool is the minimum needed by the proposed threshold, not an arbitrary expansion target.
- **D6 — Existing personal repair remains canonical:** motif-linked lessons augment it without rewriting the original outcome or provenance.
- **D7 — Existing recovered board takes precedence:** otherwise Today resumes the active lesson/session. Free navigation remains available.
- **D8 — Default session proposal is 15 minutes:** all four lengths are available, and suitable content may produce a shorter session.

## Deferred decisions, deliberately not blocking Phase 1

- Whether relative pins deserve a standalone competency after a complete positive/negative unit exists.
- Whether batch engine review of positive stored-geometry moves adds enough instructional value to justify its runtime and maintenance cost. It is unnecessary while no best-move claim is made.
- Whether authored-family metadata should later be supplemented by a verified structural similarity method. Any such method must demonstrate value over exact identity plus manual review.

---

# 13. Phase 0 evidence ledger

| Claim | Status |
|---|---|
| Foundation source and architecture inspected | Implemented and statically reviewed |
| `npm run verify` | Independently reproduced in this workspace; all 86 unit and 92 browser executions passed |
| 57 offline assets and subpath delivery | Independently reproduced |
| Main bundle 167.32 kB gzip; cache `920e60f8ec3a` | Independently reproduced |
| Browser versions | Directly queried: Chromium 156.0.8078.4; WebKit 27.2 |
| Twelve newly proposed instructional/assessment positions | Checked with `node artifacts/phase0-content-check.mjs`; final run passed legal moves, declared replies and narrow pattern assertions |
| Two unsound combinations | `Nf6 Qd1#` and `Bb5 Qd1#` verified by chess rules |
| Relative-pin contrast | Queen's Gambit sequence replayed; `Nh5` verified legal |
| Defended contrasts | `Nxd4 exd4`, `Qxb4 cxb4`, and `Qxa3 bxa3` replayed successfully |
| Positive held-out moves | Legal and geometry-checked only; engine-best status remains unverified and unclaimed |
| Curriculum, evidence, policy and roadmap | Proposed; not implemented |
| Educational efficacy | Unverified |
| Physical devices, low memory, screen readers, standalone installation and live hosting | Unverified in this audit |

**Orientation conclusion:** proceed only with Phase 1 work package 1A. Preserve the Foundation, implement the validated small loop, and stop at the gate if the instructional or evidence model proves incoherent. Less machinery. More chess. Deeper understanding.
