/** One SQLite file, one writer. State, log and receipt are committed together or not at all. */
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";

export const digest = (text) => createHash("sha256").update(text).digest("hex");

export class Store {
  constructor(path) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS arena (id TEXT PRIMARY KEY, seq INTEGER NOT NULL, state TEXT NOT NULL, current INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS game_patch (arena TEXT NOT NULL, game TEXT NOT NULL, seq INTEGER NOT NULL, state TEXT NOT NULL, PRIMARY KEY (arena, game)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS log (arena TEXT NOT NULL, seq INTEGER NOT NULL, at INTEGER NOT NULL, actor TEXT NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (arena, seq)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS receipt (actor TEXT NOT NULL, cid TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (actor, cid)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS session (token TEXT PRIMARY KEY, role TEXT NOT NULL, arena TEXT, seat TEXT, kind TEXT NOT NULL, expires INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS invite (code TEXT PRIMARY KEY, arena TEXT NOT NULL, used TEXT) WITHOUT ROWID;
    `);
    const p = (sql) => this.db.prepare(sql);
    this.q = {
      load: p("SELECT id, seq, state FROM arena WHERE current = 1"),
      save: p("INSERT INTO arena VALUES (?, ?, ?, 1) ON CONFLICT(id) DO UPDATE SET seq = excluded.seq, state = excluded.state"),
      patches: p("SELECT game, seq, state FROM game_patch WHERE arena = ?"),
      patch: p("INSERT INTO game_patch VALUES (?, ?, ?, ?) ON CONFLICT(arena, game) DO UPDATE SET seq = excluded.seq, state = excluded.state"),
      clearPatches: p("DELETE FROM game_patch WHERE arena = ?"),
      retire: p("UPDATE arena SET current = 0"),
      log: p("INSERT INTO log VALUES (?, ?, ?, ?, ?, ?)"),
      receipt: p("SELECT body FROM receipt WHERE actor = ? AND cid = ?"),
      addReceipt: p("INSERT INTO receipt VALUES (?, ?, ?, ?)"),
      session: p("SELECT * FROM session WHERE token = ? AND expires > ?"),
      addSession: p("INSERT INTO session VALUES (?, ?, ?, ?, ?, ?)"),
      dropSession: p("DELETE FROM session WHERE token = ?"),
      dropKeys: p("DELETE FROM session WHERE seat = ? AND kind = 'return'"),
      sweep: p("DELETE FROM session WHERE expires <= ?"),
      hasInvites: p("SELECT 1 FROM invite WHERE arena = ? LIMIT 1"),
      validInvite: p("SELECT 1 FROM invite WHERE code = ? AND arena = ? AND used IS NULL"),
      addInvite: p("INSERT INTO invite VALUES (?, ?, NULL)"),
      useInvite: p("UPDATE invite SET used = ? WHERE code = ? AND arena = ? AND used IS NULL"),
    };
  }
  load() {
    const row = this.q.load.get();
    if (!row) return null;
    const state = JSON.parse(row.state);
    let seq = row.seq;
    for (const patch of this.q.patches.all(row.id)) {
      state.games[patch.game] = JSON.parse(patch.state);
      seq = Math.max(seq, patch.seq);
    }
    return { seq, state };
  }
  transact(run) {
    this.db.exec("BEGIN IMMEDIATE");
    try { const out = run(); this.db.exec("COMMIT"); return out; }
    catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  commit({ state, events, seq, actor, receipt, invite, session, fresh }) {
    return this.transact(() => {
      if (invite && this.q.useInvite.run(invite.seat, digest(invite.code), state.id).changes !== 1) return null;
      if (fresh) this.q.retire.run();
      for (const { type, at, ...data } of events) this.q.log.run(state.id, ++seq, Math.round(at), actor, type, JSON.stringify(data));
      // A single non-terminal move or board check-in changes only that game.
      // Upsert it alongside the receipt and append-only log, instead of writing
      // every other board, match and player to disk for every ply. Any wider
      // transition checkpoints everything and folds in all outstanding patches.
      const e = events.length === 1 ? events[0] : null;
      if (state.config.size > 8 && (e?.type === "game.move" || e?.type === "seat.ready")) {
        this.q.patch.run(state.id, e.game, seq, JSON.stringify(state.games[e.game]));
      } else {
        this.q.save.run(state.id, seq, JSON.stringify(state));
        this.q.clearPatches.run(state.id);
      }
      if (receipt) this.q.addReceipt.run(actor, receipt.cid, receipt.body, Date.now());
      if (session) this.addSession(session);
      return seq;
    });
  }
  receipt(actor, cid) { return this.q.receipt.get(actor, cid)?.body ?? null; }
  addSession({ token, role, arena = null, seat = null, kind = "cookie", days = 30 }) {
    this.q.addSession.run(digest(token), role, arena, seat, kind, Date.now() + days * 86_400_000);
  }
  session(token, kind = "cookie") {
    const entry = token && this.q.session.get(digest(token), Date.now());
    return entry?.kind === kind ? entry : null;
  }
  close() { this.db.close(); }
}
