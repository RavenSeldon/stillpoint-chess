# Stillpoint Arena · The Hundred
## A chess tournament that gives the room someone to follow

> Fifty boards just went quiet. Pick a number. Keep it until the end.

Give a viewer seat 42. They can see that player’s trail, follow an opponent, and come back to the same seat next session. When 42 bows out, their results stay in the room. A player can also offer a position where they found something wonderful, whether they won or lost. The show can carry their story all the way to the final.

**First rehearsal** · Open the portable edition. Choose **Follow Raja**, then **Wave 7**. Kitsune, the fox who beat Raja in the opener, has made the final. Click seat 02 to follow Kitsune. Click seat 01 for Raja. Step through waves 10, 11 and 12. The story uses scripted results on the actual 100-seat bracket. No real matches are represented.

## The format

Free entry. No buy-in, payout, subscriber priority, extra lives for sale or wagering. Web entry and spectator participation work without a Twitch account. Aliases are public, personal handles are optional. Multiplayer defaults to adults only.

Each match is 1v1 chess. Everyone starts with two hearts. Opening games use 5+3. A drawn opener costs neither player a heart. For the deciding game keep colours, use 5+2 against 4+2 and give Black draw odds. Every decisive match removes one heart. A player with zero leaves the draw.

The draw fixes a path for every seat. Each wave pairs two-heart players with each other and last-heart players with each other. A player losing a first heart moves into the last-heart group for the next wave. Odd groups get a rest slot, determined by the bracket before names are drawn. A rest pays no points and costs no life. The unbeaten player waits for the other finalist. That finalist must win twice. A second match between them is the reset.

At a full 100 seats, 99 runners-up lose two hearts each. The champion loses either zero or one. That gives **198 or 199 matches**. Each can take one or two games. Departures and empty slots can reduce those counts. The 128-seat edition gives 254 or 255 matches under the same conditions.

For a first night, use the [two-wave pilot](PLAYTEST.md). The schedule below is for a complete championship.

## A four-session broadcast

These counts assume everyone attends, all matches produce a winner, and the challenger forces the reset. They give a production plan, not a clock guarantee. Players get the complete dates before entering. After each of waves 3, 6 and 9 the host posts the next return time with its time zone and resumes from the desk. The server can also stop between waves after a session crosses 90 minutes. The host can continue an extra pause in the same sitting.

| Session | Waves | Boards in each wave | Players left | Moment to put on air |
|---|---|---|---|---|
| The draw | 1–3 | 50 · 50 · 37 | 100 → 50 | Show one person losing, surviving, then winning. Everyone who stays gets through the first wave. |
| The chase | 4–6 | 24 · 15 · 10 | 50 → 12 | Find a last-heart run. Let the room solve a move from a finished game with both players’ consent. |
| The waiting finalist | 7–9 | 6 · 3 · 1 | 12 → 3 | The unbeaten finalist earns a rest. Show when they are needed back. The other two have one heart each. |
| The crown | 10–12 | 1 · 1 · maybe 1 | 3 → 1 | One match to choose the challenger. One to win it or reset. One last match only if needed. |

At 128 seats the four sessions leave 64, 14, 3 and 1 players. Wave 9 has two boards. The same host desk handles both fields.

**Budget honestly.** A game in which both players use their banks and earn about 40 increments each is roughly 14 minutes. A wave with no drawn opener may therefore need about 17 minutes including the ordinary gap. A drawn game adds another wait and potentially another 12 minutes of chess. In a field of 50 boards the slowest match sets the pace. A breather shifts waiting boards, and reviews can extend a wave. Promise a return schedule and a break policy, never a minute-perfect finish. A player on the undefeated path can wait from wave 7 until 11. Give them the next session’s start and tell them which match feeds theirs.

## What viewers actually do

