/** Only retry moves already sent, with the same event, game, ply and id. */
export function connect(kind) {
  const handlers = { view: [], state: [], refused: [] };
  const emit = (k, ...a) => handlers[k].forEach((fn) => fn(...a));
  const waiting = new Map(); let ws, tries = 0, offset = 0, best = Infinity, closed = false, timer;
  let lastHeard = 0;
  function cancel(id, message) {
    const item = waiting.get(id);
    waiting.delete(id);
    item?.done({ ok: false, message });
  }
  function finish() {
    closed = true;
    clearTimeout(timer);
    clearInterval(heartbeat);
    removeEventListener("online", online);
    for (const id of waiting.keys()) cancel(id, "The connection closed. Check your seat.");
  }
  const net = {
    status: "connecting", ping: null, view: null,
    on(k, fn) { handlers[k].push(fn); return net; },
    now: () => Date.now() + offset,
    send(cmd) {
      if (closed || ws?.readyState !== 1 || net.status !== "live")
        return Promise.resolve({ ok: false, message: "Connection lost. Check your seat and try again when connected." });
      const id = crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16)).join("");
      return new Promise((done) => {
        const item = { cmd, event: net.view.id, text: JSON.stringify({ id, cmd }), done }; waiting.set(id, item);
        ws.send(item.text);
      });
    },
    close() { finish(); ws?.close(); },
  };
  const set = (s) => { net.status = s; emit("state", s); };
  function open() {
    if (closed || (ws && ws.readyState < 2)) return;
    lastHeard = Date.now();
    const socket = ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/live?as=${kind}${kind === "watch" ? "&stage=1" : ""}`);
    ws.onopen = () => { if (ws === socket) { best = Infinity; ping(); } };
    ws.onmessage = ({ data }) => {
      if (ws !== socket || closed) return;
      lastHeard = Date.now();
      const m = JSON.parse(data);
      if (m.t === "view") {
        tries = 0;
        if (best === Infinity) offset = m.now - Date.now();
        net.view = m.view;
        if (net.status !== "live") {
          const b = m.view.board;
          for (const [id, item] of waiting) {
            if (item.event === m.view.id && b?.id === item.cmd.game && b.status === "running" &&
                b.moves.length === item.cmd.turn && b.turn === b.colour) ws.send(item.text);
            else if (item.event === m.view.id && b?.id === item.cmd.game && b.moves[item.cmd.turn] === item.cmd.uci) {
              waiting.delete(id);
              item.done({ ok: true });
            } else cancel(id, "The board changed. Check the latest position.");
          }
          set("live");
        }
        emit("view", m.view);
      }
      else if (["progress","stage","thread"].includes(m.t) && net.view) {
        net.view = { ...net.view, [m.t]: m[m.t] }; emit("view", net.view);
      }
      else if (m.t === "ack") { const w = waiting.get(m.id); waiting.delete(m.id); w?.done(m); }
      else if (m.t === "pong") { // trust the fastest round trip seen on this connection
        const t = Date.now(), rtt = t - m.c; net.ping = rtt;
        if (rtt <= best) { best = rtt; offset = m.now + rtt / 2 - t; }
        emit("state", net.status);
      }
    };
    ws.onclose = ({ code }) => disconnect(socket, code);
  }
  function disconnect(socket, code) {
      if (closed || ws !== socket) return;
      if (code === 4003 || code === 4001) { finish(); set("signin"); return emit("refused"); }
      ws = null;
      for (const [id, item] of waiting) {
        if (item.cmd.type !== "move") cancel(id, "Connection interrupted. Check the room before trying again.");
      }
      set("reconnecting"); timer = setTimeout(open, Math.min(8000, 250 * 2 ** tries++) * (0.6 + Math.random() * 0.4));
  }
  const ping = () => ws?.readyState === 1 && ws.send(JSON.stringify({ t: "ping", c: Date.now() }));
  const heartbeat = setInterval(() => {
    if (Date.now() - lastHeard > 15000 && ws?.readyState < 2) {
      // A sleeping tab may wake on a dead network without a close event.
      const stale = ws;
      disconnect(stale, 1006);
      stale.close();
    } else ping();
  }, 5000);
  const online = () => { if (net.status === "reconnecting") { clearTimeout(timer); tries = 0; open(); } };
  addEventListener("online", online);
  open();
  return net;
}
export async function post(path, data = {}) {
  try {
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    return await r.json();
  } catch { return { ok: false, message: "We couldn't reach Arena. Check your connection and try again." }; }
}
