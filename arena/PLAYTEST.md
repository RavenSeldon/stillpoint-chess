# The Hundred · First live playtest

**Run two waves by invitation. Keep the championship off the calendar until the room works for real people.** With 100 present, the opener has 50 games in parallel. In wave two, 25 boards pair people on their last heart, and 25 pair people who still have both. With ordinary decisive results and no withdrawals, 75 remain. The pilot saves the bracket and pauses here. There is no prize, buy-in, subscriber priority or elimination ceremony.

> If you lose on move four, stay with me. There’s another board for you. Pick a seat to follow while you wait. If you need to leave, you don’t owe anybody an explanation.

## What could ruin the night

| Failure at the door or on air | What changed | What the crew still owns |
|---|---|---|
| 100 names, 93 ready, two closed tabs | Separate counts, private connection filter, confirmed smaller draw from nine up. A changed count cancels the confirmation. | Call a final check-in. A disconnected tab does not disqualify someone. Never quietly fill seats with bots. |
| Fifty boards and a stream with nothing to show | The 1080p scene counts finished games without naming them, reveals each wave seat by seat, and rotates pairings every 18 seconds when there’s no pick. A rematch or run on one heart comes from sealed results. Eight private puzzles and twelve desk studies cover the long boards. | Follow two people consistently. Explain a position. Return to the field at the wave boundary. |
| A player changes networks during a move | The browser refreshes the board before retrying a pending move with its original ID. Other actions need fresh confirmation. A return key works once. | Personal disconnects do not freeze clocks. Test the venue’s Wi-Fi and a phone network. Protect the return key like a password. |
| A chat vote arrives after the reveal | Web votes identify the poll. The desk drops obsolete queued prompts. The overlay switches to browser instructions when Twitch goes offline. | Chat is optional and advisory. A web identity and Twitch identity can both vote. Never use the poll to decide a result. |
| A disputed mate blocks the next pairings | The arbiter can inspect a held board. Other boards keep playing. The wave waits for a ruling. | Name one decision maker. Read private messages off stream. Explain the delay without identifying the player. |
| A quiet player’s name, note or position goes on air | The large field graphic uses seat numbers. A game position requires a released wave, both players’ consent and desk selection. | Aliases are public on the website. Check them before the draw. Read the offered thought and optional attribution before going live. Previously broadcast footage may persist. |

## Set up on the event machine

Use Node 22.13 or later. These commands start a new private pilot on loopback. Use a fresh directory for each independent run. Keep the same directory to resume.

```sh
cd ~/Root/stillpoint-chess/arena
npm ci
export DATA_DIR="$HOME/.local/share/stillpoint-red-thread-01"
export PORT=8795
npm run pilot
```

In a second terminal use the same working directory, data directory, port and origin. Keep the terminal and the two sign-in links out of the capture.

```sh
cd ~/Root/stillpoint-chess/arena
export DATA_DIR="$HOME/.local/share/stillpoint-red-thread-01"
export PORT=8795
npm run check:room
npm run desk
```

