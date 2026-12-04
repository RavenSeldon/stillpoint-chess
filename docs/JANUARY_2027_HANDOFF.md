# January 2027 development handoff

## Verified checkpoint

Start from tag **`art-of-seeing-first-light`**, which identifies the First Light release commit. The previous production state is preserved at `829f6538ee2bd9aed2e37b25c90b5b15850502c8` and tag `pre-art-of-seeing-first-light`.

The release evidence and exact commands are in `docs/RELEASE_FIRST_LIGHT.md`. The deployed destination is https://ravenseldon.github.io/stillpoint-chess/.

## Current capabilities

- A fixed, validated curriculum of **24 positions**, including guided instruction, cued application and finite held-out assessment.
- Playable Lessons with response-first review, frozen presentation context, explicit assistance, retry/finalization, suspend/resume and idempotent completion.
- Separate competency evidence and legacy readiness displays; lesson and opening SRS identities remain isolated.
- Today recommendations and bounded multi-activity sessions with goal/duration controls, recovery, skip, substitution and explicit ending.
- Existing Play with local Stockfish, Opening Dojo, Visualization, Endgames, Master Games, Blunder Bank and Match memory.
- Four lesson languages, five themes, locally bundled Fraunces and Space Mono reading options, keyboard/accessibility preferences, JSON backup/merge, local IndexedDB persistence and a complete offline asset cache.

## Known limitations

- Novelty and different-family assessment supply are finite; several competencies have only three qualifying transfer families.
- Loose-material move generation lacks dedicated held-out cross-family content. Capture-choice judgment is not a substitute.
- Fork/pin geometry is not proof of tactical soundness, forced gain, best play or general tactical judgment.
- Policy results are bounded synthetic behavior checks, not educational-efficacy evidence or independent replication. Human learning efficacy is unestablished.
- The revised independent-history scenario rule is disclosed in the release note.
- Automated keyboard, layout and reduced-motion tests are not screen-reader certification.
- Offline tests cover the bundled production cache and exercised upgrade path, not every browser/storage failure mode.

## Deferred nonblocking findings

- Non-course destinations use the session strip's explicit **Finish practice** or **Skip for now** controls; ordinary navigation never auto-completes an activity. Preserve standalone behavior.
- A fresh user's 15-minute plan may contain fewer than three items when authored estimates do not fit. Do not force filler or alter budgets merely to hit an item count.
- The legacy readiness projection and newer competency evidence intentionally answer different questions and must not be silently combined.
- Vite reports the existing large main bundle and `./styles.css` notices. No speculative code splitting or performance redesign was undertaken in this freeze.
- Generated upgrade profiles and backups are disposable test artifacts under `.release-upgrade/`, not user data or release source.

## January priorities

1. Expand verified chess curriculum with genuinely independent loose-material assessment and additional position families.
2. Improve tactical discrimination: geometry versus soundness, defensive resources, refutations and best-available decision-making.
3. Add defensive-awareness and foundational instruction where supported by legal, authored and validated content.
4. Add educational-efficacy evidence only through appropriately designed human studies; do not reinterpret synthetic policy scores as such evidence.

Do not begin these items during the December freeze. Preserve the current evidence contracts while extending content; never weaken validation to manufacture coverage.
