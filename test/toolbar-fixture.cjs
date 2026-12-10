"use strict";
// Synthetic own-toolbar DOM. No browser, screenshots, chat contents, or network.
const assert = require("node:assert/strict");
const { controlTitle, shortcutTitle, pillSelector } = require("../layout-logic.cjs");
function toolbarFixture({ getItems, width = 1000, key = "server-a:session-a", getGoal = () => false,
  foreignWidths = [], getNativeGoal = () => null, getLanguage = () => "de" }) {
  const tasks = [], observers = [], nodes = new Map();
  const labelWidth = (text) => 20 + Array.from(text).reduce((sum, c) => sum + (c === "W" ? 12 : c === "i" ? 3 : 8), 0);
  class Node {
    constructor(title, text, id) {
      this.attributes = { "data-slot": "session-plugin-pill", "aria-label": title };
      this.style = { display: "" }; this.inert = false; this.id = id;
      this.label = { textContent: text, tagName: "SPAN" }; this.parentElement = row;
    }
    getAttribute(name) { return this.attributes[name] ?? null; }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    removeAttribute(name) { delete this.attributes[name]; }
    get tabIndex() { return Number(this.attributes.tabindex ?? 0); }
    set tabIndex(value) { this.attributes.tabindex = String(value); }
    get isConnected() { return !!this.parentElement?.isConnected; }
    get lastElementChild() { return this.label; }
    querySelector(selector) {
      if (selector === 'svg[data-slot="icon-svg"] > use') return this.iconHref ? { getAttribute: (name) => name === "href" ? this.iconHref : null } : null;
      assert.equal(selector, "span"); return this.label;
    }
    cloneNode() { return new Node(this.getAttribute("aria-label"), this.label.textContent, "probe"); }
    remove() { row.children = row.children.filter((x) => x !== this); this.parentElement = null; }
    getBoundingClientRect() {
      if (this.style.position === "absolute") return { width: labelWidth(this.label.textContent), top: 0, left: 0, right: labelWidth(this.label.textContent) };
      return positions().get(this) ?? { width: 0, top: 0, left: 0, right: 0 };
    }
  }
  const row = { clientWidth: width, isConnected: true, children: [],
    getAttribute: (name) => name === "data-component" ? "session-plugin-pills" : null,
    appendChild(node) { this.children.push(node); node.parentElement = this; },
    querySelectorAll(selector) {
       assert.ok(selector.startsWith('[data-slot="session-plugin-pill"]:is('), selector);
       sync();
       const prefixes = [...selector.matchAll(/aria-label\^="([^"]+)"/g)].map((match) => match[1]);
       return this.children.filter((x) => prefixes.some((prefix) => x.getAttribute("aria-label")?.startsWith(prefix)));
    },
  };
  function sync() {
    const language = getLanguage();
    const desired = foreignWidths.map((w, i) => ({ id: `foreign-${i}`, title: "Native status", text: "", width: w }))
       .concat(getItems().map((item) => ({ id: item.id, title: shortcutTitle(item, key, language), text: item.title })));
    const native = getNativeGoal();
    if (native) desired.unshift({ id: "native-goal", title: "Native objective", text: native.label,
      width: 150, menu: true, icon: native.icon });
     if (getGoal()) desired.push({ id: "goal", title: controlTitle("Ziel", key, language) + "\nStatus: off", text: language === "en" ? "Goal" : "Ziel" });
     desired.push({ id: "add", title: controlTitle("Hinzufügen", key, language), text: "+" },
       { id: "settings", title: controlTitle("Einstellungen", key, language), text: "" });
    const probes = row.children.filter((x) => x.id === "probe");
    row.children = desired.map((item) => {
      let node = nodes.get(item.id);
      if (!node) { node = new Node(item.title, item.text, item.id); nodes.set(item.id, node); }
      node.setAttribute("aria-label", item.title); node.label.textContent = item.text; node.parentElement = row; node.fixedWidth = item.width;
      if (item.menu) node.setAttribute("aria-haspopup", "dialog");
      node.iconHref = item.icon ? `#opencode-v2-icon-${item.icon}` : null;
      return node;
    }).concat(probes);
  }
  function positions() {
    const out = new Map(); let x = 0, top = 0;
    for (const node of row.children) {
      if (node.style.display === "none" || node.style.position === "absolute" || node.getAttribute("data-oc-shortcuts-native-goal") !== null) continue;
      const w = node.fixedWidth ?? (["add", "settings"].includes(node.id) ? 30 : Math.min(row.clientWidth, labelWidth(node.label.textContent)));
      const margin = node.id === "goal" ? 8 : 0;
      const reservation = node.id === "goal" ? 36 : 0;
      if (x && x + 6 + margin + w + reservation > row.clientWidth + .01) { x = 0; top += 36; }
      if (x) x += 6;
      x += margin;
      out.set(node, { width: w, top, left: x, right: x + w }); x += w;
    }
    return out;
  }
  const document = { querySelectorAll(selector) {
     assert.equal(selector, '[data-slot="session-plugin-pill"]' + pillSelector("Einstellungen"));
    sync(); return row.isConnected ? [nodes.get("settings")] : [];
  } };
  class ResizeObserver {
    constructor(callback) { this.callback = callback; this.disconnected = false; observers.push(this); }
    observe(node) { assert.equal(node, row); }
    disconnect() { this.disconnected = true; }
  }
  const defer = (fn) => tasks.push(fn);
  return { document, ResizeObserver, defer, row, nodes, observers, labelWidth, key,
    sync, flush() { let i = 0; while (tasks.length) { assert.ok(i++ < 50, "No microtask loop"); tasks.shift()(); } },
    resize(value) { row.clientWidth = value; observers.filter((x) => !x.disconnected).forEach((x) => x.callback([{ contentRect: { width: value } }])); },
  };
}
module.exports = { toolbarFixture };
