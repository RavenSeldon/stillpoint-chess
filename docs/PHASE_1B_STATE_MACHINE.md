# Phase 1B — Reusable lesson state machine and recovery

Status: **corrective closure implemented and verified**. The reusable core is connected to the playable Phase 1C interface documented in [PHASE_1C_PLAYABLE.md](PHASE_1C_PLAYABLE.md). Competency projection/confidence formulas, adaptive Today sessions, recommendation diversity and Blunder Bank referrals remain outside this phase.

The instructional envelope remains **24 canonical positions and 24 exercises**. No tactical family, Calculation Laboratory or general workflow engine was added.

## 1. Inspectable implementation

- `src/core/learning/lessons.ts` — presentation, semantic transitions, response evaluation, finalization, recovery and remaining assessment supply. No DOM or asynchronous work.
- `src/core/learning/attempts.ts` — lesson context, durable first/final responses, actual response timestamps, phase, final-evidence and completion types.
- `src/core/storage/db.ts` — v1-compatible validation, active-attempt/completion persistence, deterministic backup merge and secondary raw conflict records.
- `src/core/learning/exposure.ts` — novelty/exposure context and the production legacy-transfer eligibility path.
- `src/core/srs/scheduler.ts` — existing scheduler plus the `lastAttemptId` recovery marker; no second scheduler.
- `src/core/srs/keys.ts` — namespaced lesson keys isolated from legacy opening keys.
- `src/core/learning/content-validation.ts` — legal-recapture and declared-sequence material checks.
- `src/data/curriculum.ts`, `src/data/content.ts`, existing locale files and `src/ui/app.ts` — bounded content corrections and legacy transfer exclusion.
- `tests/unit/lessons.test.mjs`, `tests/unit/curriculum.test.mjs` and `tests/unit/srs-keys.test.mjs` — positive, negative and recovery fixtures.

Every transition returns `{ state, attempt, effects, ... }`. Normal transitions do not mutate the input `SaveState`. Effects identify changes already incorporated into the returned state; the UI adapter does not replay them.

## 2. Minimal state diagram

```text
teaching presentation
  observation ── explain ──> explanation ── apply ────────> application
      │                         │  │                            │
      └──── experiment ─────────┤  └─ contrast ──> contrast ────┘
                                ▼                     │
                           experiment <───────────────┘

cued presentation ──────────────────────────────────────> application
held-out presentation ──────────────────────────────────> assessment

application / assessment / experiment
  ── legal substantive response ──> response recorded
  ── finalize ──> reflection ── reflect / post-final reveal ──> reflection
                       └────────────── complete ──────────────> completed

active resumable phase ── suspend ──> interrupted [resumePhase retained]
                                      └─ explicit resume ──> original phase
active attempt ── abandon / explicit content restart ──> interrupted [terminal]
```

These are semantic states, not mandatory screens. Illegal input records an `invalid` event without entering first-response evidence. A recorded substantive response must be explicitly retried or finalized; another response cannot silently overwrite it. Unsupported operations on suspended or terminal attempts are rejected.

## 3. Presentation and evidence contract

`presentLesson()` resolves canonical content and requires a stable, globally unique attempt ID, timestamp, allowed cue and actual selection context. Before adding its own exposure it freezes:

- content version, objective, review pool and actual cue;
- exact position and authored family;
- exact novelty and family novelty, kept separate from cueing;
- optional source exercise and review context needed at response time.

The active attempt and exposure are returned in the same cloned `SaveState`. Reloading restores the frozen novelty context rather than recalculating it against the attempt's own exposure. A genuinely new attempt after abandonment sees the earlier exposure and cannot recover observed-new status.

Attempt IDs cannot be reused across exercises, concurrent active records, finalized/completed history, abandonment history or scheduled attempts. Legitimate same-attempt resume and idempotent replay remain supported.

For `neutral-mixed`, the caller must supply `selection.kind: "mixed"`; preceding and recommendation competencies must not overlap the target. Otherwise presentation throws `cue-context-conflict`. This is the minimum context contract, not the future recommendation policy.

Response evidence is deliberately narrow:

