"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULTS, createRunner } = require("../shortcut-logic.cjs");

const { loadBundle, target, walk, button, field, open } = require("./gui-fixture.cjs");

test("CJS-Ein-Datei-Bundle lädt mit genau den erlaubten Hostmodulen", () => {
  const h = loadBundle();
  h.definition.setup(h.ctx);
  assert.deepEqual(h.contributions.map((x) => x.kind), ["style", "pill", "pill", "pill", "pill", "command", "settings"]);
  assert.ok(h.contributions.find((x) => x.item.id === "add"));
});

test("GUI protokolliert Dialogblockade und verwendet bei späterem Klick den aktuellen Shortcut", async () => {
  const h = loadBundle(); const cleanup = h.definition.setup(h.ctx);
  const a = target();
  h.ctx.sessions.current = () => a.session;
  const pill = h.contributions.find(x => x.item.id === "shortcut-umsetzen").item.show(a);
  h.ctx.dialogs.active = () => true;
  pill.run(); assert.equal(a.calls.length, 0);
  assert.ok(h.logs.some(line => line.includes('"reason":"dialog_active"')));
  h.ctx.dialogs.active = () => false;
  h.store.value.items[0].text = "PRIVATE_CHANGED_TEXT";
  await pill.run();
  assert.equal(a.calls[0].text, "PRIVATE_CHANGED_TEXT");
  assert.ok(!h.logs.join("\n").includes("PRIVATE_CHANGED_TEXT"));
  assert.ok(h.logs.some(line => line.includes('"event":"dispatch_accepted"')));
  h.store.value.items = []; pill.run();
  assert.equal(a.calls.length, 1);
  assert.ok(h.logs.some(line => line.includes('"reason":"removed_shortcut"')));
  cleanup(); assert.ok(h.logs.some(line => line.includes('"event":"cleanup"')));
});

test("GUI verwirft alte reaktive Views bei A→B→A und bindet neue Views erneut", async () => {
  const h = loadBundle(), a = target(), b = target("session-b"); let current = a;
  h.ctx.sessions.current = () => current.session;
  const cleanup = h.definition.setup(h.ctx);
  const contribution = h.contributions.find(x => x.item.id === "shortcut-umsetzen").item;
  const reactive = { get session() { return current.session; }, get screen() { return current.screen; } };
  const oldA = contribution.show(reactive);
  current = b; h.flushEffects();
  assert.equal(await oldA.run(), false); assert.equal(b.calls.length, 0);
  current = a; h.flushEffects();
  assert.equal(await oldA.run(), false); assert.equal(a.calls.length, 0);
  const newA = contribution.show(reactive);
  assert.equal(await newA.run(), true); assert.equal(a.calls.length, 1);
  cleanup();
});

test("GUI Navigation und Cleanup brechen native Requests mit Signal ab; kein Hintergrundversand", async () => {
  const timers = new Map(); let id = 0;
  const h = loadBundle({ timing: { set: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, clear: key => timers.delete(key) } });
  const a = target(), b = target("session-b"); let current = a, signal, finish;
  a.session.server.client.session.prompt = (_, options) => {
    signal = options.signal; return new Promise(resolve => { finish = resolve; });
  };
  h.ctx.sessions.current = () => current.session;
  const cleanup = h.definition.setup(h.ctx);
  const contribution = h.contributions.find(x => x.item.id === "shortcut-umsetzen").item;
  const first = contribution.show(a).run();
  current = b; h.flushEffects(); assert.equal(await first, false);
  assert.equal(signal.aborted, true); assert.equal(timers.size, 0);
  finish(); await Promise.resolve(); await Promise.resolve();
  assert.ok(h.logs.some(line => line.includes('"event":"dispatch_late_accepted"')));
  assert.ok(h.toasts.some(t => t.description?.includes("ursprünglichen Chat")));
  assert.equal(b.calls.length, 0);
  cleanup();
});

