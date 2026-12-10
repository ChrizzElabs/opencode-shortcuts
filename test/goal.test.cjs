"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_GOAL, GOAL_RPC, validateGoalText, createGoals } = require("../goal-controller.cjs");
const { goalFixture, settle } = require("./goal-fixture.cjs");

function harness() {
  const f = goalFixture();
  f.controller = createGoals({ onError: (e) => f.errors.push(e.message) });
  return f;
}
test("Neutrale Zielvorlage und native Eingabegrenzen", () => {
  assert.ok(DEFAULT_GOAL.length < 4000);
  assert.equal(validateGoalText(DEFAULT_GOAL), DEFAULT_GOAL);
  assert.match(DEFAULT_GOAL, /in diesem Chat vereinbarte Ziel/);
  for (const bad of ["", " ", "x".repeat(4001), "pause", '"resume"', "clear"]) assert.throws(() => validateGoalText(bad));
});
test("Portabler RPC-Vertrag ohne privaten Import hat get/changed und echte Goal-Zustände", () => {
  assert.equal(GOAL_RPC.id, "opencode.goal");
  assert.deepEqual(Object.keys(GOAL_RPC.methods), ["get"]);
  assert.deepEqual(GOAL_RPC.events.changed.schema.required, ["sessionID", "goal"]);
  assert.deepEqual(GOAL_RPC.methods.get.output.anyOf[1].properties.status.enum, ["active", "paused", "complete"]);
});
test("Initiale Anzeige wartet auf Server; kein Start durch Laden oder erneutes Rendern", async () => {
  const f = harness();
  assert.equal(f.controller.view(f.input).state, "wird geladen");
  await settle();
  assert.equal(f.controller.view(f.input).state, "aus");
  assert.equal(f.listenerCount(), 1);
  for (let i = 0; i < 10; i++) f.controller.view(f.input);
  assert.deepEqual(f.calls, []); f.controller.dispose(); assert.equal(f.listenerCount(), 0);
});
test("An -> nativ starten, Aus -> Pause, erneutes An -> vorhandenes Ziel fortsetzen", async () => {
  const f = harness();
  assert.equal(await f.controller.toggle(f.input, DEFAULT_GOAL), true);
  assert.equal(f.controller.view(f.input).active, true);
  assert.equal(await f.controller.toggle(f.input, "Anderer Auftrag"), true);
  assert.equal(f.controller.view(f.input).state, "pausiert");
  assert.equal(await f.controller.toggle(f.input, "Nicht ersetzen"), true);
  assert.deepEqual(f.calls.map((x) => x.text), [DEFAULT_GOAL, "pause", "resume"]);
  assert.equal(f.state().objective, DEFAULT_GOAL); f.controller.dispose();
});
test("Abgeschlossenes Ziel startet nur durch ausdrücklichen Klick neu", async () => {
  const f = harness(); f.state(f.goal("complete")); f.controller.view(f.input); await settle();
  assert.equal(f.controller.view(f.input).active, false); assert.deepEqual(f.calls, []);
  await f.controller.toggle(f.input, "Neues Ziel"); assert.equal(f.calls[0].text, "Neues Ziel"); f.controller.dispose();
});
test("Externe native Pause/Clear/Neustartzustände werden ohne eigenen Klick angezeigt", async () => {
  const f = harness(); f.controller.view(f.input); await settle();
  f.emit(f.goal("active")); assert.equal(f.controller.view(f.input).active, true);
  f.emit(f.goal("paused")); assert.equal(f.controller.view(f.input).state, "pausiert");
  f.emit(null); assert.equal(f.controller.view(f.input).state, "aus");
  assert.deepEqual(f.calls, []); f.controller.dispose();
});
test("Spätere Events gewinnen gegen verspätete Snapshots, auch bei Clear", async () => {
  const f = harness(); let resolve;
  f.get(() => new Promise((r) => { resolve = r; })); f.controller.view(f.input);
  f.emit(f.goal("active")); f.emit(null); resolve(f.goal("active")); await settle();
  assert.equal(f.controller.view(f.input).state, "aus"); f.controller.dispose();
});
test("Andere Sitzungen und Orte können die Taste nicht grün schalten", async () => {
  const f = harness(); f.controller.view(f.input); await settle();
  f.emit(f.goal("active"), "other"); assert.equal(f.controller.view(f.input).active, false);
  f.emit(f.goal("active"), f.input.session.id, "C:/other"); assert.equal(f.controller.view(f.input).active, false);
  f.controller.dispose();
});
test("Keine optimistische Grünanzeige, Doppelklick löst keinen zweiten Befehl aus", async () => {
  const f = harness(); let resolve;
  f.command(() => new Promise((r) => { resolve = r; }));
  const p = f.controller.toggle(f.input, "Ein Ziel"); await settle();
  assert.equal(f.controller.view(f.input).active, false);
  assert.equal(f.controller.view(f.input).busy, true);
  assert.equal(await f.controller.toggle(f.input, "Ein Ziel"), false);
  assert.equal(f.calls.length, 1);
  f.emit(f.goal("active")); resolve(); await p; f.controller.dispose();
});
test("Befehlsfehler wird sichtbar, niemals als Prompt oder automatisch erneut gesendet", async () => {
  const f = harness(); f.command(() => { throw Error("command unavailable"); });
  assert.equal(await f.controller.toggle(f.input, "Ziel"), false);
  assert.equal(f.calls.length, 1); assert.equal(f.errors.length, 1);
  assert.equal(f.controller.view(f.input).active, false); f.controller.dispose();
});
test("Unklarer Transport kann angekommen sein: reale Rücklese statt falschem Aus", async () => {
  const f = harness(); f.command(() => { f.emit(f.goal("active")); throw Error("Response lost"); });
  await f.controller.toggle(f.input, "Ziel");
  assert.equal(f.calls.length, 1); assert.equal(f.controller.view(f.input).active, true);
  assert.equal(f.errors.length, 1); f.controller.dispose();
});
test("Fehlender RPC/Verbindung und ungültiger Zustand schalten nie auf aktiv", async () => {
  const f = harness(); f.get(() => { throw Error("rpc unavailable"); });
  f.controller.view(f.input); await settle(); assert.equal(f.controller.view(f.input).state, "unbekannt");
  await f.controller.toggle(f.input, "Ziel"); assert.equal(f.calls.length, 0);
  f.input.session.server.connected = false; assert.equal(f.controller.view(f.input).state, "nicht verfügbar");
  assert.equal(f.listenerCount(), 0); f.controller.dispose();
  const b = harness(); b.state({ status: "active" }); b.controller.view(b.input); await settle();
  assert.equal(b.controller.view(b.input).active, false); b.controller.dispose();
});
test("Ausblenden/Dispose beendet nur Beobachter, niemals ein laufendes Goal", async () => {
  const f = harness(); f.state(f.goal("active")); f.controller.view(f.input); await settle();
  f.controller.reset(); assert.equal(f.listenerCount(), 0); assert.deepEqual(f.calls, []);
  f.controller.view(f.input); await settle(); assert.equal(f.controller.view(f.input).active, true);
  f.controller.dispose(); assert.deepEqual(f.calls, []);
});
test("Geklickte Sitzung bleibt trotz verzögertem Lesen und Tabwechsel fest gebunden", async () => {
  const a = harness(), b = goalFixture("session-b", "server-b"); let resolve;
  a.get(() => new Promise((r) => { resolve = r; }));
  const p = a.controller.toggle(a.input, "Ziel A"); await settle();
  a.controller.view(b.input); resolve(null); await settle();
  // The preflight gets its own promise; complete it too.
  a.get(undefined); resolve(null); await settle(); await p;
  assert.equal(a.calls.length, 1); assert.equal(a.calls[0].sessionID, "session-a");
  assert.deepEqual(b.calls, []); a.controller.dispose();
});

