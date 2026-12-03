# Phase 1C — Playable lesson experience

Status: **implemented and verified at the Phase 1C gate**. The learner-facing course uses the corrected Phase 1B state machine, the existing chess facade and the existing `BoardView`. The content envelope remains **24 canonical positions and 24 exercises**.

Phase 1D competency projection/confidence and Phase 1E adaptive Today composition, recommendation diversity and Blunder Bank referrals are **not implemented** here.

## 1. Relevant complete files

### Playable interface

- `src/ui/course.ts` — one shared controller for course entry, observation, explanation, bounded experimentation, application/assessment, response feedback, reflection, completion, suspend/resume, exit and abandonment.
- `src/ui/course-copy.ts` — complete English, Simplified Chinese, French and Dutch learner-facing course dictionaries.
- `src/ui/app.ts` — course host integration, serialized persistence adapter, navigation, focus/announcement behavior and page-lifecycle handling.
- `public/styles.css` — board-centered desktop/mobile course layout, visible focus, larger-text support, reduced-motion behavior and all four existing themes.

### Evidence and persistence changes material to this handoff

- `src/core/learning/lessons.ts` and `src/core/learning/attempts.ts` — semantic transitions, durable response evidence, cue/context reconciliation, response-time evidence, abandonment and idempotent finalization/completion.
- `src/core/storage/db.ts` — active attempt, final learning, completion and backup-merge persistence.
- `src/core/srs/scheduler.ts` and `src/core/srs/keys.ts` — existing scheduler reuse, lesson namespacing and `lastAttemptId` exactly-once recovery.
- `src/core/learning/exposure.ts` — actual cue, novelty and legacy transfer-eligibility distinctions.

The detailed core contract and corrective regressions are in [PHASE_1B_STATE_MACHINE.md](PHASE_1B_STATE_MACHINE.md).

## 2. Four units, one implementation

`CourseController` selects authored exercise sequences rather than creating motif-specific interfaces:

| Unit | Authored sequence |
|---|---|
| Attacked and defended pieces | `ad-demo → ad-defended-contrast → ad-apply` |
| Fork geometry | `fork-demo → fork-royal-contrast → fork-royal-apply` |
| Absolute-pin geometry | `pin-demo → pin-relative-contrast → pin-apply` |
| Mixed practice | `assess-defended-new → assess-fork-new → assess-pin-new` |

The first safety unit supports the complete journey from entry to observation, instruction, recapture discovery, independent application, reflection and local review eligibility. The fork and absolute-pin units reuse the same controller and board behavior. Mixed practice presents one neutral position at a time without naming its tactical family before the response.

The workspace keeps the chessboard dominant and combines related semantic phases naturally. It provides a concise task, only the controls needed for the current phase, optional hint/reveal, concrete feedback, continuation and Save & exit / End this attempt controls.

## 3. Board interaction and bounded experimentation

- Existing `BoardView` and `Chess` behavior are reused for tap/click, drag and keyboard-operated squares.
- SAN input is available for move responses and experiments, including capture-choice experiments where the learner is inspecting a line.
- Capture-choice assessment itself requires only a choice between the two material judgments; it does not require board movement.
- Guided experiments allow legal moves for either side, recapture discovery and inspection of a concrete refutation/consequence.
- Experiments are bounded to **four plies** and offer an explicit return to the authored starting position. This is not the deferred arbitrary variation sandbox.
- Exploration produces no independent assessment credit and no successful independent review advancement.
- Illegal input is identified as an input error, not mislabeled as a chess misunderstanding. A legal but unverified response is explicitly described as unverified rather than bad chess.

Before a neutral response, answer-specific targets, continuations and arrows are withheld. Normal square names and piece descriptions remain available. After a response, concrete relationships are shown; after finalization, the authored continuation is available. The verified `Bxb7` alternative receives an explanation of the loose-material relationship actually demonstrated without completing or scheduling the hidden pin objective.

## 4. UI transition and persistence boundary

Normal course operations cross one narrow host boundary:

```text
learner event
  → CourseController operation
  → App serial Promise queue
  → operation(latest SaveState) returns LessonTransition
  → at most one db.write(result.state)
  → commit result.state to the in-memory app state
  → render / announce / restore focus
```

The operation is evaluated **inside** the queue against the latest state, not against a stale click-time snapshot. Rapid actions are disabled while an operation is pending. Informational `effects` describe changes already present in `result.state`; the adapter never replays them as separate writes.

If IndexedDB rejects the write, the new state is not committed as a successful course action. A localized `role="alert"` error is shown and receives programmatic focus; the interface does not claim that the lesson was saved. A later working write can proceed normally.

Course reentry reconciles active attempt status, durable final evidence, reflection and completion journals. A finalized response resumes at its unfinished reflection; a completed position whose successor was not yet presented continues to that successor. These recoveries do not duplicate final evidence, scheduling or completion. Save & exit suspends with the original resume phase; returning requires explicit Resume. Page lifecycle handling avoids treating a post-`pagehide` database close as a learner storage failure.

The dedicated **Lessons** navigation destination is intentional: it is the single course entry point, shared by all four units, rather than a proliferation of unit-specific navigation items.

## 5. Localization and accessibility verification

All new learner-facing strings are present in English, Simplified Chinese, French and Dutch. Automated Chromium and WebKit scenarios cover:

