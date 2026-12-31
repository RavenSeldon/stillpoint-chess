import { connect, post } from "./net.js";
import { Board } from "./board.js";
import { MIN_FIELD, waveCount } from "../core/bracket.js";
import { $, at, clock, copy, dialog, h, plural, region, span } from "./ui.js";

const root = $("desk"), KIND = { help: "Something isn't working", dead: "Says neither side can win", fairplay: "Suspects outside help", safety: "Feels uncomfortable with someone" };
$("out").onclick = async () => { await post("/api/leave-desk"); location.replace("./host"); };
const key = decodeURIComponent(location.hash.slice(1)); if (key) history.replaceState(null, "", "./host");
if (key) { const r = await post("/api/staff", { key }); if (!r.ok) signIn(r.message); else open(); } else open();

function signIn(message = "") {
  root.replaceChildren(h("h1", "Sign in to the desk"), h("form.panel", { onsubmit: async (e) => { e.preventDefault(); const r = await post("/api/staff", { key: $("key").value }); r.ok ? location.reload() : ($("kwhy").textContent = r.message); } },
    h("label.field", { htmlFor: "key" }, h("span", "Host or arbiter key"), h("input#key", { type: "password", required: true, autocomplete: "off" })), h("p#kwhy.error", { role: "alert" }, message), h("button.primary", "Sign in")));
}

