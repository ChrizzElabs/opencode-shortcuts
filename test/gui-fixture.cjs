"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { toolbarFixture } = require("./toolbar-fixture.cjs");
const { languageFor } = require("../language.cjs");

function target(id = "session-a", serverID = "server-a") {
  const calls = [], draft = ["Mein Entwurf"], attachments = ["datei.pdf"];
  return { calls, draft, attachments,
    session: { id, server: { id: serverID, connected: true, compatible: true,
      client: { session: { prompt: async (request) => { calls.push(request); } } } } },
    screen: { composer: { insert: (text) => draft.push(text), focus: () => calls.push("focus"),
      transfer: async ({ text, signal, bound }) => {
        if (signal.aborted || bound?.() === false) return { insertion: "not-applied", admission: "not-sent" };
        draft.push(text); return { insertion: "applied", admission: "not-requested" };
      } } },
  };
}

// Contract harness: no Electron/GUI launch, network, config or model calls.
function loadBundle({ main = false, width = 1000, dom = true, goalTarget, frames = false, timing,
   randomUUID = () => "new-shortcut", locale = () => "de-DE" } = {}) {
  let store, prefs;
   const layout = toolbarFixture({ getItems: () => store?.value.items ?? [], getGoal: () => !!prefs?.value.enabled,
     getLanguage: () => languageFor(locale()), width });
  const registry = { pill: "pill", command: "command", settings: "settings", style: "style" };
  const effects = [];
  const externals = {
    "@opencode/plugin/gui": { Plugin: { define: (definition) => definition },
      Store: { global: (schema, initial) => ({ schema, initial }) },
      ComposerPill: registry.pill, Command: registry.command, SettingsPage: registry.settings, Style: registry.style,
      createKeyed: (source, fn) => fn(source()) },
    effect: { Schema: { String: {}, Boolean: {}, Literal: (value) => [value], Literals: (values) => values,
      Array: (item) => [item], Struct: (fields) => fields } },
    "solid-js": { createComponent: (fn, props) => fn(props),
      createEffect: (fn) => { effects.push(fn); fn(); },
      createSignal: (value) => [() => value, (next) => { value = typeof next === "function" ? next(value) : next; }],
      For: (props) => props.each.map((item, index) => props.children(item, () => index)) },
    "solid-js/web": {
       template: (html) => () => {
         const node = { type: html.match(/^<(\w+)/)[1], html, props: {} };
         if (node.type === "select") {
           node.firstChild = { type: "option", props: { value: "send" } };
           node.lastChild = { type: "option", props: { value: "insert" } };
           node.children = [node.firstChild, node.lastChild];
         }
         return node;
       },
      insert: (node, children) => { node.children = children; },
      spread: (node, props) => Object.defineProperties(node.props, Object.getOwnPropertyDescriptors(props)),
    },
  };
  if (main) {
    const inert = new Proxy(function () {}, { get: () => inert, apply: () => inert });
    externals["solid-js"] = inert;
    externals["solid-js/web"] = inert;
  }
  const logs = [];
  const sandbox = { module: { exports: {} }, queueMicrotask: layout.defer, AbortController, setTimeout, clearTimeout,
    console: { info: (line) => logs.push(line) },
    document: dom ? layout.document : undefined, ResizeObserver: dom ? layout.ResizeObserver : undefined,
    require(name) {
    assert.ok(Object.hasOwn(externals, name), `Undeclared external ${name}`);
    return externals[name];
  }, crypto: { randomUUID } };
  if (timing) { sandbox.setTimeout = timing.set; sandbox.clearTimeout = timing.clear; }
  if (frames) sandbox.requestAnimationFrame = layout.defer;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../dist/gui-experimental.cjs"), "utf8"), sandbox);
  const definition = sandbox.module.exports.default;
  const contributions = [], toasts = [], dialogs = [], confirmations = [];
  store = { value: structuredClone(definition.stores.shortcuts.initial),
    update(fn) { fn(this.value); } };
  prefs = { value: structuredClone(definition.stores.goalOptions.initial), update(fn) { fn(this.value); } };
  // Only the host controls used by the plugin are represented.
  const ui = Object.fromEntries(["Dialog", "Button", "IconButton", "TextInput", "Tooltip"].map((type) => [type, (props) => ({
    type, props, children: props.children, footer: props.footer,
  })]));
   const ctx = { locale: { locale }, stores: { shortcuts: store, goalOptions: prefs }, sessions: { current: () => (goalTarget ?? target()).session }, screen: { current: () => target().screen },
    add: (kind, item) => contributions.push({ kind, item }),
    toast: { show: (item) => toasts.push(item) },
    dialogs: { active: () => false, open: (render) => {
      const entry = { closed: false };
      entry.tree = render({ close: () => { entry.closed = true; } });
      walk(entry.tree); // Execute the full dialog subtree, not just registration.
      dialogs.push(entry);
    }, confirm: async (options) => { confirmations.push(options); return true; } }, ui };
  return { definition, ctx, contributions, toasts, dialogs, store, prefs, confirmations, layout, logs,
    flushEffects: () => effects.forEach(fn => fn()) };
}

function walk(root, found = []) {
  if (typeof root === "function") return walk(root(), found);
  if (Array.isArray(root)) { root.forEach((item) => walk(item, found)); return found; }
  if (!root || typeof root !== "object") return found;
  found.push(root);
  walk(root.children, found);
  walk(root.footer, found);
  return found;
}
function button(tree, label) {
  const result = walk(tree).find((node) => (node.type === "Button" && node.props.children === label)
    || (node.type === "IconButton" && node.props.label === label));
  assert.ok(result, `Missing rendered button: ${label}`);
  return result.props;
}
function field(tree, label) {
   const result = walk(tree).find((node) => node.props.label === label || node.props["aria-label"] === label);
  assert.ok(result, `Missing rendered field: ${label}`);
  return result.props;
}
function open(h, id) {
  h.contributions.find((x) => x.kind === "pill" && x.item.id === id).item.show(target()).run();
  return h.dialogs.at(-1).tree;
}

module.exports = { loadBundle, target, walk, button, field, open };
