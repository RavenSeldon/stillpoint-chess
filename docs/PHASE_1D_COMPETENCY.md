# Phase 1D — Competency evidence

Status: **implemented and verified at the Phase 1D boundary**. The existing Learning Path now summarizes what lesson responses actually demonstrate, under which cue and novelty conditions, and what remains unobserved. The curriculum remains **24 canonical positions and 24 exercises**.

This is a provisional curriculum evidence projection, not a calibrated rating, a cognitive diagnosis or evidence of educational efficacy. Phase 1E adaptive session composition, recommendation ranking, eligible-pool selection and Blunder Bank referrals are **not implemented**.

## 1. Implementation files and evidence consumers

### Shared interpretation and projection

- `src/core/learning/competencies.ts` — competency definitions, response-to-competency mapping, independent/retained/transferred/integrated evidence, chronological regression, current and historical peaks, assessment availability and the minimal Phase 1E signal interface.
- `src/core/learning/attempts.ts` — shared outcome, substantive-evidence and independence predicates; durable first/latest response and lesson context types.
- `src/core/learning/patterns.ts` — rule-verified geometric pattern predicates used where a tactical claim requires demonstrated geometry.
- `src/core/learning/lessons.ts` — authored task evaluation and durable lesson evidence; the actual response, cue, exact/family novelty and assistance state remain separate.
- `src/data/curriculum.ts` — the unchanged 24-position instructional envelope, authored response contracts, family identities and held-out supply.

### Other consumers audited and kept coherent

- `src/core/learning/engine.ts` — `buildLearningEvidence`, readiness collection and recent-change summaries exclude curriculum lesson records from legacy opening/Blunder Bank totals. The same lesson event is projected by competency evidence once, not counted again as a legacy opening, repair, retention or transfer observation. Existing non-lesson records retain their established interpretation.
- `src/core/storage/db.ts` — validation, backup round trips and deterministic merge preserve attempt IDs, explicit outcomes, lesson response/context metadata and completion journals. `mergeConflictOf` secondary records preserve raw conflicts but do not enter assessed evidence.
- `src/core/srs/keys.ts` and `src/core/srs/scheduler.ts` — strict `lesson:` keys remain isolated from opening SRS keys; `lastAttemptId` supports exactly-once recovery. Delay uses the actual response timestamp, not administrative finalization time.
- `src/core/learning/exposure.ts` — observed exact/family novelty and transfer eligibility remain distinct from outcome and cue context.
- `src/ui/app.ts` — the existing Learning Path consumes `buildCompetencyProfile`; Today and existing readiness consumers continue to use `buildLearningProfile`. Blunder Bank history remains available through its established paths without treating lesson completion as a gameplay referral or integration signal.
- `src/ui/competency-copy.ts`, `src/ui/locales/living.ts` and `public/styles.css` — qualitative evidence, counts, supply limits, regression, historical peaks, one next-practice direction and progressive disclosure in English, Simplified Chinese, French and Dutch. No additional dashboard was created.

No second learner model or statistical inference engine was introduced.

## 2. Competency definitions and response mapping

The stable competency IDs remain in `competencies.ts`. Their learner-facing descriptions and advancement text now match the demonstrated task. In particular:

- `tactics.safety-counting` means **capture-safety discrimination** for a displayed candidate after a verified immediate recapture; it does not mean independent move generation.
- `tactics.loose-material`, `tactics.fork` and `tactics.pin` describe observed move or geometry recognition without claiming tactical soundness, forced gain or strategic superiority.
- Retention, transfer and gameplay integration are separate advancement questions for every applicable definition.

`competencyIdsForAttempt` maps the **actual evaluated response**, not merely the authored objective:

| Actual response | Evidence mapping |
|---|---|
| Successful `capture-choice` | `tactics.safety-counting` only; no loose-material move-generation credit |
| Verified target fork or absolute-pin move | Corresponding geometric competency only; no soundness/forced-gain inference |
| Verified `Bxb7` alternative in `assess-pin-new` | Narrow loose-material observation; no pin credit and no hidden-pin objective completion |
| Other authored alternative | Only its verified `alternativeCompetencies`; it does not borrow the target competency or target-family transfer credit |
| Unsuccessful authored target response | Relevant target context, but no independent success |
| Unresolved legal response | `unverified`; neither demonstrated correctness nor a demonstrated misconception |
| Guided or open-exploration response | Exposure/introduction at most; never independent assessment, retention or transfer |
| Non-lesson opening, visualization, calculation, endgame or study response | Existing area-specific competency mapping remains intact |

