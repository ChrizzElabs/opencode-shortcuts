"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { rowsNeeded, visibleCount, TOOL_WIDTHS } = require("../layout-logic.cjs");
const { createLayouts } = require("../layout-controller.cjs");
const { toolbarFixture } = require("./toolbar-fixture.cjs");
const input = { session: { id: "session-a", server: { id: "server-a" } } };
const item = (id, title = "Button") => ({ id, title, text: "Anweisung", mode: "insert" });
function harness(items, width = 240) {
  const reports = [], h = toolbarFixture({ getItems: () => items, width });
  const layouts = createLayouts({ ...h, getItems: () => items, onMeasure: (r) => reports.push(r) });
  return { ...h, items, layouts, reports };
}
test("Packung zählt echte Werkzeugbreiten und lehnt dritte Zeile/ungültige Maße ab", () => {
  assert.equal(rowsNeeded([100, 100, ...TOOL_WIDTHS], 140), 3);
  assert.equal(rowsNeeded([100, 100, ...TOOL_WIDTHS], 180), 2);
  assert.equal(visibleCount([100, 100], 140), 1);
  assert.equal(rowsNeeded([30], 29), Infinity);
  assert.equal(rowsNeeded([0], 100), Infinity);
  assert.equal(rowsNeeded([10], 0), Infinity);
});
test("Zweizeilengate misst aktuellen Titel und aktuelle Breite vor jedem Speichern", () => {
  const h = harness([item("a", "W".repeat(10))], 180);
  h.layouts.check(input, [h.items[0], item("b", "WWWW")]);
  assert.throws(() => h.layouts.check(input, [h.items[0], item("b", "W".repeat(10))]), /Kein Platz/);
  h.resize(300);
  assert.doesNotThrow(() => h.layouts.check(input, [h.items[0], item("b", "W".repeat(10))]));
  h.resize(90);
  assert.throws(() => h.layouts.check(input, [h.items[0], item("b")]), /Kein Platz/);
  assert.ok(!h.row.children.some((x) => x.id === "probe"));
  h.layouts.dispose();
});
test("Bestandsüberlauf bleibt erhalten, wird verborgen und von Tastatur ausgeschlossen", () => {
  const h = harness([item("a", "W".repeat(10)), item("b", "W".repeat(10)), item("c", "W".repeat(10))], 180);
  h.layouts.wake(input); h.flush();
  assert.equal(h.items.length, 3);
  assert.equal(h.layouts.overflow(input), 2);
  assert.equal(h.nodes.get("b").style.display, "none");
  assert.equal(h.nodes.get("b").inert, true);
  assert.equal(h.nodes.get("b").tabIndex, -1);
  assert.deepEqual(h.reports.at(-1), { width: 180, visible: 1, hidden: 2, rows: 2, nativeGoalSuppressed: 0, nativeGoalVisible: 0, shortcutTooltips: 1, withinTwoRows: true, toolsFollowLast: true });
  h.resize(600); h.flush();
  assert.equal(h.nodes.get("b").style.display, "");
  assert.equal(h.nodes.get("b").inert, false);
  assert.equal(h.nodes.get("b").getAttribute("tabindex"), null);
  h.layouts.dispose();
});
test("Bestandsüberlauf erlaubt Verkleinerung, aber kein breiteres Label und keine weitere Definition", () => {
  const h = harness([item("a", "WWWWW"), item("b", "WWWWWWWWWW")], 100);
  const smaller = [item("a", "ii"), h.items[1]];
  assert.doesNotThrow(() => h.layouts.check(input, smaller, h.items[0]));
  assert.throws(() => h.layouts.check(input, [item("a", "W".repeat(15)), h.items[1]], h.items[0]), /Kein Platz/);
  assert.throws(() => h.layouts.check(input, [...h.items, item("c")]), /Kein Platz/);
  h.layouts.dispose();
});
test("Inlineeinstellungen nutzen genau eine sichtbare eigene Leiste, nie fremde Sitzungsbindung", () => {
  const h = harness([item("a")]);
  assert.doesNotThrow(() => h.layouts.check(undefined, [...h.items, item("b")]));
  assert.throws(() => h.layouts.check({ session: { id: "other", server: { id: "server-a" } } }, [...h.items, item("b")]), /Zweizeilengrenze/);
  h.layouts.dispose();
});
test("Ohne gültige Maße kein Durchlassen; reine Text-/Aktionsänderung funktioniert trotzdem", () => {
  const h = harness([item("a")], 0);
  assert.throws(() => h.layouts.check(input, [...h.items, item("b")]), /Leistenbreite/);
  assert.doesNotThrow(() => h.layouts.check(input, [{ ...h.items[0], text: "Neu", mode: "send" }], h.items[0]));
  const noDOM = createLayouts({ getItems: () => h.items });
  assert.throws(() => noDOM.check(undefined, [...h.items, item("b")]), /Zweizeilengrenze/);
  assert.doesNotThrow(() => noDOM.check(undefined, [{ ...h.items[0], text: "Neu" }], h.items[0]));
  h.layouts.dispose(); noDOM.dispose();
});
test("Microtasks werden gebündelt, Resize bleibt aktuell, Dispose beendet und restauriert", () => {
  const h = harness([item("a"), item("b"), item("c")], 100);
  for (let i = 0; i < 10; i++) h.layouts.wake(input);
  h.flush(); assert.equal(h.observers.length, 1);
  h.resize(110); h.resize(120); h.flush();
  assert.equal(h.reports.at(-1).width, 120);
  h.layouts.wake(input); h.layouts.dispose(); h.flush();
  assert.ok(h.observers.every((x) => x.disconnected));
  assert.ok([...h.nodes.values()].every((x) => !x.inert && x.style.display === ""));
});
test("Entfernte Leiste wird bei nächstem Zugriff freigegeben, keine Wiederbelebung nach Dispose", () => {
  const h = harness([item("a")]); h.layouts.wake(input); h.flush();
  h.row.isConnected = false; h.layouts.wake(input); h.flush();
  assert.equal(h.observers[0].disconnected, true);
  h.layouts.dispose(); h.row.isConnected = true; h.layouts.wake(input); h.flush();
  assert.equal(h.observers.length, 1);
});