1. **Pick a number.** The OBS board shows one stable, numbered mark per seat. A clipped corner means one heart left. Colours adapt to the chosen palette. The public page adds names, filters, results and a private follow selection. Unless the host or audience has picked a seat, every 18 seconds the overlay marks a pairing and tells its story from confirmed results. At eight or fewer survivors, a numbered list replaces the grid. Public aliases stay on the web bracket. Review any optional player attribution before showing a submitted position. The host keeps the room URL on screen.
2. **Find the person behind the number.** Type `!field` or `!seat 42` in the linked channel. A seat reply carries the confirmed heart state and an event-specific link. The number belongs to that draw only. On the web, **Copy public seat link** makes the same link. Links expose public results only. No game clocks, moves, dispute details or return keys go to the audience.
3. **Carry the Red Thread.** Tie a seat privately. Use **Nominate** or `!thread 42` to suggest the story for the stream. The opening ballot lasts through wave two. **Still Here** reveals the numbered seats that won a game on one heart. If your player’s run ended, you can carry the thread to the person who took their second heart.
4. **Make the break worth staying for.** At the desk pick two to four positions. For **Room Encore**, choose only player offers from released games. Ask “Which board do you want to understand?” Show the leading option once viewers have had time to vote. In a tie, decide openly. Let people type `!move Nf3` or use the web form. Reveal a thought first, then the move. Ideas become an anonymous count. Neither speed nor popularity changes a result.
5. **Keep a seat for someone who is done.** A person can watch silently, download their PGN, or leave without giving a reason. Their clock still runs in a live game. Never ask chat to diagnose an absence. For a finished position get consent from both players before airing it. If consent is withdrawn, switch back to the field. A recording of material already shown can persist.

### A ready-to-use opening

> Two hearts each. Lose once and there’s another board waiting. When you see the corner clipped off a number, that person has to win every match from here. Pick one. We’ll follow them together.
>
> Keep chess suggestions for the position I put on screen. The people playing deserve to find their own moves. If typing in chat feels like a lot, you’re already part of this by watching.

### Backup segment if no one offers a game

Set **An unexpected gift** against **The last square**. Ask “Sacrifice the queen, or refuse a new one?” On the first board show 1.Qg8+ Rxg8 2.Nf7#. The rook occupies the escape square. On the second show 1.b8=N#. All three other promotions stalemate. The desk has twelve built-in studies. Viewers can separately play eight private puzzles on their devices, even if the Twitch connection drops.

## Rehearsal, launch and failure plan

- **Staff** · A host runs the stream and polls. An independent arbiter handles holds and appeals. A moderator watches for backseating, inappropriate aliases and unwanted personal information. Never capture a player tab, a private desk, server output or chat credentials.
- **Before entry** · Pick 100 or 128 before inviting anyone. A full 100-seat draw needs 100 ready players. The lobby can accept up to 256 entries. Invite reserves and explain the random selection to everyone. Being early does not guarantee a seat. With nine or more ready, the host may explicitly confirm the smaller field. Every ready person enters and an odd field gives one person an opening rest. There is no automatic backfill or late substitution after the draw.
- **At draw** · Check the ready count. Obtain the last word for the draw publicly and enter it once. Publish the draw proof from the room. This makes the calculation checkable. The operator still controls the server and admission list.
- **During play** · Use the host filters for missing check-ins, held boards and questions. Confirm the official result through the desk before announcing it. Keep all live boards private. OBS shows the field or an approved study. If the Twitch bridge drops, continue on the web. If the game server fails, restart the same version against the same persistent data. Confirm affected clocks are stopped or in recovery before resuming.
- **After play** · Allow PGN downloads before creating a new event. Set and communicate a retention window covering SQLite, logs, keys and backups. Invite feedback privately. Ask “When were you unsure what happened next?” and “Could you find your player again without asking chat?”

## Release decision

The design is ready for a controlled rehearsal. The next evidence to collect is a private hosted event with human players, moderators and a test channel. Exercise reconnects across multiple networks, a disputed result, a consent withdrawal and a chat outage. Measure time to first move, time spent waiting after games, successful returns after breaks, browser performance and move response times from actual player regions. Stop and investigate any incorrect result, audience leak or clock disagreement. A real public launch remains a separate decision.