test("GUI zeigt nach Deadline Unklarheit und bietet statt endloser Sperre ausdrückliche Entscheidung", async () => {
  const timers = new Map(); let id = 0, signal;
  const h = loadBundle({ timing: { set: (fn, ms) => { timers.set(++id, { fn, ms }); return id; }, clear: key => timers.delete(key) } });
  const a = target(); let finish, calls = 0;
  a.session.server.client.session.prompt = (_, options) => { calls++; signal = options.signal; return new Promise(resolve => { finish = resolve; }); };
  h.ctx.sessions.current = () => a.session;
  const cleanup = h.definition.setup(h.ctx);
  const pill = h.contributions.find(x => x.item.id === "shortcut-umsetzen").item.show(a);
  const first = pill.run(); [...timers.values()].find(t => t.ms === 10000).fn();
  assert.equal(await first, false); assert.equal(signal.aborted, true);
  assert.ok(h.toasts.some(t => t.description?.includes("Nach 10 Sekunden abgebrochen")));
  h.ctx.dialogs.confirm = async options => { h.confirmations.push(options); return false; };
  assert.equal(await pill.run(), false); assert.equal(calls, 1);
  assert.equal(h.confirmations.length, 1); assert.match(h.confirmations[0].description, /doppelte/);
  finish(); cleanup();
});

test("GUI Nur-einfügen nutzt ausschließlich lifetime-gebundenen ctx.screen-Port, nicht den rohen Pill-Port", async () => {
  const h = loadBundle(), a = target(); let scopedCalls = 0, rawCalls = 0;
  h.store.value.items[0].mode = "insert";
  const screen = { composer: { transfer: async request => {
    scopedCalls++; assert.equal(request.submit, false); assert.equal(request.bound(), true);
    return { insertion: "applied", admission: "not-requested" };
  }, focus: () => {} } };
  a.screen.composer.transfer = async () => { rawCalls++; return { insertion: "not-applied" }; };
  h.ctx.sessions.current = () => a.session; h.ctx.screen.current = () => screen;
  const cleanup = h.definition.setup(h.ctx);
  assert.equal(await h.contributions.find(x => x.item.id === "shortcut-umsetzen").item.show(a).run(), true);
  assert.equal(scopedCalls, 1); assert.equal(rawCalls, 0); assert.equal(a.calls.length, 0);
  cleanup();
});

test("GUI ohne neuen Hostport fällt sicher aus statt ungebunden einzufügen", async () => {
  const h = loadBundle(), a = target(); h.store.value.items[0].mode = "insert";
  const screen = { composer: { insert: () => { throw Error("unsafe fallback"); }, focus: () => {} } };
  h.ctx.sessions.current = () => a.session; h.ctx.screen.current = () => screen;
  const cleanup = h.definition.setup(h.ctx);
  assert.equal(await h.contributions.find(x => x.item.id === "shortcut-umsetzen").item.show(a).run(), false);
  assert.ok(h.toasts.some(t => t.description?.includes("kein sicher gebundenes Einfügen")));
  assert.ok(h.logs.some(l => l.includes('"boundInsert":false')));
  cleanup();
});

test("GUI plant echte Browser-Leistenmessung über Frame-Scheduler und beendet ausstehende Messung beim Cleanup", () => {
  const h = loadBundle({ frames: true }); const cleanup = h.definition.setup(h.ctx);
  const a = target();
  for (const c of h.contributions) if (c.kind === "pill") c.item.show(a);
  assert.ok(!h.logs.some(line => line.includes(" toolbar ")));
  h.layout.flush();
  assert.ok(h.logs.some(line => line.includes(" toolbar ")));
  const count = h.logs.length;
  h.layout.resize(1000); h.layout.flush();
  h.layout.resize(1000); h.layout.flush();
  assert.equal(h.logs.length, count);
  h.layout.resize(300); cleanup(); const disposedCount = h.logs.length;
  h.layout.flush(); assert.equal(h.logs.length, disposedCount);
});

test("Getrennte Sitzungen bleiben bei hängender Annahme bedienbar; Reconnect nach Ablehnung benötigt ausdrücklichen Klick", async () => {
  const a = target(), b = target("other-session"); let reject;
  a.session.server.client.session.prompt = () => new Promise((_, no) => { reject = no; });
  const run = createRunner({ confirmUncertain: async () => true }); const first = run(DEFAULTS[0], a);
  assert.equal(await run(DEFAULTS[0], b), true);
  reject(Error("offline")); assert.equal(await first, false);
  a.session.server.connected = false; assert.equal(await run(DEFAULTS[0], a), false);
  a.session.server.connected = true;
  a.session.server.client.session.prompt = async request => a.calls.push(request);
  assert.equal(a.calls.length, 0);
  assert.equal(await run(DEFAULTS[0], a), true); assert.equal(a.calls.length, 1);
});

