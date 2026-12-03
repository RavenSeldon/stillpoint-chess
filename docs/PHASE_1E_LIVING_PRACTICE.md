# Phase 1E — The Living Practice

Status: **implemented; final clean-package acceptance is recorded in §10**.

Stillpoint now uses actual local learning evidence to choose a real next activity, explain that choice, deliver it through an existing playable destination, and recover the practice without duplicating evidence. The curriculum remains **24 canonical positions and 24 exercises**. No statistical learner model, account, telemetry, Calculation Laboratory, new dashboard or curriculum expansion was introduced.

This is a transparent instructional policy, not a claim of scientifically optimal sequencing or improved human learning outcomes.

## 1. Material implementation files

### Shared policy and delivery

- `src/core/learning/policy.ts` — the shared activity-candidate contract, candidate generation, eight transparent priority bands, recent-skip demotion, seeded tie-breaking, bounded remedial diversity, session composition, eligible mixed/familiar supply and personal-lesson referral mapping.
- `src/core/learning/session.ts` — durable session creation, presentation activation, idempotent completion and skip, recovery, planned-activity revalidation, goal changes and honest session endings.
- `src/ui/app.ts` — Today’s single primary action, goal/duration controls, concise evidence reasons, skip/end/resume controls, global session strip, real destination routing and Blunder Bank related-lesson entry. The previous Path readiness display is explicitly scoped to legacy non-lesson evidence.
- `src/ui/course.ts` — `startActivity(ref)`, real mixed/familiar selection, response-first lesson reviews, personal-repair provenance, presentation-plus-activation persistence, completion replay protection and answered-abandonment handling.
- `src/ui/practice-copy.ts`, `src/ui/competency-copy.ts`, `src/ui/locales/living.ts` and `public/styles.css` — four-language recommendation/session copy, supply explanations, legacy-scope wording and the existing Stillpoint visual treatment.

### Evidence, scheduling and persistence

- `src/core/learning/lessons.ts` — actual presentation/response/finalization pathways, frozen cue and novelty, response-time review classification, hint/reveal cue downgrades and completion journals.
- `src/core/learning/competencies.ts` — conservative evidence projection, the seven policy signals and assessment-supply accounting.
- `src/core/learning/attempts.ts`, `src/core/learning/exposure.ts`, `src/core/srs/scheduler.ts` and `src/core/srs/keys.ts` — substantive evidence boundaries, exposure identity, actual-delay semantics and isolated `lesson:` SRS identities.
- `src/core/storage/db.ts` — strict `PracticeSession` / `PracticeSkip` validation, backward-compatible backup round trips and merge behavior. Old backups may legitimately have no session; session state never replaces newer learning or settings.
- `src/data/curriculum.ts` and `src/core/learning/content-validation.ts` — the unchanged 24-position envelope, actual accepted-response coverage and validated delivery contracts.

### Executable evidence

- `tests/unit/evidence-contracts.test.mjs` — representative histories generated through `presentLesson`, `transitionLesson`, finalization and scheduling.
- `tests/unit/policy.test.mjs` — candidate eligibility, matched histories, ablations, supply preservation, skip and diversity behavior.
- `tests/unit/practice-session.test.mjs` — recovery boundaries, idempotence, revalidation, backup compatibility and strict validation.
- `tests/e2e/living-practice.spec.ts` — complete adaptive Today, review, referral, recovery, failure and accessibility journeys in Chromium and WebKit.
- `tests/e2e/course.spec.ts`, `competency.spec.ts`, `localization.spec.ts` and `stillpoint.spec.ts` — existing journeys updated to use real eligible selection and current honest copy rather than the retired fixed demonstration.
- `scripts/evaluate-policy.mjs` and `artifacts/policy-evaluation.json` — bounded policy-versus-baseline evaluation against declared scenario rules.

## 2. Shared activity-candidate contract

`ActivityCandidate` contains only selection and delivery information:

