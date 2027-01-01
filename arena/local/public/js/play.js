import { personalPath } from "./field.js";
/** The player's quiet room. One line says what is happening. The board never moves or reloads. */
import { Board, spoken } from "./board.js";
import { bracketView } from "./ring.js";
import { $, at, chime, clock, comfortPanel, copy, dialog, h, hearts, onPrefs, plural, prefs, region, say, span } from "./ui.js";
import { replay, toPgn, START_FEN, toUci } from "../core/chess.js";

const WHY = { checkmate: "checkmate", stalemate: "stalemate", material: "not enough pieces to give mate", repetition: "the same position for the third time", fifty_moves: "fifty moves without a capture or pawn move", resignation: "resignation", timeout: "time", timeout_material: "time ran out, but the other side didn't have enough pieces to win", arbiter: "the arbiter's decision", withdrawal: "a player leaving", draw_odds: "a drawn decider, which Black wins", absent: "a missed check-in", both_absent: "two missed check-ins", pass: "an empty seat", stopped: "the event stopping" };


export function mountSeat(root, net, { returnKey = null, demo = false, portraitFor = null } = {}) {
  const el = {
    banner: h("section#banner", h("p", "Opening your seat.")), turn: h("p.turn"), latest: h("span.last-ply"), box: h("div"), confirm: h(".confirm"), file: h(".files", { "aria-hidden": "true" }),
    them: h(".plate"), me: h(".plate"), side: h("div"), after: h("section.outside"), signal: h("p.signal"), error: h("p.error", { role: "alert" }),
  };
  const table = h(".table", h(".turnline", el.turn, el.latest), el.them, el.box, el.file, el.me, el.confirm);
  // Keep this control mounted through moves, clock updates and Focus Shield.
  // The preference belongs to this event seat, including its other devices.
  const privacySummary = h("summary"), privacyStatus = h("small", { role: "status" });
  let privacyPending = false;
  const noSpotlight = h("input#no-spotlight", { type: "checkbox", "aria-labelledby": "privacy-label",
    "aria-describedby": "privacy-hint", onclick: e => { if (privacyPending) e.preventDefault(); }, onchange: setPrivacy });
  const privacy = h("details#stream-privacy", { hidden: true }, privacySummary,
    h("label.tick", noSpotlight, h("span", h("span#privacy-label", "Keep me out of the spotlight"),
      h("small#privacy-hint", "Your seat and results stay public. Opting out also cancels permission to show your games. To share later, give permission again."))),
    privacyStatus);
  const room = h(".room", table, h("div", el.side, !demo && privacy, el.error, el.signal));
  room.hidden = true;
  root.replaceChildren(el.banner, room, el.after, comfortPanel({ play: true }));
  const board = new Board(el.box, { label: "Your board", onMove: choose });
  const originalTitle = document.title;
  let view, preview = null, sending = false, lastSeen = "", cued = null, peek = 0, picks = {};

  const act = async (cmd) => {
    el.error.textContent = "";
    const r = await net.send(cmd);
    if (!r.ok) el.error.textContent = r.message || "That didn't go through.";
    return r;
  };
  const game = () => replay(view.board.moves);
  const connected = () => net.status === "live" || (demo && net.status === "local");
  const myTurn = () => connected() && view?.board?.status === "running" && view.board.turn === view.board.colour;

  async function setPrivacy() {
    const requested = noSpotlight.checked;
    privacyPending = true;
    noSpotlight.setAttribute("aria-disabled", "true");
    privacyStatus.textContent = "Saving…";
    const r = await net.send({ type: "privacy", noSpotlight: requested });
    privacyPending = false;
    noSpotlight.removeAttribute("aria-disabled");
    if (!r.ok) noSpotlight.checked = !!view.me?.noSpotlight;
    privacyStatus.textContent = r.ok ? "Saved for this event." : r.message || "Couldn’t save. Please try again.";
  }

  function showPrivacy() {
    privacy.hidden = demo || view.config.size <= 8;
    if (privacy.hidden) return;
    const off = !!view.me.noSpotlight;
    if (!privacyPending) noSpotlight.checked = off;
    const label = off ? "Stream privacy · Spotlight off" : "Stream privacy · Spotlight allowed";
    if (privacySummary.textContent !== label) privacySummary.textContent = label;
  }

  // Restore an unsubmitted preview only on the very same committed position.
  // Network retries belong to net.js and only apply to an already sent move.
  const positionKey = b => JSON.stringify([view.id, view.me.id, b.id, b.colour, b.moves]);
  let focusBeforePreview;
  function cancelPreview() {
    preview = null;
    paintBoard();
    if (focusBeforePreview?.isConnected) focusBeforePreview.focus({ preventScroll:true });
  }
  function choose(uci) {
    if (!myTurn() || sending) return;
    if (prefs().confirm) {
      focusBeforePreview = document.activeElement;
      preview = { uci, position: positionKey(view.board) };
      paintBoard();
      $("send")?.focus();
      return;
    }
    play(uci);
  }
  async function play(uci, fromKeyboard = false) {
    if (!myTurn() || sending) return;
    const b = view.board; preview = null; sending = { uci, game: b.id, turn: b.moves.length }; paintBoard();
    if (fromKeyboard && focusBeforePreview?.isConnected) focusBeforePreview.focus({ preventScroll:true });
    const r = await act({ type: "move", game: b.id, turn: b.moves.length, uci });
    sending = false; if (!r.ok) say(r.message); paintBoard();
  }

  function paintBoard() {
    const b = view?.board;
    if (!b) { preview = null; return; }
    const live = connected();
    if (preview && (preview.position !== positionKey(b) || b.turn !== b.colour || b.status !== "running")) preview = null;
    const inFlight = sending && sending.game === b.id && sending.turn === b.moves.length;
    const g = game(), shown = live && (inFlight ? sending.uci : preview?.uci); let fen = g.fen();
    if (shown && myTurn()) fen = replay([shown], fen).fen();
    board.set({ fen, side: b.colour, seat: myTurn() && !shown ? b.colour : null, last: b.moves.at(-1) || null, preview: shown || null });
    const free = !shown && myTurn();
    const sans = g.history();
    const turn = free ? (g.isCheck() ? "Your move. You're in check." : "Your move") : b.opponent + " is thinking";
    const label = !live ? "Reconnecting" : inFlight ? "Sending your move" : preview ? "Check your move"
      : b.status === "running" ? turn : b.status === "held" ? "Both clocks are stopped" : "Your board is ready";
    if (el.turn.textContent !== label) el.turn.textContent = label;
    const latest = !live ? (b.status === "running" ? "Clocks may be running" : "Waiting for the board")
      : sans.length ? "Last · " + sans.at(-1) : "";
    if (el.latest.textContent !== latest) el.latest.textContent = latest;
    if (!live) {
      region(el.confirm, ["offline", !!preview, !!inFlight], () =>
        inFlight ? h("p.quiet", "Waiting to confirm your move. No need to send it again.")
        : preview ? h("p.quiet", "Your preview hasn’t been sent.") : null);
      return;
    }
    region(el.confirm, [preview, prefs().confirm], () => preview ? [h("span", `Play ${replay([preview.uci], g.fen()).history()[0]}? Your clock is still running.`), h("button#send.primary", { type: "button", onclick: e => play(preview.uci, e.detail === 0) }, "Send move"), h("button", { type: "button", onclick: cancelPreview }, "Take it back")] : null);
    region(el.file, [b.colour], () => [..."abcdefgh"].sort((x, y) => (b.colour === "w" ? 1 : -1) * (x < y ? -1 : 1)).map((f) => h("span", f)));
    const seen = `${b.id}:${b.moves.length}:${b.status}`;
    if (seen !== lastSeen) {
      const [id, n, st] = lastSeen.split(":");
      if (b.status === "checkin" && !b.present && id !== b.id) { say("Your next board is ready. Check in when you’re set."); chime(); }
      if (b.status === "running" && (id !== b.id || st !== "running")) {
        const last = sans.length ? " Last move, " + spoken(sans.at(-1)) + "." : "";
        say("You have " + (b.colour === "w" ? "White." : "Black.") + last + " " + label);
        chime(); cued = null;
      }
      else if (id === b.id && Number(n) !== b.moves.length && myTurn()) { say(`${b.opponent} played ${spoken(sans.at(-1))}. Your move.`); chime(); }
      else if (id === b.id && st !== b.status && b.status === "held") say("Both clocks are stopped.");
      lastSeen = seen;
    }
  }

  function left(b, colour) { return b.clock[colour] - (b.status === "running" && b.turn === colour ? Math.max(0, net.now() - b.turnAt) : 0); }
  function paintClocks() {
    const b = view?.board; if (!b) return;
    const mode = prefs().clocks, now = Date.now();
    for (const [plate, colour, name] of [[el.them, b.colour === "w" ? "b" : "w", b.opponent], [el.me, b.colour, `${view.me.alias} (you)`]]) {
      const ms = left(b, colour), show = mode === "always" || now < peek || (mode === "low" && ms < 60_000);
      if (!connected()) {
        region(plate, [name, colour, b.id, "offline"], () => [h("span", name + ", " + (colour === "w" ? "White" : "Black")), h("span.time", { "aria-label":"Time unavailable" }, "–:––")]);
        continue;
      }
      if (region(plate, [name, colour, show, b.id], () => [h("span", portraitFor?.(name,colour === b.colour), `${name}, ${colour === "w" ? "White" : "Black"}`), show ? h("span.time") : h("button.time", { type: "button", onclick: () => { peek = Date.now() + 5000; say(`You have ${span(left(b, b.colour))}. ${b.opponent} has ${span(left(b, b.colour === "w" ? "b" : "w"))}.`); paintClocks(); } }, "Show time")])) { /* rebuilt */ }
      const t = plate.querySelector("span.time");
      if (t) { const text = clock(ms); if (t.textContent !== text) t.textContent = text; t.classList.toggle("on", b.status === "running" && b.turn === colour); }
    }
    if (prefs().cues && myTurn() && !preview && !sending) {
      const ms = left(b, b.colour), mark = [10, 30, 60].find((s) => ms <= s * 1000);
      if (mark && (cued === null || mark < cued)) {
        cued = mark;
        const message = mark === 60 ? "One minute or less" : mark + " seconds or less";
        say(el.turn.textContent + ". " + message + " left.");
        el.latest.textContent = message;
      }
      if (cued && ms > 75_000) cued = null;
    }
  }

  const readyButton = (b, label) => h("button#ready.primary", { type: "button", disabled: b.present, onclick: () => act({ type: "ready", game: b.id }) }, b.present ? "You're checked in" : label);
  async function leaveNow() {
    const inGame = view.board?.status === "running" || view.board?.status === "held";
    if (await dialog({ title: view.phase === "lobby" ? "Give up your seat?" : "Leave the tournament?", danger: true, yes: "Leave", body: view.phase === "lobby" ? "You can enter again until the draw. Invitation-only events require another code." : [inGame ? "This ends your current game and your run." : "This ends your run.", "Results that are already final stay as they are. Nobody will be told why."] })) act({ type: "withdraw" });
  }
  async function callArbiter() {
    const kind = h("select#call-kind", [["help", "Something isn't working"], ["dead", "Neither side can win this position"], ["fairplay", "I suspect outside help"], ["safety", "Someone is making me uncomfortable"]].map(([v, t]) => h("option", { value: v }, t)));
    const note = h("textarea#call-note", { maxLength: 240 });
    if (await dialog({ title: "Message the arbiter", yes: "Send", body: [h("label.field", h("span", "What is it about?"), kind), h("label.field", h("span", "Anything to add? You can leave this empty."), note), "Only the host and arbiter see this. If a game is running, your clock keeps running."] })) {
      const r = await act({ type: "call", kind: kind.value, note: note.value }); if (r.ok) say("Message sent.");
    }
  }

  function banner() {
    const v = view, n = v.next, b = v.board, now = net.now(), breather = v.me?.breathers > 0;
    el.banner.hidden = n.kind === "running"; if (n.kind === "running") { el.banner.dataset.sig = ""; return; }
    if (!connected()) {
      region(el.banner, ["reconnecting"], () => h(".panel", h("h1", "Reconnecting"), h("p", "Wait here for the latest update. Your seat will refresh automatically.")));
      return;
    }
    const until = b?.status === "checkin" ? (b.grace ? b.graceUntil : b.startsAt) - now : b?.hold ? (b.hold.resumeAt ?? b.hold.readyBy ?? now) - now : n.kind === "review" ? (v.matches.find((m) => m.node === n.node)?.sealAt ?? now) - now : 0;
    const count = $("count"); if (count) { const t = span(until); if (count.textContent !== t) count.textContent = t; }
    const m = v.matches?.find((x) => x.node === n.node);
    region(el.banner, [n, v.me, v.note, v.phase, v.entries, b && [b.id, b.status, b.startsAt, b.grace, b.present, b.hold, b.moved], m && [m.status, m.reason, m.won, m.sealAt, m.questionedByMe]], () => h(".panel", {
      lobby: () => [h("h1", v.me.ready ? "You're ready" : "You're in the lobby"), h("p", v.me.ready ? "The host will make the draw when enough people are ready. Your first game starts at least three minutes after that, and the exact time will appear here." : "Press the button when you're set for the evening. Only ready players go into the draw."), v.note && h("p", v.note),
        h(".row", h("button#ready.primary", { type: "button", onclick: () => act({ type: "ready", ready: !v.me.ready }) }, v.me.ready ? "I'm not ready after all" : "I'm ready"), !demo && h("a", { href: "./practice", target: "_blank" }, "Try the controls first"))],
      not_drawn: () => [h("h1", "Your name wasn't drawn this time"), h("p", "The draw has closed. Only ready players could be drawn. You can still follow a seat and solve positions with the room.")],
      checkin: () => [h("h1", b.grace ? "We're holding your game open" : `You play ${b.opponent} next`),
        b.grace ? h("p", b.present ? `${b.opponent} hasn't checked in yet. If they don't arrive, the match goes to you.` : "Check in now to receive a new start time.") : h("p", `${b.decider ? `The first game was drawn, so this one decides the match. You have ${b.colour === "w" ? "White and five minutes, and you need to win" : "Black and four minutes, and a draw is enough"}.` : `You have ${b.colour === "w" ? "White" : "Black"}. ${span(b.clock[b.colour])} each, plus ${b.inc / 1000} seconds a move.`}`),
        h("p.big-time", h("span#count", span(until))), b.moved && h("p.quiet", "This start was moved by three minutes for a breather."),
        h(".row", readyButton(b, "Check in"), breather && !b.grace && !b.moved && h("button#breather", { type: "button", onclick: () => act({ type: "breather", game: b.id }) }, "Take three more minutes")),
        breather && !b.grace && !b.moved && h("p.quiet", "You have one breather for the event. It moves the start for this wave, and nobody is told who used it.")],
      held: () => [h("h1", "Both clocks are stopped"), h("p", b.hold.reason === "service" ? "Arena had a problem on our side. Your clocks are back to where this turn began." : "The arbiter has paused this board. Nothing is wrong with your connection."),
        b.hold.resumeAt ? h("p.big-time", "Clocks restart in ", h("span#count", span(until))) : b.hold.released ? [h("p", "Play goes on ten seconds after you're both ready, or when this runs out:"), h("p.big-time", h("span#count", span(until))), h("button#ready.primary", { type: "button", disabled: b.hold.ready, onclick: () => act({ type: "ready", game: b.id }) }, b.hold.ready ? "Waiting for your opponent" : "I'm ready to go on")] : h("p", "You can look away. A button will appear here when play can go on.")],
      review: () => [h("h1", m.won ? "You won the match" : "You lost this match"), h("p", `It was decided by ${WHY[m.reason] || m.reason}.`),
        m.status === "held" ? h("p", m.questionedByMe ? "The arbiter is looking at your question. The next wave waits for the answer." : "The arbiter is checking this result. The next wave waits for the answer.") : [h("p", m.sealAt ? "The result becomes final in " : demo ? "The result becomes final five seconds after the other boards finish." : "The result becomes final a minute after the other boards finish.", m.sealAt && h("span#count", span(until))), !demo && h("button#question", { type: "button", onclick: async () => { const note = h("textarea#q-note", { maxLength: 240 }); if (await dialog({ title: "Question this result?", yes: "Ask the arbiter", body: ["The next wave waits while the arbiter looks. Use this for a fault or a wrong result.", h("label.field", h("span", "What happened?"), note)] })) act({ type: "challenge", node: m.node, note: note.value }); } }, "Something was wrong with this result")]],
      off: () => [!v.matches.length && h("p.kicker", "Opening rest · Both hearts intact"), h("h1", n.wave > v.wave + 1 || !n.notBefore ? `You can rest until wave ${n.wave}` : "You're done with this wave"), n.notBefore && h("p.big-time", `Not before ${at(n.notBefore)}`), h("p", "This page will show the exact time and a check-in button once your match is set.")],
      intermission: () => [h("h1", "That's all for this session"), h("p", v.me.hearts ? `You're still in, with ${plural(v.me.hearts, "heart")}. ${n.wave ? `You next play in wave ${n.wave}.` : ""}` : "Your run is over."), h("p", v.note || "The host will announce when play picks up again. Your seat is saved in this browser.")],
      out: () => [h("h1", "Your run is over"), h("p", demo ? "Both hearts are spent. Replay your games below or follow the remaining players in the bracket." : "Both hearts are spent. Thank you for playing. Your games are below.")],
      left: () => [h("h1", "You've left the tournament"), h("p", "Your finished games are below if you want them.")],
      finished: () => [h("h1", n.champion ? "You're the last board standing" : v.champion ? `${v.champion} is the last board standing` : "The event has ended"), h("p", "Your games are below. Copy them if you'd like to keep them.")],
    }[n.kind]?.() || h("p", "One moment.")));
  }

  function side() {
    const v = view, b = v.board, on = b && ["running", "held"].includes(b.status);
    region(el.side, [v.me, on && b.id, on && b.moves, on && b.status, v.calls, !!returnKey], () => [
      h("p.quiet.seat-link-state",{hidden:true},"Reconnecting. Controls will return with your board."),
      h(".panel", h(".plate", h("span", "Your hearts"), hearts(v.me.hearts)),
        on && [h("p.moves", { tabIndex: 0, "aria-label": "Moves" }, replay(b.moves).history().map((s, i) => [i % 2 === 0 && h("b", `${i / 2 + 1}.`), " ", s])),
          h("form.moveform", { onsubmit: (e) => { e.preventDefault(); const uci = myTurn() ? toUci(game(), $("typed").value) : null; if (!uci) { el.error.textContent = !connected() ? "Wait for the board to reconnect." : myTurn() ? "That isn't a legal move here. Try something like Nf3 or g1f3." : "It's your opponent's turn."; return; } $("typed").value = ""; el.error.textContent = ""; choose(uci); } }, h("label.sr", { htmlFor: "typed" }, "Type a move"), h("input#typed", { autocomplete: "off", autocapitalize: "off", spellcheck: false, maxLength: 10, placeholder: "Type a move" }), h("button", "Play"))],
        h(".row", { style: "margin-top:14px" },
          on && h("button", { type: "button", onclick: async () => { if (await dialog({ title: "Resign this game?", yes: "Resign", danger: true, body: "You stay in the tournament if you have a heart left." })) act({ type: "resign", game: b.id }); } }, "Resign game"),
          !demo && h("button", { type: "button", onclick: callArbiter }, "Message the arbiter"),
          ["lobby", "in"].includes(v.me.status) && v.phase !== "finished" && h("button.danger", { type: "button", onclick: leaveNow }, v.phase === "lobby" ? "Give up seat" : "Leave tournament"))),
      v.calls.filter((c) => !c.done).length > 0 && h("p.quiet", "Your message is with the arbiter."),
      returnKey && !on && h("details", h("summary", "Use another device"), h("p.quiet", "Make a private, single-use key to open your seat elsewhere. A new key replaces the old one."), h("button", { type: "button", onclick: async (e) => { const r = await returnKey(); e.target.replaceWith(h("p.code", { tabIndex: 0 }, r.key || r.message)); } }, "Make a return key")),
    ]);
    const offline = !connected();
    el.side.querySelector(".seat-link-state").hidden = !offline;
    // Preserve a draft, but never let a stale form look actionable.
    for (const node of el.side.querySelectorAll("input,button")) node.disabled=offline;
  }

  // ---------- finished games and One Useful Move ----------
  function after() {
    const v = view, done = v.matches.filter((m) => m.games.length);
    region(el.after, [done, v.bracket, v.next.kind, v.me.noSpotlight], () => [
      !demo && v.config.size > 8 && !v.board && ["review","off","out","intermission"].includes(v.next.kind) &&
        h("p.quiet", h("a", { href: "./#break-studies", target:"_blank", rel:"noopener" }, "Visit the room in another tab"),
          v.me.status==="in" && v.phase==="running" ? " · Leave this seat open for your next check-in." : " · Follow a seat or try a puzzle."),
      done.length > 0 && h("h2", "Your games"),
      done.map((m) => h("details.panel", { open: $(`g-${m.node}`)?.open, id: `g-${m.node}` }, h("summary", `Wave ${m.wave}, against ${m.opponent || "an empty seat"}. ${m.won === null ? "No result" : m.won ? "Won" : "Lost"}${m.status === "sealed" ? "" : ", not final yet"}`), m.games.map((g) => viewer(m, g)))),
      v.bracket.length > 0 && (v.config.size > 8 ? personalPath(v) : [h("h2", "Bracket"), bracketView(v)]),
    ]);
  }
  function viewer(m, g) {
    if (g.unplayed || !g.moves.length) return h("p.quiet", g.unplayed ? "This game wasn't played." : "No moves were played.");
    const record = () => g.pgn ?? toPgn({...g.pgnHeaders, moves:g.moves, outcome:g.outcome});
    const id = g.id, box = h("div"), b = new Board(box, { label: "Finished game", small: true }), line = h("p.code"), sans = replay(g.moves).history();
    const go = (n) => { picks[id] = Math.max(0, Math.min(g.moves.length, n)); show(); };
    const show = () => { const n = picks[id] ?? g.moves.length; b.set({ fen: n ? replay(g.moves.slice(0, n)).fen() : START_FEN, side: g.colour, last: g.moves[n - 1] || null }); line.textContent = n ? `${Math.ceil(n / 2)}${n % 2 ? "." : "..."} ${sans[n - 1]}` : "Start"; const pickEl = $(`pick-${id}`); if (pickEl) pickEl.disabled = n === 0; };
    const agreed = m.consent === true, mine = m.moment?.game === id ? m.moment : null;
    const out = h(".past", h("div", box, h(".row", { style: "margin-top:10px" }, h("button", { type: "button", "aria-label": "First move", onclick: () => go(0) }, "Start"), h("button", { type: "button", onclick: () => go((picks[id] ?? g.moves.length) - 1) }, "Back"), h("button", { type: "button", onclick: () => go((picks[id] ?? g.moves.length) + 1) }, "Forward"), line)),
      h("div", h("p", g.stopped ? "The event was stopped during this game." : `${g.outcome.winner === null ? "Drawn" : g.outcome.winner === g.colour ? "You won" : "You lost"} by ${WHY[g.outcome.reason]}.`),
        h(".row", h("button", { type: "button", onclick: (e) => copy(record(), e.target) }, "Copy PGN"), h("button", { type: "button", onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([record()], { type: "application/x-chess-pgn" })), download: `arena-${id}.pgn` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } }, "Download PGN")),
        h("p.quiet", "A PGN file keeps the moves on your device so you can study the game later."),
        !demo && !view.me.noSpotlight && m.status === "sealed" && [h("h3", "One Useful Move"), h("p", "Step to a move you'd like the room to see, even one you missed. The host can only show it if you and your opponent both agree. Neither of you is told what the other chose."),
          h("label.tick", h("input", { type: "checkbox", id: `yes-${id}`, checked: agreed, onchange: (e) => act({ type: "consent", node: m.node, yes: e.target.checked }) }), h("span", "Positions from this match may be shown", h("small", "You can change your mind and it comes off screen. Recordings of the stream can't be undone."))),
          h("label.field", h("span", "What were you thinking? Optional."), h("textarea", { id: `th-${id}`, maxLength: 240, value: mine?.thought || "" })),
          h("label.tick", h("input", { type: "checkbox", id: `nm-${id}`, checked: !!mine?.showName }), h("span", "Show my event name with it")),
          h(".row", h("button", { type: "button", id: `pick-${id}`, onclick: async () => { const r = await act({ type: "moment", node: m.node, game: id, ply: (picks[id] ?? g.moves.length) - 1, thought: $(`th-${id}`).value, showName: $(`nm-${id}`).checked }); if (r.ok) say("Offered to the host."); } }, mine ? "Offer this move instead" : "Offer this move"), mine && h("button", { type: "button", onclick: () => act({ type: "moment", node: m.node, game: null }) }, "Take my offer back")),
          mine && h("p.quiet", `Offered: ${sans[mine.ply]}, move ${Math.floor(mine.ply / 2) + 1}.`)]));
    queueMicrotask(show); show();
    return out;
  }

  function signal() {
    const bad = !connected(); el.signal.classList.toggle("bad", bad);
    const t = net.status === "local" ? "" : bad ? "Connection lost. Trying again. If a game is running, your clock keeps going." : `Connected${net.ping != null ? `, ${net.ping} ms` : ""}`;
    if (bad !== signal.bad && signal.bad !== undefined) {
      const current = view.next.kind === "running" ? el.turn.textContent : el.banner.querySelector("h1")?.textContent;
      say(bad ? "Reconnecting. Clocks may be running." : "Connected again. " + (current || ""));
    }
    if (el.signal.textContent !== t) el.signal.textContent = t;
    signal.bad = bad;
  }
  function paint() {
    if (!view?.me) return;
    room.hidden = false;
    const on = view.next.kind === "running"; table.hidden = !view.board || (!on && !connected()); room.style.gridTemplateColumns = table.hidden ? "minmax(0,1fr)" : "";
    document.body.classList.toggle("shielded", on && prefs().shield); document.body.classList.toggle("no-coords", !prefs().coords);
    if (!demo) {
      const check = view.next.kind === "checkin" && !view.board?.present;
      const title = !connected() ? "Reconnecting · Stillpoint"
        : check || myTurn() ? (check ? "Check in" : "Your move") + " · Wave " + view.wave + " · Stillpoint" : originalTitle;
      if (title !== document.title) document.title = title;
    }
    banner(); paintBoard(); paintClocks(); side(); showPrivacy(); after(); signal();
  }
  net.on("view", (v) => { view = v; paint(); });
  net.on("state", () => {
    if (net.status === "reconnecting") {
      if (view?.me) paint();
      else el.banner.textContent = "Reconnecting. Waiting for your seat.";
    } else if (view?.me && net.status === "live" && !signal.bad) signal();
    // The fresh view follows a reconnect. Never announce the old position first.
  });
  onPrefs(paint);
  setInterval(() => { if (view?.me) { paintClocks(); banner(); } }, 100);
}
