"use strict";
const assert = require("node:assert/strict");
function goalFixture(id = "session-a", serverID = "server-a") {
  const calls = [], errors = [], listeners = new Set();
  let state = null, tick = 1, getOverride, commandOverride;
  const f = { calls, errors, directory: "C:/project",
    goal(status, objective = "Bestehendes Ziel") { return { id: "goal-a", status, objective, updatedAt: tick++ }; },
    state(value) { if (arguments.length) state = value; return state; },
    emit(value, eventID = id, directory = f.directory) { state = value; for (const fn of listeners) fn({ data: { sessionID: eventID, goal: value }, location: { directory } }); },
    get(handler) { getOverride = handler; }, command(handler) { commandOverride = handler; },
    listenerCount: () => listeners.size,
  };
  f.input = { session: { id, directory: f.directory, server: { id: serverID, connected: true, compatible: true, client: {
    rpc(definition) { assert.equal(definition.id, "opencode.goal"); return {
      async get(req, options) { assert.equal(req.sessionID, id); assert.equal(options.location.directory, f.directory);
        if (getOverride) return getOverride(req, options);
        return state ? { ...state } : null; },
      events: { on(name, fn) { assert.equal(name, "changed"); listeners.add(fn); return () => listeners.delete(fn); } },
    }; },
    session: { async command(req, options) {
      calls.push(req); assert.equal(options.location.directory, f.directory); assert.equal(req.sessionID, id); assert.equal(req.name, "goal");
      if (commandOverride) return commandOverride(req, options);
      const next = req.text === "pause" ? f.goal("paused", state.objective)
        : req.text === "resume" ? f.goal("active", state.objective) : f.goal("active", req.text);
      f.emit(next);
    }, prompt() { throw Error("Forbidden fallback prompt"); } },
  } } } };
  return f;
}
const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
module.exports = { goalFixture, settle };
