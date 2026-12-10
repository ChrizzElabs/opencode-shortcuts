"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { NATIVE_GOAL_VIEWS, NATIVE_GOAL_MARKER, isNativeGoalPill, createNativeGoalFilter } = require("../native-goal-ui.cjs");
const { toolbarFixture } = require("./toolbar-fixture.cjs");
const { createLayouts } = require("../layout-controller.cjs");

function fixture(label = "Goal paused", icon = "circle-exclamation") {
  const h = toolbarFixture({ getItems: () => [], getGoal: () => true, foreignWidths: [60],
    getNativeGoal: () => ({ label, icon }) });
  h.sync(); return { ...h, native: h.nodes.get("native-goal") };
}

test("Native Goal-Pill wird aktiv, pausiert und erreicht gezielt ersetzt, auch mit neuen Icons", () => {
  for (const [label, icon] of Object.entries(NATIVE_GOAL_VIEWS)) {
    const h = fixture(label, icon);
    assert.equal(isNativeGoalPill(h.native), true);
    h.native.iconHref = `#opencode-v2-icon-new-${icon}`;
    assert.equal(isNativeGoalPill(h.native), true);
    const filter = createNativeGoalFilter({ row: h.row });
    assert.equal(filter.count, 1); assert.equal(h.native.getAttribute(NATIVE_GOAL_MARKER), "");
    assert.equal(h.native.inert, true); assert.equal(h.native.tabIndex, -1);
    assert.equal(h.native.getAttribute("aria-hidden"), "true");
    assert.equal(h.nodes.get("goal").getAttribute(NATIVE_GOAL_MARKER), null);
    assert.equal(h.nodes.get("foreign-0").getAttribute(NATIVE_GOAL_MARKER), null);
    filter.dispose();
    assert.equal(h.native.getAttribute(NATIVE_GOAL_MARKER), null); assert.equal(h.native.inert, false);
    assert.equal(h.native.getAttribute("tabindex"), null); assert.equal(h.native.getAttribute("aria-hidden"), null);
  }
});

test("Label allein, fremde Status-Pill, passendes Icon allein und normale Nutzerbuttons bleiben unangetastet", () => {
  for (const [label, icon, menu] of [["Goal paused", "plus", true], ["Todo", "circle-exclamation", true],
    ["Goal", "outline-steer", false], ["Goal met", "circle-exclamation", true]]) {
    const h = fixture(label, icon);
    if (!menu) h.native.removeAttribute("aria-haspopup");
    assert.equal(isNativeGoalPill(h.native), false);
    const filter = createNativeGoalFilter({ row: h.row });
    assert.equal(filter.count, 0); assert.equal(h.native.inert, false); filter.dispose();
  }
});

test("Lokaler Beobachter erfasst spätere native Pill, Zustandswechsel und Entfernung ohne globale Beobachtung", () => {
  const h = fixture(); let observed, notify = 0, disconnected = false, callback;
  const native = h.native; h.row.children = h.row.children.filter(n => n !== native);
  class Observer {
    constructor(fn) { callback = fn; }
    observe(node, options) { observed = node; assert.equal(options.subtree, true);
      assert.deepEqual(options.attributeFilter, ["href", "aria-haspopup"]); }
    disconnect() { disconnected = true; }
  }
  const filter = createNativeGoalFilter({ row: h.row, Observer, onChange: () => notify++ });
  assert.equal(observed, h.row); assert.equal(filter.count, 0);
  h.row.children.unshift(native); callback(); assert.equal(filter.count, 1);
  native.label.textContent = "Goal"; native.iconHref = "#opencode-v2-icon-outline-steer"; callback();
  assert.equal(filter.count, 1); assert.equal(native.inert, true);
  callback(); assert.equal(notify, 1, "No unchanged observer/layout loop");
  h.row.children = h.row.children.filter(n => n !== native); callback();
  assert.equal(filter.count, 0); assert.equal(native.inert, false);
  filter.dispose(); assert.equal(disconnected, true);
  h.row.children.unshift(native); callback(); assert.equal(native.inert, false);
});

test("Native Goal-Pill zählt nicht mehr als belegter Platz; Cleanup stellt genau ihre alten Attribute wieder her", () => {
  const h = fixture(), reports = [];
  h.native.setAttribute("tabindex", "2"); h.native.setAttribute("aria-hidden", "false");
  const layouts = createLayouts({ ...h, getItems: () => [], onMeasure: r => reports.push(r) });
  layouts.wake({ session: { id: "session-a", server: { id: "server-a" } } }); h.flush();
  assert.equal(reports.at(-1).nativeGoalSuppressed, 1);
  assert.equal(reports.at(-1).nativeGoalVisible, 0);
  assert.equal(h.native.getBoundingClientRect().width, 0);
  assert.equal(h.nodes.get("foreign-0").getBoundingClientRect().width, 60);
  layouts.dispose();
  assert.equal(h.native.getAttribute("tabindex"), "2"); assert.equal(h.native.getAttribute("aria-hidden"), "false");
});

test("Checkbox-Ausblenden unserer Ziel-Taste lässt die unerwünschte native Alternative nicht wieder erscheinen", () => {
  let own = true;
  const h = toolbarFixture({ getItems: () => [], getGoal: () => own,
    getNativeGoal: () => ({ label: "Goal paused", icon: "circle-exclamation" }) });
  h.sync(); const filter = createNativeGoalFilter({ row: h.row });
  own = false; h.sync(); filter.refresh();
  assert.equal(filter.count, 1); assert.equal(h.nodes.get("native-goal").inert, true);
  assert.ok(!h.row.children.some(n => n.id === "goal")); filter.dispose();
});