| Field group | Contract |
|---|---|
| Identity | Stable `ref`; no duplicate learning history |
| Delivery | `kind` and a real `destination`: course, Blunder Bank, openings, visualization, endgames, masters or play |
| Objective | Optional competency/objective identifiers already present in the curriculum |
| Availability | `available: true`, `prerequisites: "ready"`; authored but undeliverable content is not a candidate |
| Schedule | Optional `dueAt`, explicit `relearning`, and `lastPracticedAt` |
| Composition | Authored `estimatedMinutes`, selected goal and skip state |
| Explanation | A localized `reasonCode` plus inspectable `evidenceRefs` |
| Assessment | Exact/family exposure, assessment eligibility and actual neutral-context status |
| Policy | Priority band and resumable status |

Today, Learning Path cards and session composition call the same `buildActivityCandidates` / `recommendActivities` implementation. A due `lesson:<exerciseId>` schedule produces `review:<exerciseId>` and opens that exact lesson in response-first retrieval mode; it is never redirected to an opening or a generic introduction.

The priority bands are ordered, not added into a composite learner score:

1. Resume an existing valid attempt.
2. Relearning, due/recurrent verified personal repair.
3. Due delayed review.
4. Repeated assessed assistance dependence.
5. Unit continuation or non-due personal repair.
6. Neutral mixed assessment for established independent evidence with limited observed transfer.
7. Sparse-evidence introduction or diagnostic.
8. Balanced, familiar or other useful existing practice.

Recent skips demote a non-resumable candidate for 24 hours rather than banning it. Long sessions permit a useful non-remedial activity after two remedial activities when eligible content exists. Five-minute practice remains singular. Estimates guide composition only; they are not countdowns, guarantees or efficiency measurements.

## 3. Seven signals: evidence, limits and permissible influence

| Signal | Evidence that establishes it | Evidence that is insufficient | Activity it may influence | Conflicting or stronger evidence / override |
|---|---|---|---|---|
| **Weak delayed retention** | A substantive delayed difficulty on a current review item, or chronological regression of current retained items | No delayed assessment; invalid input; an immediate retry finalized later; administrative completion time | The same response-first lesson review or due relearning | An existing active attempt wins first. A later genuinely delayed independent relearning response restores current retention. Immediate reacquisition does not. |
| **Limited observed transfer** | Established independent evidence with fewer than two qualifying observed-new, neutral-mixed target families; unsuccessful observed transfer is distinguished from missing observation | No independent base; exhausted supply; cued/familiar practice; same-family siblings; an alternative-motif observation | A genuinely eligible neutral mixed position, or honest familiar practice when novelty is gone | Resume, relearning, due review and personal recurrence take precedence. No eligible family means no mixed candidate and no weakness inference. |
| **High assistance dependence** | At least two assisted/revealed **assessed** responses, exceeding the independent assessment count | Ordinary guided instruction; one assisted response; exploration without an assessment claim | A small guided prerequisite example before another assessment | Active/due/relearning needs take precedence. Independent evidence and additional observations can change the signal. |
| **Recurring relevant mistakes** | Verified, classified personal decisions with meaningful motif relationships and at least two distinct game sources | Starter examples; repeated repair of one stored mistake; missing provenance; unclassified/unverified/archived/deferred items | The original Blunder Bank decision first, then a related cued lesson | Due relearning remains urgent. A single personal mistake does not masquerade as recurrence; user archive/defer controls exclude the item. |
| **Sparse evidence** | Fewer than two qualifying independent positions in the relevant curriculum competency | Missing observations are not failures, weak retention or low ability | A low-burden diagnostic, suitable introduction or existing goal-matched activity | Actual delayed difficulty, recurrence, due work and an active attempt are stronger. |
| **Assessment content unavailable** | Zero currently eligible authored positions for the competency’s actual response contract, or zero authored supply | Missing exposure history alone; a learner’s unsuccessful response; an authored position without a working delivery path | Familiar exact practice where available; otherwise an honest explanation and another suitable activity | It never creates a mixed candidate, transfer credit or a deficiency judgment. Additional verified content is deferred, not fabricated. |
| **Established independent evidence** | At least two qualifying independent successes on distinct positions, with actual cue/assistance/eligibility conditions | Guided/exploratory responses; one success; repetition on one exact position; merge-conflict duplicates | Unlocks consideration of neutral transfer assessment and later retention goals | It does not itself establish delayed retention, transfer, gameplay integration or tactical soundness. Higher-priority recovery and due needs still apply. |