For lesson independence, the durable response must be an independent success, satisfy its actual target/alternative task, be assistance-eligible and assessment-eligible, and not be guided or open exploration. For non-lesson tactical claims requiring geometry, `demonstratedPattern` must verify the relevant pattern.

## 3. Provisional evidence contract

The projection exposes qualitative states `Unexplored`, `Introduced`, `Recognized`, `Independent`, `Retained`, `Transferred` and `Integrated`, together with concrete counts. These are curriculum labels, not mastery percentages.

| Dimension | Provisional rule | Deduplication / exclusions |
|---|---|---|
| Independent | At least **2 qualifying independent successes on distinct positions** | Exact position identity; repeated attempts on one position count once |
| Retained | At least **2 qualifying delayed independent responses on distinct review items** | Review-item identity; immediate responses finalized later do not qualify |
| Transferred | Independent evidence plus at least **2 neutral-mixed, observed-new target successes from distinct eligible authored families** | Authored family identity; same-family siblings, family-familiar, motif-cued and alternative-motif responses do not qualify |
| Integrated | Appropriate independent evidence from **actual gameplay** | Lesson completion, endgame drills and non-recurrence do not manufacture integration |

A delayed independent response may also qualify as an independent observation, but its exact position enters the independence set only once. Its delayed review-item and transfer-family sets are computed separately. Transfer can therefore be established before long-term retention.

`evidenceStrength` is qualitative: `sparse`, `growing` or `multi-context`. The UI deliberately uses observations and counts rather than an uncalibrated confidence percentage. Missing metadata is unknown for claims requiring it, not automatically negative evidence.

## 4. Current, peak and chronological regression semantics

Attempts are ordered by their actual response timestamps.

- `retained` is the historical set of review items with a qualifying delayed independent success.
- `currentRetained` replays delayed observations chronologically. A later `unsuccessful`, `corrected`, `assisted` or `revealed` response removes that review item from current retained evidence; a later qualifying `relearning` success restores it.
- `invalid`, `unverified` and `skipped` records do not masquerade as chess failures and do not remove retained evidence.
- `regressed` means current retained items are fewer than historically retained items. It weakens current retention without deleting prior independent positions or transfer families.
- `state` is the current v2 interpretation. `peakState` preserves the highest applicable historical interpretation; `versionTwoPeak` retains prior v2 delayed success even when current retention has regressed.
- Explicit pre-lesson independent evidence retains a **v1 historical peak** even if it lacks newer `demonstratedPattern` metadata. Such a record does not silently lose its old accomplishment, but it also does not satisfy stricter v2 independence. `peakInterpretationVersion` identifies whether the displayed peak uses v1 or v2.
- Same-ID raw response conflicts retain conservative primary evidence and a `mergeConflictOf` secondary record. Only the primary enters aggregate or competency counts; the first and corrected responses of one attempt never become two independent observations.

No forgetting curve or probabilistic learner model is inferred.

## 5. Assessment supply and minimal Phase 1E interface

`assessmentAvailability` reports four different things:

1. **Authored supply** — held-out positions and families whose actual response contract assesses the competency.
2. **Eligible supply** — authored positions not consumed by exact-position or same-family exposure history.
3. **Deliverable supply** — eligible positions reachable through the current fixed mixed demonstration.
4. **History status** — whether exposure tracking was established; absent history is not promoted to observed-new proof.

The status is `available`, `not-playable` or `exhausted`. Exhausted novelty or authored-but-undeliverable content is explicitly not demonstrated learner weakness. The learner-facing supply line separates authored, eligible and currently playable positions.

The mixed demonstration still contains only:

```text
assess-defended-new → assess-fork-new → assess-pin-new
```

The curriculum contains **13 held-out positions**, but they are not all operationally reachable through this fixed sequence. Phase 1D does not add adaptive eligible-pool selection.

For Phase 1E, each projection exposes inspectable boolean signals:

- `sparseEvidence`
- `establishedIndependent`
- `weakDelayedRetention`
- `limitedObservedTransfer`
- `highAssistanceDependence`
- `recurringRelevantMistakes`
- `assessmentContentUnavailable`

It also exposes one `nextPractice` direction and the supply object. These are inputs for a future policy, **not** a recommendation ranking, fairness policy, session composer or Blunder Bank referral implementation.

## 6. Learner-facing presentation

The existing Learning Path shows, per competency:

- concise observed-capability description and qualitative evidence strength;
- independent-position, delayed-review and transfer-family observations where relevant;
- current regression and v1 historical-peak explanations;
- authored/eligible/currently playable assessment supply and its limitations;
- one appropriate next-practice direction;
- a collapsed **Why this state?** section with counts, success criteria, provisional advancement evidence and useful reinforcement.