test("Main-Auswertung bleibt mit inerten Solid-Modulen ohne Seiteneffekt möglich", () => {
  assert.equal(typeof loadBundle({ main: true }).definition.setup, "function");
});

test("Pills zeigen Titel, Plus bleibt bei leerem Bestand und rendert Hinzufügen", () => {
  const h = loadBundle();
  h.definition.setup(h.ctx);
  const add = h.contributions.find((x) => x.item.id === "add").item;
  const shortcut = h.contributions.find((x) => x.item.id === "shortcut-umsetzen").item;
  assert.equal(shortcut.show(target()).label, "Umsetzen");
  h.store.value.items[0].title = "Geändert";
  assert.equal(shortcut.show(target()).label, "Geändert");
  h.store.value.items = [];
  assert.equal(shortcut.show(target()), undefined);
  assert.equal(add.show(target()).label, "+");
  add.show(target()).run();
  assert.equal(h.dialogs.length, 1);
  assert.equal(h.dialogs[0].tree.props.title, "Neuer Button");
  assert.equal(field(h.dialogs[0].tree, "Buttonname").value, "");
});

test("Reihenfolge ist sortierbare Shortcuts, festes Ziel, Plus, Einstellungen", () => {
  const h = loadBundle();
  h.definition.setup(h.ctx);
  const pills = h.contributions.filter((x) => x.kind === "pill").sort((a, b) => a.item.order - b.item.order);
  assert.deepEqual(pills.map((x) => x.item.id), ["shortcut-umsetzen", "goal", "add", "settings"]);
});

test("Plus rendert funktionierendes Formular, speichert ohne Versand und schließt", () => {
  const h = loadBundle(); h.definition.setup(h.ctx);
  const tree = open(h, "add");
  field(tree, "Buttonname").onInput("Prüfen");
  field(tree, "Vollständige Anweisung").onInput({ currentTarget: { value: "Erste Zeile\nZweite Zeile" } });
  field(tree, "Beim Anklicken").onChange({ currentTarget: { value: "insert" } });
  button(tree, "Hinzufügen").onClick();
  assert.equal(h.store.value.items.length, 2);
  assert.equal(h.store.value.items[1].title, "Prüfen");
  assert.equal(h.store.value.items[1].text, "Erste Zeile\nZweite Zeile");
  assert.equal(h.store.value.items[1].mode, "insert");
  assert.equal(h.dialogs[0].closed, true);
});

test("Einstellungen rendert Liste und Editor; Bearbeiten, Sortieren, Löschen", async () => {
  const h = loadBundle();
  h.store.value.items.push({ id: "two", title: "Zweiter", text: "Text 2", mode: "insert" });
  h.definition.setup(h.ctx);
  const tree = open(h, "settings");
  assert.equal(tree.props.title, "Schnellanweisungen");
  button(tree, "Zweiter").onClick();
  assert.equal(field(tree, "Vollständige Anweisung").value, "Text 2");
  field(tree, "Buttonname").onInput("Geändert");
  button(tree, "Speichern").onClick();
  assert.equal(h.store.value.items[1].title, "Geändert");
  // Reopen after update, matching the host's reactive For remount.
  const updated = open(h, "settings");
   const arrows = walk(updated).filter((x) => x.type === "IconButton" && x.props.label === "Nach links verschieben");
  assert.equal(arrows[0].props.disabled, true);
  arrows[1].props.onClick();
  assert.equal(h.store.value.items[0].id, "two");
  const sorted = open(h, "settings");
  await button(sorted, "Löschen").onClick();
  assert.equal(h.confirmations.length, 0);
  assert.equal(h.store.value.items.length, 1);
  assert.equal(h.store.value.items[0].id, "umsetzen");
});

test("Validierungsfehler bleibt im Popup sichtbar statt Renderabbruch", () => {
  const h = loadBundle(); h.definition.setup(h.ctx);
  const tree = open(h, "add");
  button(tree, "Hinzufügen").onClick();
  const alerts = walk(tree).filter((node) => node.props.role === "alert");
  assert.ok(alerts.some((node) => node.children().includes("Beschreibung")));
  assert.equal(field(tree, "Vollständige Anweisung")["aria-invalid"], "true");
  assert.ok(walk(tree.footer).some((node) => node.props.role === "alert" && node.children().includes("Beschreibung")));
  assert.equal(h.store.value.items.length, 1);
  assert.equal(h.dialogs[0].closed, false);
});

