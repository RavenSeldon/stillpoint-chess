# The Hundred · Stillpoint Arena

A free 1v1 chess battle royale. One hundred players open on fifty boards. Everyone has two hearts. The final can end in a reset. There is also a 128-seat field and the original 4- and 8-seat formats. The solo Stillpoint trainer stays independent.

**[Run the live playtest](PLAYTEST.md)** · [Full tournament plan](THE-HUNDRED.md) · [Four-player warm-up](OPENING-NIGHT.md) · [Artwork](ART-DIRECTION.md) · [Licences](THIRD_PARTY_NOTICES.md)

[Open the scripted rehearsal](https://ravenseldon.github.io/stillpoint-chess/arena/hundred/#thread) · [Matching source](https://ravenseldon.github.io/stillpoint-chess/arena/source.zip)

[Arena](https://ravenseldon.github.io/stillpoint-chess/arena/) opens The Thousand. The original Hundred lives at [arena/hundred/](https://ravenseldon.github.io/stillpoint-chess/arena/hundred/). GitHub Pages serves browser simulations only. The invitation server, player records, Twitch connection and staff desk stay separate. First Light’s service worker leaves Arena requests to the browser.

## Red Thread

**Pick a number in the opener. Come back for wave two.** On the public field, inspect any seat and choose **Tie to seat**. The route stays in this browser, separate from a public seat link. After a confirmed second loss, **Carry** offers the opponent who won. The choice is yours. Inspecting other players never breaks the tie. **Release** clears the saved thread. Private browsing or file restrictions can limit persistence.

**Keep me out of the spotlight** is available at entry and under **My seat → Stream privacy** for large fields. It clears existing nominations, pins, offers and consents for this seat. Automatic pairings skip the player. The numbered field, aggregate comeback count, public results, champion and private following remain available. Prior streams may have been recorded. Turning the spotlight back on does not restore previous sharing permissions.

**Still Here** is the wave-two reveal. It counts every player who won a played match on one remaining heart, after the entire wave and its reviews clear. With 100 players and ordinary decisive results, that’s 25 wins. Only eligible seats appear in the stream’s feature grid. Pick any of them on the web to see their two results. If nobody qualifies, the usual recap plays. The host can pin the room’s story and replay the latest settled wave on the overlay. A vote or a study already on air stays there until the host switches.

**Room Encore** lets the audience choose a position from two to four player offers. Both players must consent, the wave must be public, and the host must select the offers. A leading position with at least one vote can be revealed as Encore. The host breaks ties. Withdrawing consent takes the affected segment off air. A regular study vote remains available even without offers.

Ben Amuwo · BEN.MD created Stillpoint. Vīrya proposed the original systems design. ROOK built The Hundred and the Red Thread. BARACUS shaped the decider, the public reveal and the five visual themes. The same artwork, typography and comfort settings carry through the new scenes.

## Play or produce a show on one device

After `npm ci` and `npm run portable`, open **dist-demo/Stillpoint-Hundred.html** in a current browser. No account or installation is required. If browser policy blocks local files, serve the static build below. Browser storage can be temporary or unavailable for local files. Keep one tab per offline event.

- **Follow Raja** is a scripted 100-player broadcast rehearsal. Open **Red Thread · Wave 02** or append `#thread` to the demo address to see Still Here. To rehearse a handoff, start at wave 01, select 03 (Midas), tie the thread and step to 02. Carry it to 01 (Raja) and watch wave 12. Search for a seat or select an opponent to follow them through the bracket.
- **Enter arena** defaults to 100 players. You can pick 128, 8 or 4 and choose a portrait. Your opponent calculates a simple legal reply to your moves. In the large fields the other boards use short scripted checkmates to keep this playable on a phone. The exercise demonstrates survival and recovery. It does not predict human results.
- **Fan zone** lets you vote and reveal studies with 12 simulated viewers. The Nova comeback is still playable from the lobby.
- The solo clock pauses when the tab is hidden. **Multiplayer clocks continue.** The demo shortens check-in and review waits. Download your PGNs before choosing New event. Open Stillpoint and paste the PGN to study a finished game. No tracking or engine is shared between apps.

## Start the server

In this folder use Node 22.13 or later and npm. The packaged lockfile pins the dependencies. The included shell commands target macOS or Linux.

```sh
npm ci
npm run hundred
```

The shortcut serves an open 100-seat lobby at http://127.0.0.1:8787 on a fresh database. For the **invitation-only two-wave pilot** use `npm run pilot` with a separate `DATA_DIR` as described in [PLAYTEST.md](PLAYTEST.md). In a second private terminal with the same settings, run `npm run desk` to obtain the two staff links. Startup logs omit both keys. Use only the public `/overlay` in OBS.

By default the database, keys and optional Twitch tokens live under `~/.local/share/stillpoint-arena/`. Always use a private data directory outside this repository and outside any static web root. The First Light Vite server can serve files within its project. Give Arena its own HTTPS hostname in production. Keep First Light's install, service worker, Pages build, local storage and Stockfish independent.

Each command below is an alternative way to run the app. Use separate ports if needed. The persistent service reopens the current event even if environment variables change. Select a new event from the desk when eligible or give a separate pilot its own data directory.

```sh
# Try the actual network protocol against 99 autonomous clients on this machine.
# A temporary, private rehearsal uses 3× speed. Press I'm ready to draw.
npm run rehearse:100

# Start an empty 128-seat, invitation-only event.
BIND=127.0.0.1 ARENA_ENTRY=invite ARENA_SIZE=128 DATA_DIR="$HOME/.local/share/stillpoint-128" npm start

# Rebuild the portable file under dist-demo and serve a static solo preview.
npm run portable
python3 -m http.server 8789 --bind 127.0.0.1 --directory dist-demo
```

The rehearsal script uses its own temporary SQLite directory, local-only fake client addresses, a fixed test host key and short clocks. Do not expose that script as a hosted room. Four and eight require the full ready count. For 100 or 128 seats the host can explicitly draw the whole ready field from nine players up. An odd field has one opening rest. The 100- and 128-seat lobby accepts up to 256 entries. Surplus ready players enter the same draw. There is no mid-event fill. The host can generate up to 256 single-use codes in one action. Making codes switches the event to invitation only.

## Twitch and OBS

The optional bridge is for a single channel. Browser play, votes, recovery and the overlay operate independently. There was no login to a real Twitch account during this build. Verify the integration against a test channel and review current Twitch developer requirements before an announcement.

1. Configure an application in the [Twitch developer console](https://dev.twitch.tv/console/apps). Set `TWITCH_CLIENT_ID` and, for posting, `TWITCH_CLIENT_SECRET` in the local environment without sharing them.
2. Run `npm run twitch:login` using the same `DATA_DIR` as the event. Follow the sign-in prompt as the host channel using [device authorization](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/). Keep the resulting token file private.
3. Run the server with `TWITCH_CLIENT_SECRET` available for outbound messages. The bridge uses an outbound [EventSub WebSocket](https://dev.twitch.tv/docs/eventsub/handling-websocket-events/), [validates the user token](https://dev.twitch.tv/docs/authentication/validate-tokens/), drops Shared Chat guests, normalizes move ideas and limits queued replies. In OBS add the public `/overlay` as a 1920 × 1080 browser source.

| Viewer action | Effect |
|---|---|
| `!field` | Public survivor and last-heart counts |
| `!thread 42` | Nominate a seat for the broadcast. The public field has an equivalent **Nominate** button. A nomination is independent of a private thread |
| `!seat 42` | Public heart state and a link for a numbered large-field seat. When many people ask at once, one line answers up to eight seats |
| `!1` through `!4` | Vote on a host-selected study or approved finished position |
| `!move Nf3` | Suggest a legal move on the shared position before the reveal |
| `!next`, `!room`, `!rules`, `!arena` | Room information |

Seat lookups are grouped for up to eight distinct seats. Bigger bursts get one searchable field link. The default interval is 30 seconds. Replies expire after 45 seconds or at an event change, and current show prompts take priority. In listening-only mode the bridge still accepts votes, ideas and nominations. Use the website for lookups.

One choice per browser identity or Twitch account counts, with the latest choice replacing the previous one. A person can participate on both channels. The opening nomination runs across both waves, then resets each wave. Automatic selection needs three distinct browser or Twitch identities for the same eligible seat. Below that threshold the stream rotates eligible pairings. Ties favour the lower seat. A host can pin an eligible seat at any time. Nominations, unpinned room picks, votes and suggestions are held in memory. After a server restart, ask again. A host pin and the released recap persist. All audience actions affect presentation only. Twitch messages are public.

### What the room sees while people play

- **During a wave of four or more games in a large field**, the room page and overlay show how many have been played, such as "31 of 50 games in". The count never says which game. It leaves out matches nobody started. It stops one short of the total, so a finished game under review looks like the last one still open. Smaller waves and the 4- and 8-seat rooms show no count, because there it would point at people.
- **When a wave is settled**, seats that lost a heart change colour one after another, a short recap or the wave-two reveal appears, and the overlay counts down to the next wave. The champion's screen shows their route.
- **Five colour themes**: Redlight (the base), Ink on Washi, Mind Palace, Neon Dao and After Hours. Each viewer picks one under Colours and comfort, saved in their browser. The stream has its own: `/overlay?theme=washi`, `palace`, `neon` or `hours`. Sources and rules are in [ART-DIRECTION.md](ART-DIRECTION.md).
- **Motion and sound are choices.** Viewers have No motion under Colours and comfort, and the system's reduced-motion setting is respected. For the stream, use `/overlay?motion=off` for no movement, or `/overlay?sound=on` for one soft chime when results land. Sound is off unless you ask for it.
- The overlay prints the public address from `PUBLIC_ORIGIN`. Without one it prints the address OBS loaded, so check it before going live.

## Hosting boundaries

Run one Node process per event database on persistent storage. Put HTTPS and a WebSocket-capable reverse proxy in front. Set `PUBLIC_ORIGIN` to the exact external origin. Set `TRUST_PROXY=1` only with a trusted proxy that supplies the correct client address. Open entry is limited to six attempts per minute per address. Valid invitation codes can admit a club sharing one address. A shared network still needs a capacity rehearsal for the spectator limits. Keep the data directory, SQLite journals, desk URLs and bot tokens away from public file servers and backups shared with others.

Configuration includes `BIND`, `PORT`, `DATA_DIR`, `HOST_KEY`, `ARBITER_KEY`, `ARENA_NAME`, `ARENA_SIZE`, `ARENA_ENTRY`, `ARENA_SESSION_BREAK`, `ARENA_DECIDER_COLOURS` and `ARENA_ADULTS_ONLY`. The latter defaults to true. Host and arbiter access must be separate from player access. This is a pilot, with no identity verification beyond the configured entry process, engine-cheat detection, automatic retention policy or network lag compensation.

The server is authoritative. `core/bracket.js` fixes the schedule before names are drawn. `core/arena.js` handles timers, play and advancement. `core/views.js` separates private boards, public results and the desk. Ordinary moves update the two participants’ sockets. The public room receives shared snapshots and can receive compact poll updates. `server/store.js` commits the log, receipt and changed game together. Large events use per-game rows between complete checkpoints. Use `Store.load()` to restore the current state. Reading only the snapshot row can miss recent moves. Use this version to reopen its own database. Do not point an older build at it.

## Evidence and limits

```sh
npm test
npm run test:browser
npm run test:audience
npm run test:thread
npm run test:privacy
npm run playtest
npm run test:load -- 100 100
npm run test:load -- 128 100
```

Inside the main repository, install the root dependencies separately and run `npm run test:isolation` inside `arena/` to compare both First Light builds, including the offline cache manifest. The standalone archive omits the trainer.

The [operations rehearsal](playtest-report.json) covers a shared connection, late arrival, dispute and replayed move through both waves, an Encore vote and a consent withdrawal. The browser suite uses Chrome. Set `CHROME` to a Chromium executable if needed. The load tests use temporary local servers and synthetic players and viewers. [100-seat report](benchmark.json) and [128-seat report](benchmark-128.json) include distributions, per-wave counts and timings. The tests use a common 33-ply opening game on all boards followed by short legal finishes. They force a final reset, check audience frames for specified private fields, confirm champion agreement and compare every played move to SQLite. Clocks and waits are accelerated 60×. The separate mock Twitch test exercises a 100-seat field, shared-channel filtering, seat replies, mixed web and chat nominations and loss of posting permission. The in-memory crowd capacity test does not measure connected viewer capacity.

The results are local evidence. They do not establish performance for a hosted event, very long games, TLS, mobile networks, real Twitch traffic, live moderation or screen-reader use. There has been no human tournament trial. See the [launch checklist](PLAYTEST.md) for the next rehearsal.
