# Stillpoint — The Art of Seeing: First Light

**Release:** `art-of-seeing-first-light`

**Date:** 2026-12-02

**Previous production checkpoint:** `829f6538ee2bd9aed2e37b25c90b5b15850502c8` (`pre-art-of-seeing-first-light`)

**Live destination:** https://ravenseldon.github.io/stillpoint-chess/

## Scope

First Light consolidates the existing local-first instructional slice: the 24-position curriculum, playable Lessons, evidence-bounded competency records, adaptive Today sessions, isolated lesson SRS, backup compatibility and offline delivery. It does not add curriculum, a new learner model or a dashboard redesign.

Phase 1F added two real multi-activity release regressions and made three bounded corrections: an active activity remains resolvable after a session goal change; a completed opening drill no longer creates a blank active attempt; and course move submission reads the initiating form's own input. The fork/pin journey now explicitly confirms objective feedback before advancing, without weakening its evidence assertions.

## Release evidence

Commands:

```sh
node -e "require('node:fs').rmSync('dist', { recursive: true, force: true })" && npm run verify
node scripts/evaluate-policy.mjs
npx playwright test tests/e2e/living-practice.spec.ts --grep "complete 15-minute|opening and a lesson"
node scripts/verify-upgrade.mjs
git diff --check
```

| Check | Observed result |
|---|---|
| Clean production build | Passed; main bundle 640.46 kB, 214.20 kB gzip |
| Unit tests | **186/186 passed** |
| Static HTTP smoke | Passed at `/sample-repository/`; Stockfish WASM and manifest icons served |
| Chromium + WebKit regression | **158/158 passed** (79 per browser) |
| Living Practice subset | **24/24 passed** (12 per browser) |
| Focused Phase 1F gates | **4/4 passed**; full 15-minute three-activity session and opening-plus-lesson session in both browsers |
| Focused course form gate | **4/4 passed**; fork/pin journey repeated twice in each browser |
| Offline package | **67 precached assets**; cache `45acd10db29a` |
| Policy evaluation | Adaptive appropriate intervention **7/7**, differentiated matched pairs **3/3**, invalid rate 0 |
| `git diff --check` | Passed |

The complete 15-minute test answers every planned activity, reloads between activities, checks later-position exposure, and verifies exactly-once learning, SRS and session advancement. The cross-destination test completes the Italian opening and subsequent lesson activities, while confirming unrelated Play does not advance the scheduled activity.

## Real upgrade path

`scripts/verify-upgrade.mjs` uses the actual old production build from `829f6538…`, an isolated persistent Chromium profile, and the real `/stillpoint-chess/` repository path. It verifies:

- saved games, settings, personal blunders, opening SRS, explicit learning outcomes, exposures, active/completed attempts and stats;
- old-version UI backup export, old-backup merge into the new version, new-version export and overwrite import;
- Service Worker update from `stillpoint-920e60f8ec3a` to `stillpoint-45acd10db29a`, old-cache removal and offline reload;
- cached Stockfish WASM and no browser errors.

The test waits for the updated worker's actual `activated` terminal state rather than treating a transient cache creation as a completed upgrade.

## Honest limits

- The curriculum contains **24 positions**. Unfamiliar assessment supply is finite.
- Dedicated held-out content does not yet support loose-material cross-family transfer.
- Fork and pin geometry do not establish sound tactical decision-making, forced gain or best play.
- Policy evaluation uses a bounded set of synthetic scenarios and declared rules. Its artifacts are repeated evaluations, **not independent replications**.
- The independent-history evaluation rule was corrected to accept any suitable sparse-evidence lesson outside the independently demonstrated fork area, rather than privileging an arbitrary deterministic tie. This was an evaluation-rule correction, not a production-policy change.
- Human learning efficacy has not been established.
- Automated accessibility checks are not screen-reader certification.

Known non-fatal tooling warnings are Vite's `./styles.css` build-time notice, the main-bundle size notice, and Playwright's `NO_COLOR` / `FORCE_COLOR` notice.

**Freeze condition:** no further curriculum, architecture or speculative performance work belongs to this release.

## December 4 finishing addendum

The finishing release retains the First Light chess and learning scope while refining its presentation and closing one navigation defect:

- Neon Dao and Cosmic Aletheia join the existing palettes; stable theme IDs preserve saved preferences.
- Locally bundled Fraunces is the default reading face, with Space Mono as a persistent alternative. Both fonts and their OFL licenses ship offline.
- `如實 · 道 · 愛 · 不二`, `道`, `ἀλήθεια` and `VĪRYA` remain restrained identity details.
- Responsive controls and translated labels are covered at 320, 390, 1024 and 1440 px in the browser suite; a separate production inspection covered all destinations at 375, 768, 1024 and 1440 px.
- Black-opening recommendations and line changes now autoplay the opponent's first move, with stale-timer cancellation. The regression passes in Chromium and WebKit.
- The deployed build contains 74 precached assets at cache `2a2d5f3871dd`; final results are 186/186 unit tests and 168/168 browser tests.
- The real old-version upgrade passes, including explicit legacy-to-Fraunces migration, backup round trips, cache replacement and offline reload.

The curriculum freeze remains intact. This addendum does not claim new educational efficacy, physical-device certification or a complete accessibility audit.