test("Ungültiges Event während Rücklese darf keinen veralteten aktiven Zustand verwenden", async () => {
  const f = harness(); f.state(f.goal("active")); f.controller.view(f.input); await settle();
  let resolve;
  f.get(() => new Promise((r) => { resolve = r; }));
  const pending = f.controller.toggle(f.input, "Ziel"); await settle();
  f.emit({ status: "active" }); assert.equal(f.controller.view(f.input).active, false);
  f.get(() => { throw Error("RPC unavailable"); }); resolve(f.goal("active"));
  assert.equal(await pending, false); assert.equal(f.calls.length, 0);
  assert.equal(f.controller.view(f.input).active, false); f.controller.dispose();
});

test("Ausblenden während Prüfung verhindert Befehl; ungültiger neuer Auftrag sendet nichts", async () => {
  const f = harness(); let resolve;
  f.get(() => new Promise((r) => { resolve = r; }));
  const pending = f.controller.toggle(f.input, "Ziel"); await settle();
  f.controller.reset(); resolve(null);
  assert.equal(await pending, false); assert.deepEqual(f.calls, []); f.controller.dispose();
  const b = harness();
  assert.equal(await b.controller.toggle(b.input, "pause"), false);
  assert.deepEqual(b.calls, []); assert.equal(b.errors.length, 1); b.controller.dispose();
});
