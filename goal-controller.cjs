"use strict";

// Only native Goal commands. No prompts, retries, timers, execution loops, or
// persisted Goal flags: the server owns the truth for each server/session.
const DEFAULT_GOAL = "Erreiche das in diesem Chat vereinbarte Ziel. Prüfe das Ergebnis und melde offene Hindernisse.";

// Rpc.define in the installed 2.2.5 SDK returns this portable definition
// unchanged. JSON Schemas avoid importing private @opencode/schema/goal code.
const stateSchema = { anyOf: [{ type: "null" }, { type: "object",
  properties: { id: { type: "string" }, objective: { type: "string" },
    status: { type: "string", enum: ["active", "paused", "complete"] }, updatedAt: { type: "number" } },
  required: ["id", "objective", "status", "updatedAt"], additionalProperties: true }] };
const GOAL_RPC = { id: "opencode.goal", methods: { get: {
  input: { type: "object", properties: { sessionID: { type: "string" } }, required: ["sessionID"], additionalProperties: false },
  output: stateSchema,
} }, events: { changed: { schema: { type: "object", properties: {
  sessionID: { type: "string" }, goal: stateSchema,
}, required: ["sessionID", "goal"], additionalProperties: true } } } };

function checkedGoal(value) {
  if (value === null) return null;
  if (!value || typeof value.id !== "string" || typeof value.objective !== "string"
    || !["active", "paused", "complete"].includes(value.status) || !Number.isFinite(value.updatedAt)) {
    throw Error("Der Server hat einen unbekannten Zielzustand geliefert.");
  }
  return { ...value };
}

