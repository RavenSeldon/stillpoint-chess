# Stillpoint · Pixy Grove

An offline edition of The Thousand, Blitz and Opening Dojo in one browser window. The [Sīdus guide](SIDUS.md) is also available in the game. The two HTML files run without sign-in or a server. Every vote and opponent in this edition is simulated.

## Build

From the repository root with Node 22.13 or later, use the existing Arena lockfile.

```sh
npm ci --prefix arena --omit=dev --ignore-scripts
npm --prefix arena/local run build
npm --prefix arena/local test
```

Open `arena/local/dist-demo/Stillpoint-Thousand.html` directly. Keep `Counterplay.html` beside it for private practice. Both files contain their own artwork, fonts, rules and licence texts. Copy `SIDUS.md` with them for a plain-text guide.

The optional browser suite uses Playwright from the parent Arena development install. With Chromium installed, run `npm --prefix arena/local run test:browser`. Set `CHECK_WEBKIT=1` to also test WebKit.

## Local previews

GitHub Pages publishes only First Light. The optional `build:pages` command creates local preview files inside `arena/local/dist-demo/pages/`. Keep those files outside the trainer’s `dist/` directory.

After building the solo trainer, run `npm run test:pages` from the repository root with Chromium installed. Set `CHECK_WEBKIT=1` to include WebKit. This checks that the trainer still works offline and the former Arena routes return 404 even with a stale rehearsal in the trainer’s cache.

## Boundaries

- The original Arena build, local edition and First Light offline cache remain independent. This version writes its own local save keys. A paused game never advances in another room.
- The build reads fonts, pieces, licences and unchanged modules from the parent Arena. Everything specific to this edition lives here, including the 1,000-seat rules snapshot. Nothing writes back to either sibling.
- The local rival uses a small search worker in Blitz and simpler positional choices in the tournament. Large fields script the other boards. No game is rated. A 1,000-seat local draw says nothing about concurrent internet capacity.
- The editable source lives under `arena/`. See the [licences](THIRD_PARTY_NOTICES.md), [artwork and prompts](ART.md) and [earlier credits](../README.md).

Ben Amuwo directed Stillpoint. Vīrya, BARACUS, Astra and ROOK contributed to the design and engineering of the Arena. This edition takes inspiration from Pixy and Sīdus. First Light supplies the six opening lines.