Raw IDs, family identifiers, merge markers and internal threshold calculations are not shown in ordinary learner-facing copy. Lesson completion is not presented as certified mastery.

## 7. Adversarial and browser verification

### Unit fixtures

`tests/unit/competency-evidence.test.mjs` contains all **17 required adversarial fixtures**:

1. Capture judgment versus loose-material generation.
2. Fork geometry without sound-tactical-judgment overclaim.
3. `Bxb7` narrow alternative evidence without pin credit.
4. One response below the two-position threshold.
5. Same-position repetition deduplication.
6. Same-family siblings below transfer.
7. Neutral family-familiar versus motif-cued/new-family context.
8. Guided/exploratory conflicts without independence.
9. Assisted correction preserving the original response.
10. Immediate response with delayed administrative finalization.
11. Transfer before retention.
12. Delayed regression and successful relearning.
13. Exhausted/undeliverable supply without weakness inference.
14. Legitimate v1 historical meaning.
15. Merge-conflict secondary exclusion.
16. No lesson/legacy double counting.
17. Lesson/opening SRS isolation.

`tests/unit/lessons.test.mjs`, `living-learning.test.mjs`, `learning.test.mjs`, `srs-keys.test.mjs` and `localization.test.mjs` retain merge, backup, scheduling, legacy aggregate and four-language regressions under the v2 contract.

### Browser assertions

`tests/e2e/competency.spec.ts` has **4 scenarios × Chromium/WebKit = 8 passing tests**:

- a real fixed mixed journey distinguishes capture safety, fork evidence and the `Bxb7` loose-material alternative while leaving pin unobserved;
- transfer before retention and later delayed regression remain distinct;
- eligible-but-undeliverable and exhausted supply are not shown as weakness;
- an older explicit accomplishment is labelled as a v1 historical peak.

The suite checks representative learner-facing copy, excludes raw identifiers/uncalibrated percentages, verifies no horizontal overflow and captures actual screenshots. Phase 1C closure remains covered by **17 course scenarios × 2 browsers = 34 tests**, including complete fork/pin journeys, both recovery boundaries, asynchronous write failure/retry and four dynamic-language audits.

## 8. Representative actual screenshots

Generated by the final clean browser run and opened for visual inspection:

- [Desktop Learning Path](../artifacts/phase1d-learning-path-desktop.png) — **1280 × 1000**; real mixed responses show capture-safety, loose-material and fork evidence, supply limits and next-practice directions.
- [Mobile Learning Path](../artifacts/phase1d-learning-path-mobile.png) — **390 × 844**; the same evidence remains readable without horizontal overflow, with the capture-safety heading visible below navigation.

These are application screenshots from executable browser scenarios, not design mockups.

## 9. Clean-package verification

Command:

```sh
node -e "require('node:fs').rmSync('dist', { recursive: true, force: true })" && npm run verify
```

Observed results:

| Check | Result |
|---|---|
| TypeScript / production build | Passed; **39 modules** |
| Main bundle | **595.81 kB**, gzip **199.78 kB** |
| Unit tests | **156/156 passed** |
| Static HTTP smoke | Passed at `/sample-repository/`; **64 precached assets**, Stockfish WASM and manifest icons served |
| Course browser acceptance | **34/34 passed** |
| Competency browser acceptance | **8/8 passed** |
| Complete browser regression | **134/134 passed**: 67 Chromium + 67 WebKit |
| Clean offline package | **64 assets**, cache **`9a50f93ad602`** |

Existing non-fatal warnings remain: Vite reports `./styles.css doesn't exist at build time` although runtime styles are supplied by `public/styles.css`; the main bundle exceeds 500 kB; Playwright reports that `NO_COLOR` is ignored because `FORCE_COLOR` is set.

## 10. Known limitations and stop condition

- Thresholds are provisional curriculum rules, not scientifically validated mastery cutoffs.
- Automated correctness and interface tests do not establish educational efficacy, private cognition or a calibrated chess rating.
- The fixed mixed demonstration is not full mixed assessment; Phase 1E must select from eligible supply before broader availability can be claimed.
- Evidence is sparse by design in this small curriculum. Supply exhaustion must not be converted into deficiency or artificial transfer credit.
- Automated accessibility checks are not screen-reader certification.
- Phase 1E adaptive Today composition, recommendation ranking/diversity, fairness policies and Blunder Bank referrals remain unimplemented. The Calculation Laboratory and any curriculum expansion are outside this phase.

**Phase 1D gate: verified lesson responses produce conservative, inspectable competency summaries without duplicating legacy evidence or deleting legitimate historical accomplishments. Stop at this boundary.**