function validateGoalText(text) {
  if (typeof text !== "string" || !text.trim()) throw Error("Bitte einen Zielauftrag eingeben.");
  const trimmed = text.trim();
  if (trimmed.length > 4000) throw Error("Der Zielauftrag darf höchstens 4.000 Zeichen enthalten.");
  if (["pause", "resume", "clear"].includes(trimmed.toLowerCase().replace(/^["'“‘]|["'”’]$/g, "").trim())) {
    throw Error("Bitte einen Zielauftrag statt eines Steuerbefehls eingeben.");
  }
  return trimmed;
}

function createGoals({ onChange = () => {}, onError = () => {} } = {}) {
  const entries = new Map();
  let stopped = false;
  function notify(entry) { if (!stopped && !entry.disposed) onChange(); }
  function release(entry) {
    if (!entry || entry.disposed) return;
    entry.disposed = true;
    entry.abort.abort();
    entry.unsubscribe?.();
    if (entries.get(entry.key) === entry) entries.delete(entry.key);
  }
  function valid(entry) { return !stopped && !entry.disposed && entries.get(entry.key) === entry; }
  function apply(entry, value) {
    const next = checkedGoal(value);
    if (next && entry.goal && next.updatedAt < entry.goal.updatedAt) return;
    entry.goal = next;
    entry.known = true;
    entry.error = "";
    notify(entry);
  }
  async function read(entry) {
    const revision = entry.revision;
    const value = await entry.rpc.get({ sessionID: entry.id }, {
      location: { directory: entry.directory }, signal: entry.abort.signal,
    });
    if (!valid(entry)) throw Error("Die Zielverbindung wurde inzwischen geändert. Bitte erneut prüfen.");
    // An event after the request started is newer than its snapshot, including
    // a clear (null) event that cannot be compared via updatedAt.
    if (revision === entry.revision) apply(entry, value);
    if (!entry.known) throw Error("Der aktuelle Zielzustand ist nicht sicher lesbar.");
    return entry.goal;
  }
  function ensure(input) {
    const session = input?.session;
    if (stopped || !session?.id || !session.server?.id) return undefined;
    const server = session.server, key = `${server.id}:${session.id}`;
    let entry = entries.get(key);
    if (entry && (entry.client !== server.client || entry.directory !== session.directory
      || !server.connected || !server.compatible || session.pending)) { release(entry); entry = undefined; }
    if (entry) return entry;
    if (!server.connected || !server.compatible || session.pending) return undefined;
    if (typeof server.client?.rpc !== "function" || typeof server.client?.session?.command !== "function") return undefined;
    entry = { key, id: session.id, directory: session.directory, client: server.client,
      abort: new AbortController(), known: false, goal: null, busy: false, error: "", revision: 0, disposed: false };
    entries.set(key, entry);
    try {
      entry.rpc = entry.client.rpc(GOAL_RPC);
      entry.unsubscribe = entry.rpc.events.on("changed", (event) => {
        if (!valid(entry) || event.data?.sessionID !== entry.id) return;
        if (event.location?.directory && event.location.directory !== entry.directory) return;
        try { entry.revision++; apply(entry, event.data.goal); }
        catch (error) { entry.known = false; entry.error = error.message; notify(entry); }
      }, { signal: entry.abort.signal });
      entry.ready = read(entry).catch((error) => {
        if (valid(entry)) { entry.known = false; entry.error = error.message; notify(entry); }
      });
    } catch (error) { entry.error = error.message; entry.ready = Promise.resolve(); }
    return entry;
  }
  return {
    view(input) {
      const entry = ensure(input);
      if (!entry) return { state: "nicht verfügbar", active: false, busy: false, detail: "Keine verbundene, kompatible Zielsitzung." };
      const state = !entry.known ? (entry.error ? "unbekannt" : "wird geladen")
        : ({ active: "aktiv", paused: "pausiert", complete: "erreicht" }[entry.goal?.status] ?? "aus");
      return { state, active: entry.known && entry.goal?.status === "active", busy: entry.busy,
        detail: entry.error || (entry.goal?.status === "active" ? "Klick: automatische Ziel-Fortsetzung pausieren. Laufende Arbeit wird nicht abgebrochen."
          : entry.goal?.status === "paused" ? "Klick: das vorhandene Ziel ausdrücklich fortsetzen."
            : "Klick: den hinterlegten Projektzielauftrag nativ starten. Kann weiteren Modellverbrauch auslösen.") };
    },
    async toggle(input, objective) {
      // Never look up ctx.sessions.current after awaiting: this click is pinned.
      const entry = ensure(input);
      if (!entry) { onError(Error("Der native Zielmodus ist für diesen Chat nicht verfügbar.")); return false; }
      if (entry.busy) return false;
      entry.busy = true; notify(entry);
      try {
        await entry.ready;
        if (!valid(entry)) return false;
        const goal = await read(entry);
        if (!valid(entry)) return false;
        const text = goal?.status === "active" ? "pause"
          : goal?.status === "paused" ? "resume" : validateGoalText(objective);
        const expected = text === "pause" ? "paused" : "active";
        await entry.client.session.command({ sessionID: entry.id, name: "goal", text }, {
          location: { directory: entry.directory }, signal: entry.abort.signal,
        });
        const after = await read(entry);
        if (after?.status !== expected) throw Error("Der Zielzustand hat sich inzwischen geändert. Bitte die aktuelle Anzeige prüfen.");
        return true;
      } catch (error) {
        // The command may already have arrived. Only read back; never retry it
        // or send a normal prompt as a fallback. Unknown is not falsely 'off'.
        if (valid(entry)) {
          try { await read(entry); } catch { entry.known = false; entry.error = "Zielzustand nicht lesbar."; }
          onError(error); notify(entry);
        }
        return false;
      } finally { entry.busy = false; notify(entry); }
    },
    reset() { for (const entry of [...entries.values()]) release(entry); },
    dispose() { stopped = true; for (const entry of [...entries.values()]) release(entry); },
  };
}

module.exports = { DEFAULT_GOAL, GOAL_RPC, checkedGoal, validateGoalText, createGoals };