test("Feste Ziel/Plus-Gruppe zählt samt Absetzung zur Zweizeilengrenze und bleibt links neben Plus", () => {
  const items = [item("a", "WWWWW"), item("b", "WWWWW")], reports = [];
  const h = toolbarFixture({ getItems: () => items, getGoal: () => true, width: 180 });
  const layouts = createLayouts({ ...h, getItems: () => items, onMeasure: (r) => reports.push(r) });
  layouts.wake(input); h.flush();
  const goal = h.nodes.get("goal").getBoundingClientRect(), plus = h.nodes.get("add").getBoundingClientRect();
  assert.equal(goal.top, plus.top); assert.ok(goal.right <= plus.left);
  assert.equal(reports.at(-1).withinTwoRows, true); assert.equal(reports.at(-1).goalBeforePlus, true);
  assert.equal(reports.at(-1).goalBesidePlus, true);
  assert.equal(reports.at(-1).goalAfterShortcuts, true); assert.equal(items.length, 2);
  assert.throws(() => layouts.check(input, [...items, item("c", "WWWWW")]), /Kein Platz/);
  layouts.dispose();
});

test("Gemeinsame native Status-Pill wird als Platzverbrauch berücksichtigt, nicht versteckt", () => {
  const items = [item("a", "WWWWWWWWWW"), item("b", "WWWWWWWWWW")], reports = [];
  const h = toolbarFixture({ getItems: () => items, getGoal: () => true, foreignWidths: [150], width: 240 });
  const layouts = createLayouts({ ...h, getItems: () => items, onMeasure: (r) => reports.push(r) });
  layouts.wake(input); h.flush();
  assert.equal(reports.at(-1).withinTwoRows, true); assert.ok(layouts.overflow(input) > 0);
  assert.equal(h.nodes.get("foreign-0").style.display, "");
  assert.equal(h.nodes.get("foreign-0").inert, false);
  layouts.dispose();
});

test("Ausgeblendete Ziel-Taste gibt Platz frei, Benutzerdefinitionen bleiben bytegleich", () => {
  let enabled = true; const items = [item("a", "WWWWW"), item("b", "WWWWW")], before = JSON.stringify(items);
  const h = toolbarFixture({ getItems: () => items, getGoal: () => enabled, width: 180 });
  const layouts = createLayouts({ ...h, getItems: () => items });
  layouts.wake(input); h.flush(); const hidden = layouts.overflow(input);
  enabled = false; h.sync(); layouts.refresh(); h.flush();
  assert.ok(layouts.overflow(input) <= hidden); assert.equal(JSON.stringify(items), before);
  assert.ok(!h.row.children.some((x) => x.id === "goal")); layouts.dispose();
});