- keyboard-only completion of the first instructional position;
- tap, drag, SAN input and capture-choice controls;
- visible and predictable focus, including feedback and storage-error focus;
- dynamic announcements for the actual action performed;
- non-color-dependent feedback symbols and text;
- larger text, reduced motion and all four themes;
- a **390 px** narrow layout without horizontal overflow;
- no answer leakage through neutral task text, arrows or accessible square labels;
- per-language hints, corrected and unsuccessful responses, unverified input, alternative `Bxb7` feedback, `cxb4` refutations, asynchronous storage errors and successful retry.

This is automated accessibility coverage, **not screen-reader certification** or a substitute for manual assistive-technology testing.

## 6. Browser acceptance code and results

The executable acceptance suite is `tests/e2e/course.spec.ts`: **17 scenarios × Chromium/WebKit = 34 passing course browser tests**. Thirteen core scenarios cover:

1. Complete the safety unit, discover `Nxd4 → exd4`, and independently apply `Qxc4`.
2. Complete `fork-demo → fork-royal-contrast → fork-royal-apply` and `pin-demo → pin-relative-contrast → pin-apply`, including the Black-side relative-pin contrast and application; verify guided, assisted and independent outcomes, reflections, six completion journals and exactly-once review scheduling.
3. Give an incorrect response, retry and correct it while retaining first-response evidence.
4. Keep neutral assessment free of `Nf5` / `Qg5+` disclosure; show post-response relationships and give `Bxb7` only alternative observation credit.
5. Request a hint, perform controlled offline reload, Save & exit, explicitly resume, and abandon after a substantive response; inspect IndexedDB final evidence directly.
6. Double-click finalization and verify one final event and one SRS advancement.
7. Exercise four locales, 390 px layout, larger text, reduced motion and four themes.
8. Exercise tap, drag, SAN and illegal experiment input without creating independent evidence.
9. Complete the first instructional position using only the keyboard and inspect focus/non-color feedback.
10. Inject an IndexedDB `put()` failure, verify announced/focused failure with no active-attempt write, then recover and start normally.
11. Reload after finalization but before reflection/completion; recover without duplicating evidence or completion.
12. Reload after completion but before presenting the next position; continue at that next position without duplicating journals.
13. Inject asynchronous reveal and finalization transaction failures; verify no durable reveal, final evidence, scheduling or completion from the failed writes, then retry exactly once.

Four additional scenarios repeat the bounded dynamic-copy and storage-retry audit in English, Simplified Chinese, French and Dutch. Every course scenario also asserts zero uncaught page errors, console errors and HTTP responses ≥ 400. The complete suite retains existing Play, Stockfish, localization and offline regressions.

The mixed unit remains a **fixed three-position playable demonstration**: `assess-defended-new → assess-fork-new → assess-pin-new`. Thirteen held-out positions are authored, but this fixed sequence neither makes all of them operationally reachable nor constitutes adaptive mixed-pool selection. Phase 1D exposes that distinction; Phase 1E remains responsible for eligible-pool selection.

Controlled-time temporal evidence is tested in `tests/unit/lessons.test.mjs`, including next-day finalization after an immediate response. Focused state-machine tests also cover abandonment, global identity, exploration, response timing, transfer/cue metadata, resumed context, invalid transitions, authoritative final-event recovery and backup merge.

## 7. Representative visual inspection

Actual acceptance-run screenshots:

- [Desktop lesson experiment](../artifacts/phase1c-lesson-desktop.png) — 1280 × 945; interactive board, recapture consequence, SAN controls and continuation/exit controls visible.
- [Mobile lesson experiment](../artifacts/phase1c-lesson-mobile.png) — 390 × 1571; board and controls stack vertically with no horizontal overflow.

Both final images were opened and visually inspected after the clean full-suite run. Phase 1D adds separately inspected Learning Path screenshots in [PHASE_1D_COMPETENCY.md](PHASE_1D_COMPETENCY.md).

## 8. Final clean-package build and test results

Final command:

```sh
node -e "require('node:fs').rmSync('dist', { recursive: true, force: true })" && npm run verify
```

Observed results after the Phase 1C closure and Phase 1D integration:

| Check | Result |
|---|---|
| TypeScript / production build | Passed; **39 modules** |
| Main bundle | **595.81 kB**, gzip **199.78 kB** |
| Unit tests | **156/156 passed** |
| Static HTTP smoke | Passed at `/sample-repository/`; **64 precached assets**, Stockfish WASM and manifest icons served |
| Course browser acceptance | **34/34 passed**: 17 Chromium + 17 WebKit |
| Competency browser acceptance | **8/8 passed**: 4 Chromium + 4 WebKit |
| Complete browser regression | **134/134 passed**: 67 Chromium + 67 WebKit |
| Clean offline package | **64 assets**, cache **`9a50f93ad602`** |

Existing non-fatal warnings remain: Vite reports `./styles.css doesn't exist at build time` although runtime styles are supplied by `public/styles.css`; the main bundle exceeds 500 kB; Playwright reports that `NO_COLOR` is ignored because `FORCE_COLOR` is set.

## 9. Known limitations and deferred work

- The course is deliberately small and bounded to the existing curriculum. No new tactical family, general variation sandbox or Calculation Laboratory was added.
- Review eligibility and scheduling records are real, but broad adaptive recommendation/session composition is not part of this phase.
- Automated tests establish functional and evidence-integrity behavior, not actual learning efficacy.
- Automated accessibility behavior is not a screen-reader certification.
- Competency evidence is documented separately in Phase 1D. Adaptive Today sessions, recommendation diversity, eligible-pool selection and Blunder Bank referrals remain Phase 1E; final vertical-slice consolidation remains Phase 1F.

**Phase 1C acceptance gaps are closed by the complete journeys, recovery/failure tests, four-language audit and clean verification above. The curriculum remains fixed at 24 positions.**