// Keep controls mounted while status changes. The queue, roster and offer
// browser render only a page of results, even for a full invitation list.
function directory({ id, title, hint, filters, tags, search, draw, pageSize = 8 }) {
  let rows = [], page = 0;
  const list = h(".desk-list"), range = h("small"), count = h("span.desk-count");
  const query = h("input", { type: "search", id: id + "-search", placeholder: hint,
    "aria-label": hint, oninput: () => { page = 0; render(); } });
  const filter = h("select", { id: id + "-filter", "aria-label": "Filter " + title.toLowerCase(),
    onchange: () => { page = 0; render(); } },
    Object.entries(filters).map(([value,label]) => h("option", { value }, label)));
  const tools = h(".desk-tools", query, filter);
  const prev = h("button", { type: "button", "aria-label": "Previous page of " + title, onclick: () => { page--; render(); } }, "Previous page");
  const next = h("button", { type: "button", "aria-label": "Next page of " + title, onclick: () => { page++; render(); } }, "Next page");
  const pager = h(".desk-pages", prev, range, next);
  const el = h("section", { id, tabIndex: -1, "aria-label": title },
    h(".desk-title", h("h2", title), count), tools, pager, list);

  function render() {
    const q = query.value.trim().toLowerCase();
    const by = filter.value;
    const matches = rows.filter(row => (!by || tags(row).includes(by)) && (!q || search(row).toLowerCase().includes(q)));
    const pages = Math.ceil(matches.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    const first = page * pageSize;
    const shown = matches.slice(first, first + pageSize);
    count.textContent = (q || by ? matches.length + " / " : "") + rows.length;
    prev.disabled = !page;
    next.disabled = page + 1 >= pages;
    pager.hidden = pages < 2;
    tools.hidden = rows.length <= pageSize && !q && !by && !tools.contains(document.activeElement);
    range.textContent = `${first + 1}–${first + shown.length} of ${matches.length}`;
    // Do not swap focused controls for unrelated changes on another page.
    if (shown.length) region(list, shown, () => shown.map(draw));
    else region(list, [id, "empty"], () => h("p.quiet", "No matches. Try a different search or filter."));
  }
  return {
    el,
    set(data) { rows = data; render(); },
    select(by = "", q = "") { filter.value = by; query.value = q; page = 0; render(); },
    reset() { rows = []; page = 0; filter.value = query.value = ""; delete list.dataset.sig; }
  };
}

const attention = m => m.game.status === "held" || m.status === "held";
const missing = g => g.status === "checkin"
  ? [["w", g.white], ["b", g.black]].filter(([c]) => !g.present[c]).map(([, n]) => n)
  : [];
const status = m => attention(m) ? "hold" : missing(m.game).length ? "waiting"
  : m.status === "provisional" ? "review" : m.game.status;
const category = p => p.status === "lobby" ? p.ready ? "ready" : "waiting" : p.status;

function open() {
  const net = connect("desk"), err = h("p.error", { role: "alert" });
  const act = async cmd => {
    err.textContent = "";
    if (net.status !== "live") {
      err.textContent = "Waiting to reconnect. Try again once the desk is back online.";
      return { ok: false };
    }
    const r = await net.send(cmd);
    if (!r.ok) err.textContent = r.message;
    return r;
  };
  const btn = (label, cmd, cls = "") => h("button", { type: "button", className: cls, onclick: () => act(typeof cmd === "function" ? cmd() : cmd) }, label);
  const sure = (label, title, body, cmd) => h("button.danger", { type: "button", onclick: async () => {
    if (await dialog({ title, body, yes: label, danger: true })) act(cmd);
  } }, label);
  const ask = async (title, label, build) => {
    const why = h("input#why", { maxLength: 240, required: true });
    if (await dialog({ title, yes: label, body: [h("label.field", h("span", "Reason, for the private record"), why)] })) act(build(why.value));
  };
  const jump = el => { el.focus({ preventScroll: true }); el.scrollIntoView({ block: "start" }); };
  const nav = (label, to) => h("button", { type: "button", onclick: () => jump(to) }, label);
  const section = id => h("section.panel", { id, tabIndex: -1 });
  const now = section("now"), stage = section("broadcast"), stageControls = h("div"),
    twitch = h("div"), setup = section("setup"), invitations = h("div"),
    selection = h(".desk-picks"), summary = h(".desk-summary");
  const selected = new Set();
  const boards = directory({
    id: "boards", title: "Open boards", hint: "Find a board or player",
    filters: { "": "All open boards", hold: "Held or disputed", waiting: "Missing check-in", checkin: "Both ready", running: "Playing", review: "Awaiting result", decider: "Deciders" },
    tags: m => [status(m), m.game.decider && "decider"],
    search: m => [m.node,...m.players].join(" "), draw: boardRow
  });
  const calls = directory({
    id: "calls", title: "Messages", hint: "Find a player or note", pageSize: 4,
    filters: { "": "All messages", safety: "Safety", help: "Technical help", fairplay: "Fair play", dead: "Dead position" },
    tags: c => [c.kind], search: c => [c.alias,c.note].join(" "), draw: callRow
  });
  const people = directory({
    id: "people", title: "Players", hint: "Search by event name",
    filters: { "": "Everyone", ready: "Ready to draw", waiting: "Not ready", offline: "Seat disconnected", in: "Playing", last: "One heart", out: "Out", left: "Left", not_drawn: "Not drawn" },
    tags: p => [category(p), p.offline && "offline", p.status === "in" && p.hearts === 1 && "last"],
    search: p => p.alias, draw: playerRow
  });
  const offers = directory({
    id: "offers", title: "Positions", hint: "Find a position or board", pageSize: 6,
    filters: { "": "All positions", study: "Studies", match: "Player offers" },
    tags: m => [m.key.startsWith("study:") ? "study" : "match"],
    search: m => [m.key.split(":")[0],m.title,m.by,m.thought].join(" "), draw: offerRow
  });
  const queues = [boards, calls, people, offers];
  const connection = h("span.quiet", { role: "status" }, "Connecting…");
  const title = h("h1"), role = h("span.kicker");
  const messages = nav("Messages", calls.el), active = h("button", { type: "button" }, "Boards");
  // No fragment navigation. On this page the URL fragment is a sign-in key.
  const links = h("nav.desk-links", { "aria-label": "Desk shortcuts" },
    nav("Overview", now), messages, active, nav("On stream", stage), nav("Players", people.el), nav("Event", setup));
  const setupControls = h("div");
  setup.append(h("h2", "Event"), setupControls, invitations);
  const pin=h("input#pin-slot",{type:"number",min:1,required:true,"aria-label":"Seat to feature",placeholder:"Seat"});
  const leaders=h(".row"), pinned=h("div"), bulletin=h(".desk-recap",{role:"status",hidden:true});
  const director=h("section.desk-thread",{hidden:true},h("h3","Red Thread"),pinned,leaders,
    h("form.row",{onsubmit:e=>{e.preventDefault();act({type:"featureThread",slot:Number(pin.value)});}},
      pin,h("button","Pin seat"),btn("Automatic",{type:"featureThread",slot:0})),
    h("small","Pin a seat for the overlay. Automatic needs three nominations for one seat. Otherwise eligible pairings rotate. A private player can’t be pinned."));
  stage.append(h("h2", "On stream"), twitch, director, stageControls, selection, offers.el);
  for (const d of [boards,calls,people]) d.el.classList.add("panel");
  root.replaceChildren(
    h(".desk-intro", h("div", role, title), h("p.quiet", "Private desk. Keep this screen off stream.")),
    h(".desk-sticky", links, connection, err, bulletin), now, summary,
    h(".desk-layout", h("div", calls.el, boards.el, people.el), h("div", stage, setup))
  );
  net.on("state", state => { connection.textContent = state === "live" ? "Connected" : "Reconnecting…"; });
  let eventId, activeWave, inspection;
  net.on("refused", () => {
    clearInterval(timer);
    document.querySelectorAll("dialog[open]").forEach(d => d.close());
    signIn();
  });

  async function shortDraw() {
    if (!$("word").reportValidity()) return;
    const { id, config, people } = net.view;
    const phrase = $("word").value, readyCount = people.filter(p => p.ready).length;
    if (readyCount < MIN_FIELD || readyCount >= config.size) return;
    const confirmed = await dialog({
      title: `Close entry with ${readyCount} of ${config.size} seats?`,
      body: [
        "Everyone ready gets a seat. Anyone still waiting to join or mark themselves ready will miss the draw.",
        `Wave 1 has ${Math.floor(readyCount / 2)} boards${readyCount % 2 ? " and one randomly drawn rest" : ""}. The final is scheduled for wave ${waveCount(readyCount) - 1}, with one more wave if both finalists have one heart left.`
      ],
      yes: `Draw ${readyCount} players`
    });
    if (confirmed && net.view.id === id && net.view.phase === "lobby") await act({ type: "draw", phrase, readyCount });
  }

  function overview(v) {
    const ready = v.people.filter(p => p.ready).length;
    const statuses = new Set(v.desk.map(m => m.game.status));
    const held = v.desk.some(m => m.game.status === "held" && !m.game.hold.released);
    region(now, [v.id,v.phase,v.wave,v.champion,...statuses,held], () => {
      if (v.phase === "lobby") return [
        h("h2#headline"), h("p.quiet#entries"),
        h("form.desk-draw", { onsubmit: e => { e.preventDefault(); act({ type: "draw", phrase: $("word").value }); } },
          h("label.field", h("span", "Chat's word"), h("input#word", { maxLength: 80, autocomplete: "off", required: true })),
          h("button.primary#draw-seats", "Close entry and draw seats"),
          v.config.size >= 100 && h("button.primary#draw-short", { type: "button", hidden: true, onclick: shortDraw })),
        h("small", "The word and the locked secret determine the draw. Take a word from the room if chat is quiet.")
      ];
      if (v.phase === "intermission") return [
        h("h2#headline"),
        h("label.field", h("span", "Message for the room, such as the next date"), h("input#nt", { maxLength: 200, value: v.note || "" })),
        h(".row", btn("Show message", () => ({ type: "note", text: $("nt").value })), btn("Start the next session", { type: "session" }, "primary"))
      ];
      if (v.phase === "finished") return [h("h2", v.champion ? v.champion + " is the champion" : "The event has ended"),
        h("p.quiet", "You can still show finished positions, or open a new event.")];
      return [
        h("h2#headline"), h("p.quiet#totals"),
        h(".row", statuses.has("checkin") && btn("Move start by 3 minutes", { type: "delay", minutes: 3 }),
          statuses.has("running") && sure("Stop all clocks", "Stop every running board?", "Both players on every active board will pause.", { type: "hold" }),
          held && btn("Let all boards go on", { type: "release" }, "primary"))
      ];
    });
    if (v.phase === "lobby") {
      $("headline").textContent = ready + " of " + v.config.size + " ready";
      $("entries").textContent = `${v.people.length} entered · ${v.config.size} seats. ` + (ready > v.config.size
        ? "Extra names go into the same draw. Only the drawn players get a seat."
        : "Only ready players enter the draw.");
      const away = v.people.filter(p => p.ready && !v.connectedSeats.includes(p.id)).length;
      if (away) $("entries").textContent += " " + away + " marked ready with no seat connected. Check the Players list before drawing.";
      $("draw-seats").disabled = ready < v.config.size;
      const short = $("draw-short");
      if (short) {
        short.hidden = ready < MIN_FIELD || ready >= v.config.size;
        $("draw-seats").hidden = !short.hidden;
        short.textContent = `Start with ${ready} ready players…`;
        if (ready < MIN_FIELD) $("entries").textContent += ` A smaller draw needs at least ${MIN_FIELD} ready players.`;
      }
    }
    if (v.phase === "intermission") $("headline").textContent = `${plural(v.survivors, "player")} left. Next is wave ${v.wave + 1}`;
    if (v.phase === "running") {
      $("totals").textContent = `Session ${v.session} · ${plural(v.survivors, "player")} left · ${plural(v.boards, "board")} open`;
      countdown();
    }
  }

  function countdown() {
    const v = net.view, clock = $("headline");
    if (!clock || !v || v.phase !== "running") return;
    const ahead = v.startsAt - net.now();
    const heading = "Wave " + v.wave + (ahead > 0
      ? (v.desk.some(m => m.game.status === "running") ? " · Next start in " : " starts in ") + span(ahead)
      : v.desk.some(m => m.game.status === "running") ? " is being played" : " · Between games");
    if (clock.textContent !== heading) clock.textContent = heading;
  }
  // Desk-only option keys let the host reveal the right submission even when
  // two players offered identical positions. Keep controls still as votes arrive.
  function poll(v) {
    return h("section", { "aria-label": "Room vote" }, v.stage.encore&&h("strong","Room Encore · Show a leading offer"),
      v.stage.reopened&&h("p","The server restarted. Invite the room to vote again."),
      h("p#leader", { role: "status" }),
      v.stage.options.map(({ n, title }, i) => h(".row",
        h("span", { style: "flex:1" }, title),
        h(`span.code#count-${n}`),
        v.pollKeys?.[i] && h("button", { id: `reveal-${n}`, type: "button",
          onclick: () => act({ type: "stage", mode: "moment", key: v.pollKeys[i], ...(v.stage.encore && {encore:true,pollId:v.stage.id}) }) },
          `Show option ${n}`))));
  }
  function tally({ options, votes, encore }) {
    const top = Math.max(...votes);
    const leaders = options.filter((_, i) => votes[i] === top).map(o => o.n);
    const label = !top ? "Waiting for votes." : leaders.length > 1
      ? `Tie between options ${leaders.join(", ")}. Choose one to show.`
      : `Option ${leaders[0]} leads. Show it when you're ready.`;
    if ($("leader").textContent !== label) $("leader").textContent = label;
    options.forEach(({ n }, i) => {
      const count = $(`count-${n}`), text = plural(votes[i], "vote");
      if (count.textContent !== text) count.textContent = text;
      if ($(`reveal-${n}`)) $(`reveal-${n}`).disabled=!!encore && (!top || votes[i]!==top);
      $(`reveal-${n}`)?.classList.toggle("primary", top > 0 && votes[i] === top);
    });
  }

  function boardRow(m) {
    const g = m.game, open = attention(m), arb = net.view.role === "arbiter";
    const absent = missing(g);
    const info = m.status === "held"
      ? `${m.questioned.by} questioned the result. ${m.questioned.note || ""} Currently awarded to ${m.winner || "nobody"}.`
      : m.status === "provisional" ? `${m.winner || "Nobody"} won. Final ${m.sealAt ? "at " + at(m.sealAt) : "after review"}.`
      : g.status === "held" ? g.hold.released ? "Waiting for both players to press ready." : "Clocks stopped."
      : g.status === "checkin" ? (absent.length ? "Waiting for " + absent.join(" and ") : "Both checked in") + " · " + at(g.startsAt)
      : "Being played.";
    return h("article.desk-board", { "data-state": status(m) },
      h("div", h("h3", h("span.code", m.node), " ", g.white, " · ", g.black, g.decider && " · Decider"),
        h("small", info)),
      h(".row",
        g.status === "running" && btn("Stop clocks", { type: "hold", game: g.id }),
        g.status === "held" && !g.hold.released && btn("Let it go on", { type: "release", game: g.id }),
        arb && open && h("button", { type: "button", onclick: async () => {
          if (!await dialog({ title: "Open this board?", yes: "Open", body: "Make sure this screen is private. Opening the board is recorded." })) return;
          const r = await act({ type: "inspect", node: m.node });
          if (r.ok) show(r.board);
        } }, "Look at the board"),
        arb && m.status === "held" && [
          ["uphold", "Keep result", "Keep the current result?"],
          ["swap", "Change winner", "Give the match to the other player?"],
          ["replay", "Replay", "Play the last game again?"]
        ].map(([decision,label,prompt]) => h("button", { type: "button",
          onclick: () => ask(prompt, label, why => ({ type: "ruleMatch", node: m.node, decision, why })) }, label)),
        arb && g.status === "held" && [["w", g.white + " wins"], ["b", g.black + " wins"], ["draw", "Draw"]]
          .map(([result,label]) => h("button", { type: "button",
            onclick: () => ask(label + "?", "Rule on game", why => ({ type: "ruleGame", game: g.id, result, why })) }, label))
      ));
  }

  function callRow(c) {
    return h("article.desk-board", h("div",
      h("h3", c.alias + " · " + KIND[c.kind]), h("small", at(c.at)), c.note && h("p", c.note)),
      h(".row", h("button", { type: "button", onclick: () => {
        boards.select("", c.alias);
        jump(boards.el);
      } }, "Find board"), btn("Done", { type: "callDone", id: c.id })));
  }

  function playerRow(p) {
    const v = net.view;
    const state = { ready: "Ready", waiting: "Not ready", in: plural(p.hearts, "heart"),
      out: "Out", left: "Left", not_drawn: "Not drawn" }[category(p)];
    return h(".desk-person", h("div", h("strong", p.alias), h("small", state + (p.offline ? " · Seat disconnected" : ""))),
      h(".row", h("button", { type: "button", onclick: async () => {
        const i = h("input#nn", { maxLength: 24, value: p.alias });
        if (await dialog({ title: "Change event name", yes: "Change", body: [h("label.field", h("span", "New name"), i)] })) {
          act({ type: "rename", seat: p.id, alias: i.value });
        }
      } }, "Rename"),
      ["lobby","in"].includes(p.status) && v.phase !== "finished" &&
        sure("Remove", "Remove " + p.alias + "?", v.phase === "lobby" ? "They can enter again." : "Their run ends now. This can't be undone.",
          { type: "remove", seat: p.id })));
  }

  function offerRow(m) {
    return h(".desk-offer",
      h("label.tick", h("input", { type: "checkbox", name: "opt", value: m.key,
        checked: selected.has(m.key), disabled: !selected.has(m.key) && selected.size >= 4,
        onchange: e => { if (e.target.checked) selected.add(m.key); else selected.delete(m.key); choices(); } }),
        h("span", m.key.startsWith("study:") ? m.title : "Board " + m.key.split(":")[0] + " · " + (m.by || "name hidden"),
          m.thought && h("small", m.thought))),
      btn("Show", { type: "stage", mode: "moment", key: m.key }));
  }

  // A selection can span pages. Remove withdrawn offers immediately.
  const note = h("small"), vote = h("button#start-vote", { type: "button",
    onclick: () => act({ type: "stage", mode: "vote", options: [...selected] }) }, "Let the room choose");
  const encore=btn("Open Encore vote",()=>({type:"stage",mode:"vote",encore:true,options:[...selected]}),"primary");
  selection.append(h(".row", vote, encore, h("button", { type: "button", onclick: () => { selected.clear(); choices(); } }, "Clear choices")), note);
  function choices() {
    for (const box of offers.el.querySelectorAll("[name=opt]")) {
      box.checked = selected.has(box.value);
      box.disabled = !box.checked && selected.size >= 4;
    }
    note.textContent = selected.size + " selected. Pick two to four positions for a vote.";
    vote.disabled = selected.size < 2 || selected.size > 4;
    encore.hidden = vote.disabled || [...selected].some(k=>k.startsWith("study:"));
    if(!encore.hidden)note.textContent+=" Encore lets the audience choose a player offer. You break ties.";
  }

  function broadcast(v) {
    const b=v.thread, recap=v.recap;
    director.hidden=!b;
    bulletin.hidden=!b||!recap;
    if(b){
      if(pin.dataset.round!==b.round){pin.value="";pin.dataset.round=b.round;}
      pin.max=v.seats.length;
      region(pinned,[b.total,b.open,b.reopened,v.featuredSlot,v.twitch.status],()=>h("p",
        v.featuredSlot?"Pinned · Seat "+v.featuredSlot:"Automatic",
        " · "+plural(b.total,"nomination"),
        b.open?(v.twitch.status==="live"?" · Web or !thread N":" · Web"):" · Closed",
        b.reopened&&b.open?" · Restarted, please nominate again.":""));
      region(leaders,b.leaders,()=>b.leaders.map(([slot,n])=>btn("Pin "+slot+" ("+n+")",{type:"featureThread",slot})));
      if(recap)region(bulletin,[v.id,recap,v.stage.mode],()=>[
        h("strong","Wave "+recap.wave+" settled · "+recap.left+" left"+(recap.survivors.length?" · "+recap.survivors.length+" won on one heart":"")),
        btn((v.stage.mode!=="bracket"?"End segment & replay":"Replay")+ (recap.wave===2&&recap.survivors.length?" Still Here":" wave "+recap.wave),{type:"replayThread",wave:recap.wave})]);
    }
    region(twitch, v.twitch, () => h("p.quiet",
      { off: "Twitch is off. Web votes work independently.", connecting: "Connecting to Twitch.",
        live: "Twitch connected to " + (v.twitch.login || "your channel") + (v.twitch.canPost ? "." : " · Listening only. No chat replies."),
        reconnecting: "Reconnecting to Twitch…", unlinked: "Twitch unlinked." }[v.twitch.status],
      v.twitch.detail && v.twitch.status !== "off" && " " + v.twitch.detail));
    region(stageControls, [v.id, v.pollKeys, v.stage.mode, v.stage.id, v.stage.step, v.stage.more, v.stage.title, v.stage.options], () => [
      v.stage.mode === "vote" ? poll(v) : h("p", v.stage.mode === "moment"
        ? (v.stage.encore?"Room Encore · ":"") + (v.stage.reopened&&!v.stage.step?"Invite new ideas after restart · ":"") + v.stage.title + " · " + (!v.stage.more ? "End of the line." : v.stage.step === 0 ? "Next reveals the thought." : "Next plays one move.")
        : "The field is on screen."),
      h(".row", v.stage.mode === "moment" && v.stage.more && btn("Next", { type: "stage", mode: "next" }, "primary"),
        v.stage.mode !== "bracket" && btn("Back to the field", { type: "stage", mode: "bracket" }))
    ]);
    if (v.stage.mode === "vote") tally(v.stage);
    const allowed = new Set(v.moments.map(m => m.key));
    for (const key of selected) if (!allowed.has(key)) selected.delete(key);
    offers.set(v.moments);
    choices();
  }

  function configure(v) {
    const empty = v.phase === "lobby" && !v.people.length;
    region(setupControls, [v.id, v.phase, v.entry, empty], () => [
      h("p.quiet", v.phase === "lobby"
        ? v.entry === "invite" ? "Entry is by invitation." : "Entry is open to anyone with the link."
        : "Entry has closed."),
      (v.phase === "finished" || empty) && h("form", { onsubmit: async e => {
        e.preventDefault();
        const cmd = { type: "newEvent", name: $("en").value, size: Number($("es").value), entry: $("access").value };
        if (await dialog({ title: "Open " + cmd.name + "?", yes: "Open event",
          body: `${cmd.size} seats. ${cmd.entry === "open" ? "Anyone with the link can enter." : "Players will need invitation codes."} This replaces the current room. Existing codes stop working.` })) {
          const r = await act(cmd);
          if (r.ok) jump(now);
        }
      } }, h("h3", "New event"),
        h("label.field", h("span", "Name of a new event"), h("input#en", { maxLength: 60, required: true })),
        h("label.field", h("span", "Seats"), h("select#es", [4,8,100,128].map(n => h("option", { value: n, selected: n === (v.config.capacity ?? v.config.size) },
          n + " players · " + n / 2 + " opening boards")))),
        h("label.field", h("span", "Entry"), h("select#access", h("option", { value: "invite" }, "Invitation only"), !v.config.pilot && h("option", { value: "open" }, "Open link"))),
        h("button", "Open new event")),
      v.phase !== "finished" && v.phase !== "lobby" &&
        sure("Stop the event", "Stop the whole event?", "Every board closes with no result and there is no champion. This can't be undone.", { type: "end" })
    ]);
    region(invitations, [v.id, v.phase], () => {
      if (v.phase !== "lobby") return [];
      const codes = h("textarea#codes.code", { readOnly: true, rows: 5, "aria-label": "Private invitation codes" });
      const result = h("div", { hidden: true }, h("small", "Save these codes privately before leaving this page. Each works once."), codes,
        h("button", { type: "button", onclick: e => copy(codes.value, e.currentTarget) }, "Copy codes"));
      const make = h("button", "Make invitation codes");
      return [h("h3", "Invitations"), h("p.quiet", "Making codes switches the current event to invitation only."),
        h("form", { onsubmit: async e => {
          e.preventDefault();
          const count = Number($("invite-count").value);
          if (net.view.entry !== "invite" && !await dialog({ title: "Close open entry?", yes: "Make codes",
            body: "Current entries stay. New players will need an invitation code." })) return;
          make.disabled = true;
          const r = await act({ type: "invites", count });
          make.disabled = false;
          if (r.ok && result.isConnected) {
            codes.value = [codes.value, ...r.codes].filter(Boolean).join("\n");
            result.hidden = false;
            codes.focus();
          }
        } }, h("label.field", h("span", "Number of new codes"),
          h("input#invite-count", { type: "number", min: 1, max: 256, required: true, value: v.config.size })), make), result];
    });
  }

  function show(b) {
    const box = h("div", { style: "max-width:380px" }), view = new Board(box, { label: "Stopped board" });
    view.set({ fen: b.fen });
    const w = h("input#cw", { type: "number", min: 1, max: 3600, value: Math.round(b.clock.w / 1000) });
    const k = h("input#cb", { type: "number", min: 1, max: 3600, value: Math.round(b.clock.b / 1000) });
    const d = h("dialog", { "aria-label": "Private board inspection", onclose: () => { d.remove(); inspection = null; } },
      h("h3", `${b.white} (White, ${clock(b.clock.w)}) and ${b.black} (Black, ${clock(b.clock.b)})`),
      box, h("p.code", b.moves.join(" ") || "No moves yet"),
      net.view.desk.some(m => m.game.id === b.game && m.game.status === "held") &&
        h(".row", h("label", "White seconds", w), h("label", "Black seconds", k),
          h("button", { type: "button", onclick: () => {
            d.close();
            ask("Set both clocks?", "Set clocks", why => ({ type: "setClock", game: b.game, w: w.value * 1000, b: k.value * 1000, why }));
          } }, "Set clocks")),
      h("button", { type: "button", onclick: () => d.close() }, "Close board"));
    inspection = { id: b.game, d };
    document.body.append(d);
    d.showModal();
  }

  function quickFilters(v) {
    const count = type => v.desk.filter(m => status(m) === type).length;
    const rows = [
      ["hold", "Held or disputed"], ["waiting", "Missing check-in"], ["checkin", "Both ready"],
      ["running", "Playing"], ["review","In review"]
    ].map(([key, label]) => [key, label, count(key)]);
    summary.hidden = !v.desk.length;
    region(summary, rows, () => rows.map(([key,label,n]) => h("button", { type: "button", disabled: !n, onclick: () => {
      boards.select(key);
      jump(boards.el);
    } }, h("strong", n), label)));
    messages.hidden = !v.calls.length;
    messages.textContent = "Messages · " + v.calls.length;
    active.textContent = count("hold") ? "Held · " + count("hold") : "Boards · " + v.desk.length;
    active.hidden = !v.desk.length;
    active.onclick = () => { boards.select(count("hold") ? "hold" : ""); jump(boards.el); };
  }

  function paint(v) {
    if (eventId !== v.id) {
      eventId = v.id;
      document.querySelectorAll("dialog[open]").forEach(d => d.close());
      for (const d of queues) d.reset();
      selected.clear();
      for (const el of [setupControls, invitations, now]) el.replaceChildren();
      err.textContent = "";
      title.textContent = v.name;
    }
    role.textContent = v.role + " desk · " + (v.config.pilot ? "Pilot · pause after wave 2 · " : "") + v.config.size + (v.config.capacity ? " of " + v.config.capacity : "") + " seats";
    if (activeWave !== v.wave || !v.calls.length) calls.reset();
    if (activeWave !== v.wave) { boards.reset(); people.reset(); activeWave = v.wave; }
    if (inspection && !v.desk.some(m => m.game.id === inspection.id && attention(m))) inspection.d.close();
    overview(v);
    quickFilters(v);
    calls.el.hidden = !v.calls.length;
    boards.el.hidden = !v.desk.length;
    people.el.hidden = !v.people.length;
    calls.set([...v.calls].sort((a,b) => (b.kind === "safety") - (a.kind === "safety")));
    boards.set([...v.desk].sort((a,b) => +attention(b) - +attention(a)));
    const connected = new Set(v.connectedSeats);
    people.set(v.people.map(p => ({...p, phase: v.phase,
      offline: ["in", "lobby"].includes(p.status) && !connected.has(p.id) })));
    broadcast(v);
    configure(v);
  }

  net.on("view", paint);
  const timer = setInterval(countdown, 1000);
}