test("Maus-Tooltip enthält unveränderten langen mehrzeiligen Volltext, Unicode und HTML nur als Text", () => {
  const text = 'Erste Zeile 😀\nZweite Zeile: <b>nur Text</b> & "Zitat"\n' + "Volltext ".repeat(400);
  const items = [{ ...item("a", "Kurzname"), text }], before = JSON.stringify(items);
  const h = harness(items); h.layouts.wake(input); h.flush();
  assert.equal(h.nodes.get("a").getAttribute("title"), text);
  assert.equal(h.reports.at(-1).shortcutTooltips, 1);
  assert.equal(JSON.stringify(items), before);
  h.layouts.dispose(); assert.equal(h.nodes.get("a").getAttribute("title"), null);
});

test("Tooltip wird bei reiner Textänderung aktualisiert und ursprünglicher Titel beim Cleanup restauriert", () => {
  const h = harness([item("a")]); h.sync();
  h.nodes.get("a").setAttribute("title", "Vorhandener Titel");
  h.layouts.wake(input); h.flush();
  assert.equal(h.nodes.get("a").getAttribute("title"), "Anweisung");
  h.items[0].text = "Neuer\nAnweisungstext"; h.layouts.refresh(); h.flush();
  assert.equal(h.nodes.get("a").getAttribute("title"), "Neuer\nAnweisungstext");
  h.layouts.dispose(); assert.equal(h.nodes.get("a").getAttribute("title"), "Vorhandener Titel");
});

test("Tooltip-Anschluss verändert weder fremde Status-Pills noch Ziel, Plus oder Zahnrad", () => {
  const items = [item("a")], h = toolbarFixture({ getItems: () => items, getGoal: () => true, foreignWidths: [50] });
  h.sync(); h.nodes.get("foreign-0").setAttribute("title", "Fremder Hinweis");
  const layouts = createLayouts({ ...h, getItems: () => items }); layouts.wake(input); h.flush();
  assert.equal(h.nodes.get("a").getAttribute("title"), "Anweisung");
  assert.equal(h.nodes.get("foreign-0").getAttribute("title"), "Fremder Hinweis");
  for (const id of ["goal", "add", "settings"]) assert.equal(h.nodes.get(id).getAttribute("title"), null);
  layouts.dispose(); assert.equal(h.nodes.get("foreign-0").getAttribute("title"), "Fremder Hinweis");
});

test("ResizeObserver reagiert auf Breitenänderung, nicht erneut auf selbst verursachte Zeilenhöhe", () => {
  const h = harness([item("a")]); h.layouts.wake(input); h.flush();
  h.resize(180); h.flush(); const before = h.reports.length;
  // A height-only notification is indistinguishable here except for its equal width.
  for (let n = 0; n < 10; n++) h.resize(180);
  h.flush(); assert.equal(h.reports.length, before);
  h.resize(400); h.flush(); assert.equal(h.reports.at(-1).width, 400);
  h.layouts.dispose();
});

test("Messfehler werden nur beim Zustandswechsel gemeldet und Erholung bleibt möglich", () => {
  const events = [], items = [item("a")], h = toolbarFixture({ getItems: () => items });
  const layouts = createLayouts({ ...h, getItems: () => items, onEvent: event => events.push(event) });
  layouts.wake(input); h.flush();
  h.resize(0); h.flush(); layouts.refresh(); h.flush();
  assert.equal(events.filter(e => e === "layout_unavailable").length, 1);
  h.resize(300); h.flush(); assert.ok(events.includes("layout_recovered"));
  layouts.refresh(); layouts.dispose(); h.flush();
  assert.equal(events.at(-1), "layout_detached");
});

test("Fehlende Leiste wird nach gezieltem Wake diagnostiziert; spätere Mounts bleiben ohne Polling erreichbar", () => {
  const events = [], items = [item("a")], h = toolbarFixture({ getItems: () => items });
  let mounted = false;
  const document = { querySelectorAll: selector => mounted ? h.document.querySelectorAll(selector) : [] };
  const layouts = createLayouts({ ...h, document, getItems: () => items, onEvent: (event, data) => events.push({ event, ...data }) });
  layouts.wake(input); h.flush();
  assert.ok(events.some(e => e.reason === "scheduled"));
  assert.ok(events.some(e => e.reason === "marker_missing" && e.markers === 0));
  layouts.wake(input); h.flush();
  assert.equal(events.filter(e => e.reason === "marker_missing").length, 1);
  mounted = true; layouts.wake(input); h.flush();
  assert.ok(events.some(e => e.reason === "attached"));
  layouts.dispose();
});