test("SettingsPage zeigt Verwaltung direkt ohne Öffnen-Button oder Dialog", () => {
  const h = loadBundle(); h.definition.setup(h.ctx);
  const page = h.contributions.find((x) => x.kind === "settings").item;
  assert.equal(page.id, "quick-instructions");
  assert.equal(page.title, "Schnellanweisungen");
  assert.equal(page.icon, "prompt");
  const tree = page.render({});
  const nodes = walk(tree);
  for (const label of ["Buttonname", "Vollständige Anweisung", "Beim Anklicken"]) field(tree, label);
  for (const label of ["Umsetzen", "+ Neu", "Speichern", "Löschen"]) button(tree, label);
  assert.ok(!nodes.some((x) => x.type === "Dialog"));
  assert.ok(!nodes.some((x) => ["Einstellungen öffnen", "Schließen", "Abbrechen"].includes(x.props.children)));
  assert.equal(h.dialogs.length, 0);
});

test("Direkte Settings-Verwaltung bearbeitet, validiert und speichert ohne Popup oder Versand", () => {
  const h = loadBundle(); h.definition.setup(h.ctx);
  const page = h.contributions.find((x) => x.kind === "settings").item;
  let tree = page.render({});
  field(tree, "Buttonname").onInput("Direkt bearbeitet");
  field(tree, "Beim Anklicken").onChange({ currentTarget: { value: "insert" } });
  button(tree, "Speichern").onClick();
  assert.equal(h.store.value.items[0].title, "Direkt bearbeitet");
  assert.equal(h.store.value.items[0].mode, "insert");
  button(tree, "+ Neu").onClick();
  button(tree, "Hinzufügen").onClick();
  assert.ok(walk(tree).some((x) => x.props.role === "alert" && x.children().length > 0));
  assert.equal(h.store.value.items.length, 1);
  field(tree, "Buttonname").onInput("Neuer Button");
  field(tree, "Vollständige Anweisung").onInput({ currentTarget: { value: "Neue Anweisung" } });
  button(tree, "Hinzufügen").onClick();
  assert.equal(h.store.value.items.length, 2);
  assert.equal(h.store.value.items[1].text, "Neue Anweisung");
  tree = page.render({});
  assert.equal(field(tree, "Buttonname").value, "Direkt bearbeitet");
  assert.equal(h.dialogs.length, 0);
  assert.equal(h.confirmations.length, 0);
});

test("OpenCode locale switches settings, dialogs, ARIA and toolbar layout without rewriting legacy data", () => {
  let locale = "de-DE";
  const h = loadBundle({ locale: () => locale });
  h.store.value.items.push({ id: "legacy", title: "Alt & älter", text: "Zeile 1\nZeile 2", mode: "insert" });
  h.prefs.value.objective = "Vorhandener Zielauftrag";
  const before = structuredClone([h.store.value, h.prefs.value]);
  const cleanup = h.definition.setup(h.ctx);
  const page = h.contributions.find((x) => x.kind === "settings").item;
  const add = h.contributions.find((x) => x.kind === "pill" && x.item.id === "add").item;
  const input = target();
  assert.equal(page.title, "Schnellanweisungen");
  assert.match(add.show(input).title, /^Schnellanweisungen: Hinzufügen/);
  locale = "en-GB";
  h.flushEffects();
  add.show(input);
  h.layout.flush();
  assert.equal(page.title, "Quick Instructions");
  assert.match(add.show(input).title, /^Quick Instructions: Add/);
  assert.equal(h.layout.nodes.get("legacy").getAttribute("title"), "Zeile 1\nZeile 2");
  const tree = open(h, "add");
  assert.equal(tree.props.title, "New button");
  button(tree, "Add").onClick();
  assert.equal(field(tree, "Full instruction")["aria-invalid"], "true");
  assert.ok(walk(tree).some((node) => node.props.role === "alert" && node.children() === "Enter a full instruction."));
  assert.equal(field(tree, "On click").value, "send");
  locale = "fr-FR";
  assert.equal(page.title, "Quick Instructions");
  locale = "de-AT";
  assert.equal(page.title, "Schnellanweisungen");
  assert.equal(tree.props.title, "Neuer Button");
  assert.deepEqual([h.store.value, h.prefs.value], before);
  cleanup();
});