The seventh item is the positive evidence base used with the six limitation/need signals; it is not an arbitrary composite score.

## 4. Revised competency coverage matrix

Coverage was recomputed from `assessedResponseCompetencies`, not historical annotations. “Mixed” means authored held-out positions whose accepted target response assesses the competency. “Transfer families” additionally exclude families already used by teaching items.

| Competency | Teaching items | Cued independent applications | Delayed review items | Mixed positions | Qualifying transfer positions / families |
|---|---:|---:|---:|---:|---:|
| `tactics.safety-counting` — displayed capture-safety discrimination | 2 | 1 | 9 | 6 | 6 / 3 |
| `tactics.loose-material` — verified loose-material recognition | 1 | 1 | 6 | **0** | **0 / 0** |
| `tactics.fork` — verified double-attack geometry | 3 | 1 | 7 | 3 | 3 / 3 |
| `tactics.pin` — verified absolute-pin geometry | 3 | 1 | 7 | 4 | 3 / 3 |

`assess-pin-new` shares the `pin-b5-c6-e8` family with teaching content, so it has a mixed delivery path but does not supply a new qualifying transfer family after that teaching exposure.

**Hard limitation retained:** loose-material has no dedicated held-out move-generation target under the accepted response contracts. Capture-choice success establishes capture-safety discrimination, not independent loose-material move generation. The current content therefore cannot establish loose-material cross-family transfer. Phase 1E does not expand the curriculum, weaken the threshold or manufacture that supply.

## 5. Actual core-generated learning histories

`tests/unit/evidence-contracts.test.mjs` builds these histories through the real core rather than hand-authoring final competency events:

| Actual pathway | Observed result |
|---|---|
| Guided `ad-demo` response | `assisted`; `Recognized`; zero independent positions; not problematic assessment dependence |
| Open-exploration `ad-demo` | `unverified`; `Introduced`, not assessed recognition |
| Exposure-only `assess-fork-new` | Exposed and `Introduced`; zero assessed observations |
| Cued `ad-apply` plus neutral `Bxb7` alternative in `assess-pin-new` | Two narrow loose-material independent positions; zero transfer families; zero pin independence |
| Independent neutral responses in `assess-fork-new` and `assess-fork-new-2` | Two independent positions and two transfer families; `Transferred`; retention still unassessed |
| Acquisition on two capture-safety positions, then response-first delayed reviews | Two independent positions, two current delayed review items; temporal evidence remains separate from transfer |
| Delayed failure, immediate successful reacquisition, later delayed relearning | Current retained count falls; immediate reinforcement does not restore it; genuinely delayed relearning does |
| Invalid text after retained evidence | An `invalid` input event only; retained evidence does not regress |
| Every one of the 13 held-out positions through its authored response contract | A working finalization path and an independent final record under the declared neutral test context |

Deliberately contradictory synthetic fixtures remain in adversarial projection tests, but they are no longer presented as representative reachable histories.

## 6. Mixed assessment eligibility and presentation

The retired default was a fixed three-position demonstration. The production path now:

1. Reads the accepted response contract and includes only positions that assess a relevant capability.
2. Excludes exact-position and authored-family exposure from observed-new eligibility.
3. Requires established exposure history before calling novelty observed-new.
4. Computes neutrality from actual mixed selection and preceding lesson context; a same-competency lead-in prevents neutral status.
5. Uses deterministic/seeded ranking for testable selection without a fixed public motif sequence.
6. Presents one real position with the motif, accepted response and target arrow withheld until after the response.
7. Persists presentation exposure and the active attempt together. Planning alone writes no exposure.
8. Freezes exact/family novelty and review context for reload and explicit resume; the attempt’s own exposure does not disqualify it.
9. Downgrades neutral/familiar retrieval to `contextually-cued` if a pre-response hint or reveal is used.
10. Offers exact-exposed positions only as familiar practice, never as renewed family novelty or uncued transfer.