| Circumstance | Final outcome / evidence |
|---|---|
| First correct response in unaided application or assessment | `independent` |
| Fully guided, hinted or answer-revealed success | `assisted` |
| Substantive error, retry, then success | `corrected`; durable first response retained |
| Wrong capture judgment | `unsuccessful` |
| Legal move without a supported observation | `unverified`; not asserted to be a chess misunderstanding |
| Illegal move or malformed choice | `invalid`; no first-response or incorrect-move evidence |
| Verified `Bxb7` alternative on `assess-pin-new` | Task satisfied, pin objective not completed; loose-material alternative only |
| Unanswered abandonment without reveal | `skipped`; no review scheduling |
| Unanswered abandonment after reveal | `revealed`; no review scheduling |
| Abandonment after a substantive response | The durable response is finalized through the normal final identity; independent due review may schedule, while non-independent outcomes do not advance mastery |
| Open exploration | Activity/exposure only; no independent assessment credit or successful review advancement |

A pre-response hint or reveal changes resumed neutral/familiar presentation to `contextually-cued`; instruction after a substantive response does not retroactively invalidate that response. Post-final reflection and reveal preserve the frozen response and final outcome. A verified alternative does not advance the hidden target's review interval. Capture-choice metadata credits capture-safety discrimination, not independent tactical move generation.

## 4. Temporal and recovery invariants

Presentation time, first substantive response time, final response time and administrative finalization time are distinct. Delayed retrieval and response-time measurements use the actual response and frozen previous-review context. An immediate response finalized the following day remains immediate reinforcement.

Stable identities:

```text
active attempt:  lesson:${exerciseId}
final evidence:  attempt:${attemptId}:final
completion:      completion:${attemptId}
SRS marker:      state.srs[lessonKey].lastAttemptId === attemptId
```

1. **Presentation exposure is not reusable novelty.** It is written once per position/exercise/source history through `addExposure()` and never resets a frozen context.
2. **Assistance and responses survive reload.** Hint level, answer exposure, substantive errors, invalid-input count, first response, latest response and actual response times are persisted.
3. **Finalization is idempotent.** The final learning ID prevents duplicate learning events; `SRS.lastAttemptId` prevents duplicate scheduling. A repeated finalize returns the identical state with no effects.
4. **Completion is idempotent.** `lessonCompletions` is a journal keyed by attempt. A repeated complete cannot emit a second completion.
5. **Interrupted writes recover in either direction.** Existing learning plus missing SRS schedules once; existing SRS plus missing active final marker finalizes without another increment. A pre-existing completion journal completes the active marker without another completion event.
6. **Final evidence is authoritative.** Recovery reconciles a stale active projection to the existing final event rather than combining incompatible response/outcome fragments.
7. **Abandonment is terminal for that attempt.** Resume and same-ID presentation reject it. A new attempt ID uses current exposure history.
8. **Content is not silently reinterpreted.** A version or position mismatch rejects resume/finalization. Explicit restart requires a new attempt ID and retains a stable `content-restart` interruption record.
9. **Old v1 backups remain readable.** Missing lesson completions default to an empty journal; legacy opening and lesson SRS keys are not rewritten.

### Backup conflicts

For the same lesson attempt and context, merge retains maximum pre-response assistance counters, the earliest first response, retry evidence, response snapshots, finalized state, terminal abandonment and the completion journal. Contradictory first/final responses set `responseConflict`; an unfinalized conflict cannot later manufacture `independent` evidence.

A context mismatch sets `contextConflict` and safely interrupts the active record. Existing learning events are not deleted. Post-final answer exposure is distinguished by `LessonResponse.answerRevealedBefore`; it does not turn an established independent final response into assisted evidence during merge.

When the same learning ID has contradictory outcomes, the primary record uses the weaker outcome. The non-selected raw record receives a deterministic content-hash secondary ID and `mergeConflictOf`, and is excluded from understanding, recall, retention and transfer aggregates. Repeating the merge does not add another copy. Conflicting SRS records for the same finalized attempt likewise select the lower correct/mastery interpretation.

## 5. Content-contract corrections

### Pawn fork

The actual legal replay is:

```text
e5 Nxe5 Nxe5 Bxe5
final FEN: r1bqk2r/pp2pppp/5n2/2p1b3/8/2N5/PPPP1PPP/R1BQKB1R w KQkq - 0 3
```

`transfer-fork-1` is **content version 2**. Its English, Chinese, French and Dutch copy describes genuine fork geometry and the exchange, not guaranteed material gain or an inability to save both targets.

### Royal fork and legacy selection

`fork-royal-apply` uses `material-after-declared-reply`: only `Nc7+ Ke7 Nxa8` and its +5 material delta are claimed. `transfer-fork-2` remains the `Qxc7` teaching contrast. Its inherited `transferEligible: false` is honored by the actual legacy `selectTransferCandidate` path, without rewriting historical attempt IDs or outcomes.

