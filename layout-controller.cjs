"use strict";
const { TOOL_WIDTHS, MAX_ROWS, rowsNeeded, visibleCount, sessionKey,
  shortcutTitle, pillSelector, titleKey } = require("./layout-logic.cjs");
const { createNativeGoalFilter } = require("./native-goal-ui.cjs");

// User-approved access: our own marked toolbar/buttons and their dimensions only.
// No chat DOM, screenshots, global observers, timers, network, or model calls.
function createLayouts({ getItems, onChange = () => {}, onMeasure = () => {}, onEvent = () => {}, document: doc, ResizeObserver: Observer, MutationObserver: Mutation, defer = queueMicrotask }) {
  const live = new Map();
  const queued = new Set();
  const states = new Map();
  let stopped = false;
  const pill = '[data-slot="session-plugin-pill"]';
  const control = (row, kind, key) => Array.from(row.querySelectorAll(pill + pillSelector(kind)))
    .find((node) => titleKey(node.getAttribute("aria-label")?.split("\n")[0], kind) === key);
  function state(key, reason, details = {}) {
    if (states.get(key) === reason) return;
    states.set(key, reason);
    onEvent("layout_state", { reason, ...details });
  }
  function markers() {
    return doc ? Array.from(doc.querySelectorAll(pill + pillSelector("Einstellungen"))) : [];
  }
  function ensureKey(key) {
    if (stopped) return undefined;
    for (const controller of [...live.values()]) if (!controller.row.isConnected) controller.dispose();
    if (!key || !doc || !Observer) { state(key, "environment_unavailable"); return undefined; }
    const available = markers();
    const marker = available
      .find((node) => titleKey(node.getAttribute("aria-label"), "Einstellungen") === key);
    const row = marker?.parentElement;
    if (!row || row.getAttribute("data-component") !== "session-plugin-pills") {
      state(key, "marker_missing", { markers: available.length }); return undefined;
    }
    if (live.get(key)?.row === row) return live.get(key);
    live.get(key)?.dispose();
    const add = control(row, "Hinzufügen", key);
    if (!add) { state(key, "add_missing"); return undefined; }
    const originals = new Map();
    let disposed = false, lastReport = "", failed = false;
    const nativeGoal = createNativeGoalFilter({ row, Observer: Mutation, onChange: () => schedule(key) });
    function controls() {
      const goal = control(row, "Ziel", key);
      // Other than the explicitly replaced native Goal, collect geometry only.
      // Their status pills precede our controls in the same host flex row.
      const prefix = Array.from(row.children).filter((node) => node.getAttribute("data-slot") === "session-plugin-pill"
        && !["Button", "Ziel", "Hinzufügen", "Einstellungen"].some((kind) =>
          titleKey(node.getAttribute("aria-label"), kind) !== undefined) && node.getBoundingClientRect().width > 0);
      const prefixWidths = prefix.map((node) => node.getBoundingClientRect().width);
      // Ziel + Plus are one wrapping unit (8px separation before Ziel,
      // 6px gap + 30px Plus); gear can wrap independently on narrow screens.
      const tools = goal ? [goal.getBoundingClientRect().width + 8 + 36, 30] : TOOL_WIDTHS;
      return { goal, prefix, prefixWidths, tools };
    }
    function measured(items) {
      if (disposed || !row.isConnected) throw Error("Die Shortcut-Leiste ist nicht mehr verfügbar. Bitte erneut öffnen.");
      const width = row.clientWidth;
      if (!(width >= 30)) throw Error("Die Leistenbreite ist noch nicht verfügbar. Bitte den Chat anzeigen und erneut versuchen.");
      const probe = add.cloneNode(true);
      probe.removeAttribute("aria-label");
      probe.setAttribute("aria-hidden", "true");
      probe.inert = true;
      probe.tabIndex = -1;
      Object.assign(probe.style, { position: "absolute", visibility: "hidden", pointerEvents: "none", width: "max-content", minWidth: "0", maxWidth: "none", margin: "0", padding: "", display: "inline-flex" });
      row.appendChild(probe);
      try {
        const label = probe.querySelector("span");
        if (!label) throw Error("Die Buttonbreite konnte nicht ermittelt werden.");
        const widths = items.map((item) => { label.textContent = item.title; return Math.min(probe.getBoundingClientRect().width, width); });
        if (widths.some((value) => !Number.isFinite(value) || value <= 0)) throw Error("Die Buttonbreite ist noch nicht verfügbar.");
        return { width, widths };
      } finally { probe.remove(); }
    }
    function setVisible(node, show) {
      if (!originals.has(node)) originals.set(node, { display: node.style.display, inert: node.inert,
        tabIndex: node.getAttribute("tabindex"), title: node.getAttribute("title") });
      const original = originals.get(node);
      node.style.display = show ? original.display : "none";
      node.inert = show ? original.inert : true;
      if (show) {
        if (original.tabIndex === null) node.removeAttribute("tabindex"); else node.setAttribute("tabindex", original.tabIndex);
      } else node.tabIndex = -1;
    }
    const controller = { row, overflow: 0,
      refresh() {
        if (disposed) return;
        if (!row.isConnected) { controller.dispose(); return; }
        const items = getItems();
        try {
          const { width, widths } = measured(items);
          nativeGoal.refresh();
          const { goal, prefix, prefixWidths, tools } = controls();
          const count = visibleCount(widths, width, tools, prefixWidths);
          const buttons = Array.from(row.querySelectorAll(pill + pillSelector("Button")));
          const byTitle = new Map(buttons.map((node) => [node.getAttribute("aria-label"), node]));
          const find = (item) => byTitle.get(shortcutTitle(item, key, "de")) ?? byTitle.get(shortcutTitle(item, key, "en"));
          items.forEach((item, index) => {
            const node = find(item);
            if (node) {
              setVisible(node, index < count);
              // Native mouse tooltip, plain text only. Aria-label and click
              // handling stay host-owned and unchanged; no hover action runs.
              node.setAttribute("title", item.text);
            }
          });
          const overflow = items.length - count;
          if (controller.overflow !== overflow) { controller.overflow = overflow; onChange(); }
          // Only user-approved geometry of our own marked toolbar/buttons.
          const own = items.slice(0, count).map(find).filter(Boolean);
          const rects = [...prefix, ...own, ...(goal ? [goal] : []), add, marker].map((node) => node.getBoundingClientRect());
          const tops = [];
          for (const rect of rects) if (!tops.some((top) => Math.abs(top - rect.top) < 1)) tops.push(rect.top);
          const after = (a, b) => a.top > b.top + 1 || (Math.abs(a.top - b.top) < 1 && a.left >= b.right - 1);
          const plus = rects[rects.length - 2], gear = rects[rects.length - 1];
          const report = { width, visible: count, hidden: overflow, rows: tops.length,
            nativeGoalSuppressed: nativeGoal.count, nativeGoalVisible: nativeGoal.visibleCount,
            shortcutTooltips: own.filter((node, i) => node.getAttribute("title") === items[i].text).length,
            withinTwoRows: tops.length <= MAX_ROWS && rowsNeeded([...prefixWidths, ...widths.slice(0, count), ...tools], width) <= MAX_ROWS,
            toolsFollowLast: after(gear, plus) && (!own.length || after(plus, rects[prefix.length + own.length - 1])) };
          if (goal) {
            const g = goal.getBoundingClientRect();
            report.goalBeforePlus = after(plus, g);
            report.goalBesidePlus = Math.abs(plus.top - g.top) < 1 && Math.abs(plus.left - g.right - 6) < 1;
            report.goalAfterShortcuts = !own.length || after(g, own[own.length - 1].getBoundingClientRect());
          }
          const signature = JSON.stringify(report);
          if (signature !== lastReport) { lastReport = signature; onMeasure(report); }
          if (failed) { failed = false; onEvent("layout_recovered"); }
        } catch { // Hidden/cached screen: log transition only, never error payloads.
          if (!failed) { failed = true; onEvent("layout_unavailable"); }
        }
      },
      check(next, before) {
        const current = getItems();
        // Text/action-only edits cannot increase the toolbar footprint and must
        // also work on the directly embedded SettingsPage with no visible chat.
        if (before && next.length === current.length && next.every((item, i) => item.id === current[i].id && item.title === current[i].title)) return;
        const proposed = measured(next);
        const { prefixWidths, tools } = controls();
        if (rowsNeeded([...prefixWidths, ...proposed.widths, ...tools], proposed.width) <= MAX_ROWS) return;
        // Existing overflow from old versions or narrower windows: permit reducing
        // a name's width, but never introduce another hidden entry or make it wider.
        if (before && next.length === current.length) {
          const old = measured(current);
          if (proposed.widths.every((w, i) => w <= old.widths[i] + 0.01)) return;
        }
        throw Error("Kein Platz in zwei Zeilen. Bitte einen Namen kürzen oder einen Shortcut löschen.");
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        observer.disconnect();
        nativeGoal.dispose();
        for (const [node, old] of originals) {
          node.style.display = old.display; node.inert = old.inert;
          if (old.tabIndex === null) node.removeAttribute("tabindex"); else node.setAttribute("tabindex", old.tabIndex);
          if (old.title === null) node.removeAttribute("title"); else node.setAttribute("title", old.title);
        }
        originals.clear();
        if (live.get(key) === controller) live.delete(key);
        onEvent("layout_detached");
      },
    };
    // Height changes are caused by our own wrapping. Observing them used to
    // remeasure in the ResizeObserver delivery microtask, feeding the loop.
    let observedWidth;
    const observer = new Observer(() => {
      if (observedWidth === row.clientWidth) return;
      observedWidth = row.clientWidth;
      schedule(key);
    });
    observer.observe(row);
    live.set(key, controller);
    state(key, "attached");
    onEvent("layout_attached");
    return controller;
  }
  function schedule(key) {
    if (stopped || queued.has(key)) return;
    queued.add(key);
    if (!states.has(key)) state(key, "scheduled");
    defer(() => {
      queued.delete(key);
      if (stopped) return;
      try { ensureKey(key)?.refresh(); }
      catch { state(key, "probe_failed"); }
    });
  }
  function resolve(input) {
    const key = sessionKey(input);
    if (key) return ensureKey(key);
    const visible = markers().filter((node) => node.parentElement?.isConnected && node.parentElement.clientWidth >= 30);
    if (visible.length === 1) return ensureKey(titleKey(visible[0].getAttribute("aria-label"), "Einstellungen"));
    return undefined;
  }
  return {
    ensure: (input) => ensureKey(sessionKey(input)),
    wake(input) {
      const key = sessionKey(input);
      if (doc && key) schedule(key);
    },
    refresh() { for (const key of live.keys()) schedule(key); },
    check(input, next, before) {
      const current = getItems();
      if (before && next.length === current.length && next.every((item, i) => item.id === current[i].id && item.title === current[i].title)) return;
      const controller = resolve(input);
      if (!controller) throw Error("Die Zweizeilengrenze kann hier noch nicht gemessen werden. Bitte einen Chat anzeigen und Plus oder Zahnrad an seiner Leiste verwenden.");
      controller.check(next, before);
    },
    overflow(input) { return resolve(input)?.overflow ?? 0; },
    dispose() { stopped = true; queued.clear(); for (const controller of [...live.values()]) controller.dispose(); states.clear(); },
  };
}
module.exports = { createLayouts };