- The local room is [127.0.0.1:8795](http://127.0.0.1:8795/). Local addresses work only on that machine. Use separate browser profiles for staff and players.
- For remote entry, serve Arena on a dedicated HTTPS hostname. Set `PUBLIC_ORIGIN` to that exact origin in both terminals before startup. Use one process, one persistent local SQLite volume, no CDN caching and a reverse proxy forwarding HTTP and WebSocket upgrades to the loopback listener. Keep the backend private. Set `TRUST_PROXY=1` only when the proxy overwrites the forwarded address. Do not mount Arena inside First Light’s service worker scope.
- Run `npm run check:room` with the public origin from a second network. It checks the pages, a spectator socket, invitation mode, adult setting, pilot, capacity and opener. It cannot establish real latency or validate a player session. Run a separate four-seat dress rehearsal on the actual host with two remote networks before opening invitations. Use [the warm-up](OPENING-NIGHT.md) and a different data directory.
- Optional [Twitch setup](README.md#twitch-and-obs) uses the same private data directory. Verify a real test channel before announcing chat commands. Send one vote, a changed vote, a legal idea, `!thread 42` and `!seat 42`. Verify the desk distinguishes listening from posting. Check the reveal in the browser and on stream. If chat fails, keep playing through the website.
- Share the matching source archive and notices with participants. Publish a retention period and a private contact for reporting problems. The server stores aliases, moves, staff actions, messages and session records. There is no automatic event deletion. Save PGNs before replacing the event. Protect the directory, database journals and backups. Stop the process before copying a whole data directory for recovery.

## Call sheet

**Crew** — A host directs the public scene. A separate arbiter handles clocks, rulings and private messages. A moderator checks aliases, chat and access problems. Only capture `/overlay` as a 1920 × 1080 OBS browser source. Never use a whole-desktop capture. Record a short test with headphones, check text at phone size and put the room URL in the channel description.

**Doors, 20 minutes before draw** — From Event → Invitations make up to 100 single-use codes and distribute privately. Invite-only refers to playing. Anyone with the URL can watch the public room. State the time zone and planned close time. Mention **Keep me out of the spotlight** at entry and **My seat → Stream privacy** during play. Anyone can opt out without affecting their standing. In the dress rehearsal, withdraw a pin and a shared position from a player device and verify both disappear from the stream. Ask players to try Practice, choose a public alias, read the rules, confirm 18+, take a seat and press **I’m ready**. Encourage a return key before play. Explain that changing devices does not sign out the original device.

**Draw** — Ask for a word from the room, enter it at the desk and show the public draw receipt. If short, use the explicit smaller draw. An odd field gives a random opening rest with both hearts intact. With fewer than nine, leave entry open or organise a separate four- or eight-seat rehearsal. No new players join after the draw.

**Wave one** — The ordinary check-in is three minutes. A missing player gets an automatic minute of grace. Each player has one three-minute breather for the event, which can shift the waiting boards. Use the desk’s missing check-in filter privately. The opener is 5+3. A draw leads to a 5+2 White versus 4+2 Black decider with draw odds for Black. Read the house timeout rule under `/rules` before adjudicating.

**Get a thread going** — “Pick somebody before we know how good they are. Keep the number to yourself, or tell us who to put on stream.” Point viewers to **Tie to seat** on the public field. For a broadcast pick use **Nominate** or `!thread 42` with the chosen number. A seat needs three distinct nominations to steer the automatic selection. The host may also choose any eligible seat. Pin the leading number under **On stream → Red Thread**. A pin stays over the chapter until **Automatic**. If your pick rests, the overlay can still rotate through active pairs.

**When the field goes quiet** — Pick a two-heart pairing on the overlay. Invite the room to remember both numbers. After two minutes, offer two desk studies, wait through the actual stream delay, then reveal a thought and one move at a time. Return to the field. Avoid repeating a single poll for each slow game. A fast finisher can keep My seat open and solve privately in another tab. The next check-in changes the tab title and can play an optional chime. Browser background behaviour varies.

**Wave two** — “Remember that number? One heart left. They win this one and they’re still here.” Use that line only for someone who lost the opener. Return to the same seat. Let the anonymous count run, even at 49 of 50. Don’t guess who is still playing or why. When a study is on air the desk signals the release. Finish the thought, then select **End segment & replay Still Here**. Otherwise the field reveals it on its own.

**Still Here** — Read the actual count, leave the numbers in view and bring back the room’s pick. If that player lost twice, ask “Who carries your thread now?” A viewer can follow the person who took the second heart. Leave space for the original player to sign off. The desk can pin a different comeback and replay the latest release. Replay stays on screen for 18 seconds during play. The intermission holds the scene.

**Room Encore** — Select two to four consented offers in **Positions → Player offers**, then **Open Encore vote**. Allow for stream delay, show a leading option, invite ideas on that position and reveal the line one move at a time. At a tie, explain which one you picked. At zero votes leave the poll open or return to the field. With no offers, use a normal study vote. Nobody owes the room a game.

**Close** — Budget 75–90 minutes including doors, with overrun room. Two full 40-move 5+3 games take about 28 minutes if both sides use all available time. Check-in, drawn openers, extra increments, grace, breathers and rulings add time. The last board sets the pace. The pilot pauses after the second wave resolves, unless the event has already ended. Leave the bracket saved. Announce any later session with its time zone before using **Start the next session**.

## Stop rules

- **A wrong result, missing accepted move, exposed private board or unexplained clock jump** — Cut OBS to a holding scene. Stop running clocks at the desk. Delay boards still checking in separately. Have the arbiter review the record. Resume only after the players and arbiter agree on the visible state. If recovery fails, end the pilot without declaring a winner.
- **Server interruption** — Restore the same version with the same data directory. Check held boards and check-ins before continuing. During service recovery players can be asked to confirm again. A released board can resume when its wait expires. Avoid running a second writer. Announce reopened votes, nominations and move ideas. The restart clears audience input. Verify the saved host pin and released results before returning to air.
- **Stream or chat outage** — Hide the broken source. Keep the room URL available. If a consent withdrawal occurs, cut away immediately. Web play and voting can continue without Twitch.

## Evidence to take into the next decision

| Rehearsal | Observed locally |
|---|---|
| [100 players + 100 viewers](benchmark.json) | 50 boards, 199 matches, 2,693 moves, one champion. All moves matched SQLite. |
| [128 players + 100 viewers](benchmark-128.json) | 64 boards, 255 matches, 3,446 moves, one champion. All moves matched SQLite. |
| [Shared-network drill](playtest-report.json) | 100 separate invited sessions, 9 viewers, 2 staff. Late check-in, reconnect, duplicate retry and a private challenge. Both waves closed. 25 last-heart wins, 75 remaining, nine nominations, an Encore and a consent withdrawal. |
| Browser checks | 320px to desktop, 1920 × 1080 scene in five themes, private puzzle, pin, Encore, reload, replay and a thread carried to the crown. A separate four-player test covers actual browser play, move confirmation, review and consent. |

The load runs use accelerated scripted moves and local sockets. Their timings include the local clients and server. There is no live Twitch, public reverse proxy, mobile network or human attendance evidence in those numbers. There is no automatic engine detection or network lag compensation.

Before a public event record the ready count, missed starts, reconnect outcomes, longest post-game wait and each unresolved appeal. Ask privately “When did you lose track of what came next?” and “Could you follow a player without asking chat?” Compare keyboard, phone and desktop experiences. Proceed only after testing the actual route, recovering an interrupted game, removing a shared position on request, and accounting for every disputed result.

## Reproduce locally

```sh
npm test
npm run test:browser
npm run test:audience
npm run test:thread
npm run test:privacy
npm run playtest
npm run test:load -- 100 100
npm run test:load -- 128 100
npm run test:isolation
```

Browser tests use Chrome or the Chromium executable set by `CHROME`. The isolation test needs the parent First Light project with its dependencies installed. For a playable local room, run `npm run rehearse:100 -- --port 8793`. One human enters alongside 99 bots. This temporary room has 3× clocks, a test key and automatic draw. Keep it on loopback.