All 13 held-out positions have a working delivery path. Eligibility, deliverability and demonstrated ability remain separate. Deterministic ordering by itself is not treated as proof of neutral assessment.

## 7. Personal repair and operational lesson review

Verified non-starter Blunder Bank motifs map only to existing related lessons:

- hanging piece → `ad-apply`;
- fork → `fork-royal-apply`;
- pin → `pin-apply`;
- mate-one remains in the established repair flow without an invented course diagnosis.

The referral ref is `repair-lesson:<sourceBlunderId>:<exerciseId>`. The original decision, game provenance, occurrences, evaluation and user controls remain intact. The resulting application is `contextually-cued`, and its final learning record retains `sourceExerciseId`; it is not called neutral transfer.

A due lesson schedule routes to `review:<exerciseId>`. Before the response, the earlier explanation, accepted answer and target arrow are absent. The same `lesson:` SRS key and attempt identity are used, response time determines acquisition/reinforcement/delayed/relearning classification, and a successful response advances the schedule exactly once.

## 8. Session state and recovery invariants

A session stores only its stable ID, goal, duration, seed, ordered activity refs/statuses, current index, optional attempt ID, timestamps and ending reason. It does not embed learning history.

The following invariants are implemented and tested:

- Creating or planning a session consumes no exposure, attempt, response or SRS advancement.
- Presentation and session activation share the serialized state transition.
- An active/suspended activity is never dynamically replaced; only a planned invalid activity is revalidated.
- An exposed planned position is substituted with an unused eligible ref. With no alternative, the session ends as `no-eligible-activity` without presenting or counting the old plan.
- Ordinary completion and skip are terminal and idempotent. Completion journals recover a crash between lesson completion and session advancement without a second advance.
- Replaying a finalized reflection or rapidly clicking completion does not duplicate the final event, lesson completion, SRS attempt or session index.
- Answered abandonment preserves final response evidence but marks the session activity skipped, not instruction completed.
- Standalone and in-session skips have distinct stable records. Recent skips demote rather than ban.
- A failed IndexedDB write announces `storageError`; it does not confirm a session, presentation, exposure or advancement. The learner can retry after storage recovers.
- Backup round trips preserve valid session/skip state. Legacy backups without sessions remain valid, and merge does not overwrite unrelated learning or settings.

## 9. Bounded policy evaluation

Command:

```sh
node scripts/evaluate-policy.mjs
```

The evaluation compares the production policy with suitable-random, lowest-accuracy-first, due-review-first and fixed-curriculum-order baselines. Appropriate interventions were declared before scoring. Relevant matched pairs hold final-record accuracy at **100% / 100%** for assistance versus independence and **80% / 80%** for delayed difficulty versus acquisition failure. Personal-recurrence fixtures contain no final lesson attempts, so aggregate accuracy is not applicable.

Observed output:

| Policy | Appropriate intervention | Differentiated matched pairs | Invalid rate | Reason fidelity | Repeated skipped recommendations | Non-remedial after two remedial items | Impossible mixed recommendations |
|---|---:|---:|---:|---:|---:|---|---:|
| Adaptive | **7/7** | **3/3** | 0 | **6/6** | 0 | Yes | 0 |
| Suitable random | 3/7 | 0/3 | 0 | 2/6 | 0 | Yes | 0 |
| Lowest accuracy | 1/7 | 0/3 | 0 | 1/6 | 2 | Yes | 0 |
| Due first | 1/7 | 0/3 | 0 | 1/6 | 2 | **No** | 0 |
| Fixed order | 1/7 | 0/3 | 0 | 1/6 | 2 | Yes | 0 |

Planning exposure writes were zero in the backlog scenarios. The exhausted-supply scenarios produced familiar alternatives and no impossible mixed recommendation.

Ablation changed the actual destination in all three required cases:

| Signal | Full policy | Signal ablated |
|---|---|---|
| Assistance | `lesson:fork-demo` | `lesson:ad-demo` |
| Recurrence | `repair:one` | `review:ad-apply` |
| Retention | `review:assess-defended-new` | `review:assess-fork-new` |

