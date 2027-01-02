# First Light on a phone

## Try it on the board

Choose **Play** and leave the strength at **Club**. Tap the pawn on e2, then e4. The pawn should start gliding immediately and ease into place. You can select your next piece as soon as the reply begins. The little move explanations still appear when beginner guidance is on.

- **道 → Chess pieces** compares Pixy with Classic. Keep a pawn selected, switch sets and finish the move. The legal targets should stay in place.
- **道 → Reduce motion** stops slides. The device's reduced-motion setting does the same. Practice moves glide for 280–420 ms depending on distance. Master Games keeps its quicker 102–158 ms slides. Castling shows the king and rook together.
- In untimed play, Stockfish starts thinking as soon as you move. If the reply is ready early, your piece has a moment to settle before the reply appears. Timed play adds no delay to the clock or the reply.
- **Play → Your table → Live coach** controls the extra searches after a reply. Touch-first devices default to off. An existing game keeps its saved choice. You can use **Analyze this game** after the game instead.
- A move lost to an accidental tap is reversible with **Takeback** in untimed play.

## What to check on an older device

Try the same starting position and strength on the previous release and this build. Keep brightness, charging state and room conditions comparable. Allow the phone to return to its normal temperature between sessions. Complete the initial offline download first and leave music in the same state for both runs.

1. Play for ten minutes. Notice missed taps, any pause between a tap and the highlight, and whether turns feel slower near the end. Record phone model, OS, browser and whether the app was installed.
2. Switch away during an engine reply. Return to the game and check for a single reply. Try the same sequence after entering the Endgames preview.
3. Switch themes, flip the board, and try a promotion with motion reduced. Test at the preferred text size. After the first complete load, try a reload offline.
4. Compare another session with Live coach enabled. Record battery percentage before and after and any device warnings. Those observations help separate engine work from display and input issues. Stop if the device reports a temperature warning.

A locally served build on a Mac is visible only on that Mac. A separate phone needs an installed build or a trusted HTTPS test origin. No account, telemetry or chess server is needed.

## How the comparison works

Run `npm run build`, then `node scripts/phone-check.mjs ../previous/dist dist`. Use a built copy of the previous release for the first path. The test alternates the two builds with five fresh Chromium profiles per build and library size. It uses a 390 × 844 touch viewport, 2× pixel density and 4× CPU slowdown. The service worker and external HTTPS requests are blocked during timing. Offline installation and upgrades are checked separately.

- `homeMs` measures navigation to the first main view in the DOM. It excludes time to finish painting or decoding every illustration.
- `selectMs` is the median synchronous click handler time across 15 alternating e2 and d2 selections. `grids` counts boards mounted during those selections.
- `moveMs` measures the synchronous e4 click. `mainMs` measures Chromium renderer task time from that click through the reply, optional coaching and a 100 ms settling window. It excludes worker CPU time.
- `searches` counts actual Stockfish search requests. `shell` counts app replacements and `writes` counts IndexedDB put requests during the turn. Each figure is a median, so an individual game can differ.

These tests measure work done by a browser. They cannot measure a phone's temperature, power consumption or real touch latency. A saved library is still checked on open, and importing a backup always validates the chess data from scratch.