### Capture-choice assessment

All positive and negative capture fixtures use the same neutral question after naming the displayed candidate:

> Does this capture gain material after accounting for an immediate legal recapture?

The declared reply is not present in the pre-response task. `legalRecaptures()` enumerates legal captures on the candidate's destination. Current fixtures verify:

- `assess-loose-new`: no legal recapture;
- `assess-defended-new`: `cxb4`;
- `assess-capture-defended-3`: `fxg5`.

A positive claim with an unexamined legal recapture produces `unexamined-legal-recapture`. A negative claim must name an actual recapture and use the exact material delta after only that declared line. `tactics.safety-counting` is explicitly narrowed to **capture-safety discrimination**, not independent move generation or general attacker/defender counting.

## 6. Assessment reachability and exhaustion

Application and assessment presentation do not require pre-existing competency evidence. Guided success, assisted success, failed application and unsuccessful held-out consumption remain distinct records.

`remainingAssessmentSupply()` reports only exact-unexposed positions from families with no exposure. It is a supply query, not a recommendation algorithm. The three authored safety families shrink to two after one family is consumed and eventually return `status: "exhausted"`; this is missing assessment opportunity, not evidence of learner weakness. No positions were added to disguise finite supply.

## 7. Positive and adversarial fixtures

`tests/unit/lessons.test.mjs` contains **33 behavior tests** covering:

- every authored instructional edge, invalid transitions and response overwrite rejection;
- no-prior-evidence access, frozen novelty, exact/family exposure and neutral-context forgery;
- guided/hint/reveal assistance, illegal input, correction and the `Bxb7` alternative;
- neutral capture prompts and a false positive claim with an actual unexamined recapture;
- hint/suspend/reload, response/final/completed recovery and duplicate submission;
- both learning/SRS interruption orders and completion-journal recovery;
- durable first responses after retry → abandon and independent response → abandon;
- global attempt-ID collision prevention across active and historical records;
- open exploration exclusion from independent evidence and review advancement;
- controlled-time response classification across a next-day finalization boundary;
- cue/family novelty separation and context-sensitive suspended presentation;
- pre-response hint/reveal cue reconciliation without retroactive post-response downgrade;
- authoritative final-event recovery and capture-choice metadata;
- old/new backup round-trip, outcome/context/response conflicts, terminal abandonment and conservative SRS merge;
- assessment exhaustion and the actual legacy transfer selection path.

Existing curriculum, SRS-key, chess, learning, recovery, localization and browser regressions remain in the full suite.

## 8. Final clean-package verification

Commands:

```sh
node -e "require('node:fs').rmSync('dist', { recursive: true, force: true })" && npm run verify
git diff --check
git status --short
```

Observed final results:

- TypeScript and production build passed; **38 modules**, main bundle **574.11 kB**, gzip **192.32 kB**.
- Unit tests: **138/138 passed**, including the **33** Phase 1B behavior tests.
- Static HTTP smoke: **passed** at `/sample-repository/`, with Stockfish WASM and manifest icons served.
- Browser regression: **112/112 passed**, comprising 56 Chromium and 56 WebKit tests. This includes the playable Phase 1C scenarios and existing Play/offline regressions.
- Clean offline package: **63 assets**, cache **`80e742eefc2d`**. Removing generated `dist/` before verification eliminated stale hashed bundles.
- Non-fatal existing Vite warning: `./styles.css doesn't exist at build time, it will remain unchanged to be resolved at runtime`; runtime styles are in `public/styles.css`.
- Non-fatal build warning: the main bundle exceeds 500 kB.
- Non-fatal Playwright warning: `NO_COLOR` is ignored because `FORCE_COLOR` is set.

**Phase 1B corrective closure gate: passed on the evidence above. The playable interface and its acceptance evidence are documented in Phase 1C.**

## 9. Remaining uncertainty and deferred work

- Automated browser accessibility checks are not screen-reader certification, and test completion does not establish educational efficacy.
- `LessonResponse.targetCompetencies` and `alternativeCompetencies` are raw evidence only. Projection, confidence and current/peak competency calculations remain Phase 1D.
- Today composition, session advancement consumption, recommendation diversity and Blunder Bank referral remain Phase 1E.
- Backup merge is deliberately small and deterministic, not a general distributed synchronization protocol. Finer phase ordering may require a future event history if multi-device editing becomes a requirement.
- The authored family labels and finite assessment pool remain human-reviewed instructional metadata, not proof of cognitive similarity or unlimited transfer measurement.
