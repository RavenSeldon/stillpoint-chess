# Stillpoint · First Light 2: Red Light

[**Galactic Pixy Chess**](docs/RED-LIGHT.md) brings six untimed Pixy Studies, a quiet view and twelve playable master games from 1858 through 2020. Pick a position, play one move and see what changed.

Stillpoint is a private, local-first chess training web app for desktop and mobile browsers. It combines legal chess, a real local Stockfish opponent and coach, opening recall, visualization exercises, objective-based endgame practice, a Blunder Bank, classical game study, and exportable progress.

**Current status: verified local-first learning release on Chromium and WebKit.** The current phase strengthens learning evidence, competency progression, and Blunder Bank repair without claiming that every advanced item in `REFINED_BUILD_PROMPT.md` is complete. See [Scope and limitations](#scope-and-limitations).

## Play in your browser

[First Light](https://ravenseldon.github.io/stillpoint-chess) is the only app published on GitHub Pages. It works offline after its first successful load.

[Download the Six Worlds art book](https://github.com/RavenSeldon/stillpoint-chess/releases/download/first-light-2-six-worlds/Stillpoint-Six-Worlds.html) for all 24 paintings in a single offline HTML file. It opens separately from the trainer. See the [illustration credits and prompts](docs/PIXY-WORLDS.md).

## Local tournament rehearsals

Arena is offline for development. The [local edition](arena/local/README.md) includes The Thousand and Counterplay. [The Hundred](arena/README.md) has its own installation, data directory and [playtest guide](arena/PLAYTEST.md). You can bring a completed game into First Light by copying its PGN.

## Run locally

Requirements: Node.js 20 or later and npm. All build dependencies are pinned in `package-lock.json`; no global TypeScript installation is needed.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. For a production build:

```sh
npm run build
npm run preview
```

The deployable static site is generated in `dist/`. Do not open it through `file://`; service workers, WASM, and installation require HTTP locally or HTTPS when hosted.

## What is included

- **Play:** tap, drag, SAN, or UCI input; White, Black, or random side; custom FEN/PGN; untimed and timed practice; takeback in untimed games; draw claims; resignation; board flip; blindfold visibility levels; PGN copying and export; ten-minute recovery of the latest practice position and settings after leaving or reloading.
- **Optional beginner teaching:** a dismissible first-game guide, plain-language notation readings, concrete explanations for both sides’ latest moves, and honest descriptions of engine preferences. One persistent guidance switch controls onboarding and extended lessons without removing core controls, answers, reviews, or progress.
- **Today:** a calm home view with one primary next step, an explainable recommendation from existing learning history, weekly activity and review counts, free practice, and direct resumption of an unfinished board. Recent practice recovery still opens the board directly.
- **Learning Path:** four actionable recommendations, seven practice-readiness signals, relative strengths and growth edges, recent trends, evidence labels, and an activity trail. Eleven playable competencies distinguish independent, delayed, and observed-new transfer evidence, show confidence separately, and can regress after delayed-recall failure. Eight authored transfer positions cover four recognized tactical families: mate in one, loose material, forks, and absolute pins. Every recommendation opens a real local exercise.
- **[Six illustrated themes](docs/PIXY-WORLDS.md)** share 24 offline panoramas across Today, Pixy Studies, Opening Dojo and Master Games. New players start in Red Light. Choose **Today → Themes** to switch to Neon Dao, Lavender Paper, Forest Quiet, Ember Study or Cosmic Aletheia. In practice, the **道** button opens the same controls without clearing a selection. A running clock continues.
- **Board controls** let you explore with the arrow keys, select with Enter or Space and cancel with Escape. Tab visits legal destinations on a standard board after selection. Dots, rings and corner marks distinguish moves, captures and the last move.
- **Language and reading access:** English by default, with complete Simplified Chinese, French, and Dutch localization across navigation, settings, course content, dynamic feedback, dialogs, and accessibility labels; persistent larger-text and reduced-motion options; a keyboard skip link; decorative navigation icons hidden from assistive technology. Chess notation, player names, and the Stillpoint name remain unchanged.
- **Chess pieces** come in two sets. Open **道 → Chess pieces** to choose the original Pixy designs or the Cburnett Classic set. Both work offline. The six worlds tint Pixy’s enamel and jewels while keeping the same silhouettes. Pieces glide gently during practice and move quickly in Master Games. Castling moves both pieces together. **Reduce motion** makes each move instant.
- **Real local engine:** Stockfish 19 Lite, single-threaded JS/WASM, running in a Web Worker. Six bounded difficulty tiers are descriptive presets, not calibrated Elo ratings. MultiPV analysis keeps up to three candidate lines separate, with their own achieved depth, nodes, typed scores, and legal PVs.
- **Coach and review:** opponent replies are searched before optional coaching, and a new legal move cancels obsolete background analysis instead of waiting for it. Invalid SAN leaves useful coaching untouched; takeback, new game, and custom imports invalidate obsolete replies. Coaching updates replace only the feedback region, preserving partial input, board selection, drag state, and the board DOM. Pre-/post-move Stockfish comparison, mover-perspective normalization, typed mate scores, estimated win-probability loss, move classifications, an evaluation trace, and practice from important decisions remain available. The decision explorer offers candidate tabs, clickable SAN continuations, and previous/next board stepping before returning safely to the game. Its selection is keyed by review ply, so background coaching preserves an active historical continuation, board position, and return-to-game path. Comparable grading requires completed searches, achieved depth, nodes, and matching engine identity; shallow evidence is excluded from measured accuracy and blunder totals.
- **Match memory:** up to 100 self-contained reviewed games persist locally with their PGN, side, result, engine provenance, reviewed-move coverage, and alternative lines. Complete and partial reviews reopen without rerunning Stockfish; captured blunder occurrences retain game provenance.
- **Opening Dojo:** six legal starter lines with an authored purpose for every main-line ply, selected alternatives, walkthroughs, recall drills, and persistent spaced repetition.
- **Visualization:** coordinate sprint, square-color trainer, exact knight shortest-path solver, blindfold play, and eight opening-sequence mental-replay exercises. Active hint and position-reveal context survives navigation and reload.
- **Endgames:** five legal positions with concrete practice objectives. They are not represented as tablebase-certified adjudicators.
- **Blunder Bank:** three starter mate-in-one examples plus deduplicated positions captured from completed coach analysis. Five-level hints, persistent attempt context, corrected/assisted/unsuccessful outcomes, relearning, archive/restore, three-day deferral, and novelty-aware transfer practice preserve the original response instead of rewriting it as mastery.
- **Master Games** contains twelve complete historical scores. Guess the move on the board or with notation at any of 48 decisions. Each position has an original teaching note and a separate reveal.
- **Pixy Studies** offers six original mates in one with hints, explanations, keyboard controls and no countdown.
- **Quiet view** hides illustrations and previews while keeping your palette. **Larger text** and **Reduce motion** work independently in Themes. Data & Privacy offers locally bundled Fraunces and Space Mono reading fonts. Existing players keep their preferences.
- **Data ownership:** IndexedDB persistence, timestamped learning history, position-exposure records, active attempts, reviewed-match memories, versioned JSON backup, deduplicated merge/validated overwrite import, PGN export, and two-step data reset that also removes practice recovery. Legacy version-1 backups remain importable and default to an empty memory list. Temporary recovery snapshots use local storage, expire after ten minutes, and are not included in backups.
- **PWA:** manifest, icons, standalone display, Chromium install prompt support, versioned service-worker cache, and locally bundled runtime assets. Data & Privacy shows secure-context, manifest-link, offline-readiness, and install-prompt diagnostics; browser-specific guidance distinguishes accepted prompts, confirmed installation, and shortcut-only outcomes.

## Offline and mobile installation

On a phone or tablet with a coarse primary pointer, **Live coach** starts off. This saves the extra engine searches after each reply. Stockfish still plays at the level you choose. The move explanations and **Analyze this game** remain available. Turn on **Live coach** under **Your table** whenever you want live comparisons. This browser remembers your choice. Restoring a game keeps its existing setting.

If you want fewer visual distractions, open **道** and choose **Quiet view** or **Reduce motion**. Both settings work independently of the piece set.

Offline mode begins **after a successful first online load**, not before it. The service worker precaches the application shell, training data, engine worker, and matching WASM asset together.

### Chrome / Chromium on desktop or Android

1. Deploy through GitHub Pages or serve locally.
2. Open the app once while online and wait for the service worker to finish caching.
3. In **Data & Privacy**, confirm **Offline assets ready**.
4. When Chromium offers installation, use **Install Stillpoint** in that panel or the browser’s **Install app** menu item. On Android, **Add to Home screen** may lead to an app-install dialog on compatible versions; if it creates only a shortcut, the browser/device has not offered an installed-app session.
5. Relaunch once while offline to verify the installed copy on the specific device.

Installation UI varies by browser and operating system. The in-app install button appears only for a real browser prompt, and an accepted choice is not reported as installed until the browser confirms it. If Chromium does not offer installation, the same app still works as a normal web page. Physical Android installation, iOS/Safari installation, and low-memory device behavior remain unverified in this release.

## GitHub Pages deployment

The included workflow `.github/workflows/deploy.yml` installs pinned dependencies, builds the app, runs tests, checks that `dist/` contains only the solo release, uploads it, and deploys it with GitHub’s Pages actions.

1. Push this directory to a GitHub repository, with the workflow on the `main` branch.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, select **GitHub Actions** as the source.
4. Run the **Build and deploy Stillpoint to GitHub Pages** workflow if it did not run automatically.
5. Open the resulting HTTPS URL and verify the app, engine, installation prompt, and offline reentry on your own device.

Vite uses `base: './'`, and runtime engine, manifest, icon, and service-worker references are relative. The static smoke test explicitly serves the build under `/sample-repository/` and checks every precached asset. The Actions run and GitHub Pages environment report deployment status and the public URL.

## Verification

After building, use `node scripts/phone-check.mjs` for a local Chromium workload sample. To compare two built releases, pass their output directories as arguments, for example `node scripts/phone-check.mjs ../previous/dist dist`. The [mobile verification notes](docs/MOBILE-PLAY.md) explain the measurements and include a short on-device checklist.

```sh
npm run test:unit    # production build plus chess, explanations, content, preferences, learning, recovery, evaluation, SRS, and backup tests
npm run test:static  # requires Python 3; checks subpath asset and manifest delivery
npx playwright install chromium webkit
npm run test:e2e     # Chromium and WebKit: play, learning integrity, localization, accessibility, recovery, themes, mobile, and offline reload
```

Run `npm run test:artbook` for the downloadable gallery. Set `CHECK_WEBKIT=1 npm run test:pages` to check bookmarked and offline entry on both engines, plus the retired tournament routes. For a third browser, run `npx playwright install firefox` followed by `CHECK_FIREFOX=1 npm run test:e2e -- --project=firefox`.

The default verification sequence runs with the first two browsers installed.

```sh
npm run verify
```

Browser tests exercise the production build, not only the development server. See `VERIFICATION.md` for the latest observed results and remaining unverified environments.

## Scope and limitations

- Learning Path scores are explainable practice-readiness heuristics based on local outcomes, recency, and a neutral prior. Competency states are local evidence summaries, not Elo estimates, diagnoses, predictions, or proof of durable learning beyond the recorded observations; sparse histories remain explicitly low-confidence.
- “Observed-new” means no matching position exists in the observed local exposure history. Imported or older histories with incomplete exposure coverage are explicitly unestablished, not treated as proof of novelty.
- Generated move lessons describe legal, observable facts; authored lessons supply strategic purposes. Stockfish preferences remain bounded search evidence, not reconstructed human intent or a complete strategic explanation. A stored PV is one engine continuation, not a forced prediction or proof of optimal strategy; terminal or shallow positions may yield fewer than three usable alternatives.
- Simplified Chinese, French, and Dutch localization is bundled locally and covers the complete interface and training content. It does not require a runtime translation service; chess notation and historical player names intentionally stay unchanged.
- The Opening Dojo is a starter repertoire, not an exhaustive opening tree.
- “Visualize the Sequence” currently trains legal opening recall; its positions are not advertised as uniquely verified tactical puzzles.
- Endgame drills use actual outcomes and stated practice goals, not theoretical WDL labels or tablebase adjudication. Drill completion does not claim gameplay integration.
- Review analyzes the learner’s moves when Coach is enabled or during post-game review; it is not a separate full-game analysis of every engine reply.
- Accuracy is labelled as an estimate per move or a simple mean of those estimates, not as Lichess game accuracy.
- The custom board is retained for its keyboard, tap, drag, textual, and blindfold support; Chessground is not embedded.
- Browser storage can be evicted. Export important backups before clearing site data, uninstalling, or changing devices.
- Automated browser coverage includes Chromium and WebKit, plus desktop and 390 × 844 mobile viewports. Physical phones, installed-app standalone sessions, low-memory devices, screen-reader certification, and actual GitHub Pages hosting remain unverified here.

## Architecture

- `src/core/chess/Chess.ts`: small compatibility facade over pinned `chess.js` 1.4.0.
- `src/core/engine/adapter.ts`: queued UCI protocol, cancellation, typed scores, worker lifecycle, and bounded strength presets.
- `public/engine/`: unmodified Stockfish.js 19.0.1 Lite single-threaded browser assets and license.
- `src/core/learning/engine.ts`: local evidence aggregation, recency weighting, readiness, trends, and actionable recommendations.
- `src/core/learning/languages.ts`: shared language IDs, native option names, onboarding copy, coach phrasing, and translated starter lessons.
- `src/core/learning/explanations.ts`: legal move decoding and observable teaching facts in English, Simplified Chinese, French, and Dutch.
- `src/core/eval`, `src/core/srs`, `src/core/storage`: evaluation math, memory schedule, learning-history and preference validation, and local persistence.
- `src/data`: opening, calculation, endgame, and classical-game content with legality and explanation-coverage tests; `src/data/locales` holds the translated course dictionaries.
- `src/ui`: accessible custom board, Learning Path, training views, optional guidance, and six persistent themes; `src/ui/localization.ts` and `src/ui/locales` translate full renders, subsequent DOM updates, composed feedback, and accessibility attributes.
- [Red Light](docs/RED-LIGHT.md) covers the new studies, optional external PGN review, artwork credits and prompts.
- `public/first-light.css`: palette tokens, locally bundled reading fonts, and the First Light presentation layer. The original theme IDs remain stable for saved preferences.
- `scripts/package.mjs`: content-hashed, release-versioned offline precache generation.

No account, analytics, remote chess API, runtime CDN, or third-party cookie is used. Normal requests to the static host still occur when online.

## License and provenance

Application source is GPL-3.0-or-later. See `LICENSE`, `THIRD_PARTY_NOTICES.md`, and `public/licenses/` for dependency notices and historical-game provenance. Stockfish and chess.js are embedded with their respective license texts; no Chessground code is included.