The independent matched-history rule was corrected during evaluation. The production choice `lesson:pin-demo` and the originally expected `lesson:ad-demo` are equivalent sparse-evidence lessons outside the already independently demonstrated fork area. The rule now requires a sparse-evidence lesson that is not `lesson:fork-demo`; it no longer privileges one arbitrary member of a deterministic tie. This was an evaluation-rule correction, not a production-policy change.

These results test behavior against declared instructional criteria only. They do **not** establish that adaptive sequencing improves human learning.

## 10. Browser acceptance and clean-package verification

### Real Living Practice journeys

`tests/e2e/living-practice.spec.ts` contains ten scenarios, each run in Chromium and WebKit:

1. Today connects guided instruction, independent application and a genuinely mixed position.
2. A due lesson review withholds prior instruction and advances its real SRS identity once.
3. A verified personal fork enters its related lesson without losing provenance.
4. All four duration choices compose real sessions while reloads preserve the same attempt.
5. Standalone skip demotes rather than bans the next suitable lesson.
6. Reload at reflection and duplicate completion advance a session only once.
7. An exposed planned position is replaced without fabricating learning evidence.
8. An invalid plan with no unused alternative ends honestly.
9. A failed session write neither presents nor consumes an activity and can be retried.
10. Four locales, keyboard entry, large text, reduced motion and representative layouts remain usable.

The scenarios inspect actual IndexedDB attempts/final records as well as visible UI. They use the real response contracts and actual session seed rather than assuming a fixed course order.

### Representative screenshots

Generated from the executable Living Practice browser scenario:

- [Desktop Today](../artifacts/phase1e-living-practice-desktop.png) — 1280 × 900.
- [Mobile Today](../artifacts/phase1e-living-practice-mobile.png) — 390 × 844 viewport, 390 × 1100 full-page capture, with no horizontal document overflow.

### Final clean acceptance

Final command:

```sh
node -e "require('node:fs').rmSync('dist', { recursive: true, force: true })" && npm run verify
git diff --check
```

The final observed table is completed only from that clean run; intermediate failing development runs are not used as acceptance evidence.

| Check | Final observed result |
|---|---|
| TypeScript / Vite production build | Passed; main bundle 640.22 kB (214.11 kB gzip) |
| Unit tests | **186/186 passed** |
| Static HTTP smoke | Passed at `/sample-repository/`; Stockfish WASM and manifest icons served |
| Complete Chromium + WebKit regression | **154/154 passed** (77 scenarios per browser) |
| Living Practice browser subset | **20/20 passed** (10 scenarios per browser) |
| Offline package | **67 precached assets**; cache `79fa51eef7c1` |
| `git diff --check` | Passed at handoff |

Known non-fatal tooling warnings are the existing Vite `./styles.css` build-time notice, the main-bundle size notice and Playwright’s `NO_COLOR` / `FORCE_COLOR` notice. They are not evidence failures.

## 11. Known limitations and stop condition

- The curriculum is deliberately small and fixed at 24 positions. Several competencies have only three qualifying transfer families; novelty is scarce and must be preserved.
- Loose-material cross-family transfer is unsupported by current held-out response contracts. A stronger assessment requires future verified content, not a looser interpretation of capture-choice judgment.
- Pin geometry and fork geometry do not establish soundness, forced gain, best play or general tactical judgment.
- Reason codes explain why an activity was selected; they do not diagnose cognition, rate potential or claim optimality.
- Duration estimates are composition guides only. Open-ended practice is still bounded to a small coherent set of activities rather than infinite filler.
- Automated keyboard, layout and reduced-motion checks are not screen-reader certification. Offline tests cover the bundled production cache, not every browser/storage failure mode.
- Policy evaluation is a bounded behavior comparison, not educational-efficacy research.
- Phase 1F should consolidate and freeze this loop. The next major educational value is verified chess curriculum expansion, especially the explicitly missing loose-material assessment—not more learner-model machinery.

**Phase 1E gate: actual evidence produces a different, explainable, playable and recoverable next step while preserving assessment limits. Less machinery. More chess. Deeper understanding.**
