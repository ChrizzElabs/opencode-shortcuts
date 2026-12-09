"use strict";

// Verified against installed 2.2.5 Goal i18n, renderer and icon sprite contract.
// Inspect only direct toolbar pills, never their objective/title or chat DOM.
const NATIVE_GOAL_VIEWS = {
  Goal: "outline-steer",
  "Goal paused": "circle-exclamation",
  "Goal met": "circle-check",
};
const NATIVE_GOAL_MARKER = "data-oc-shortcuts-native-goal";

function isNativeGoalPill(node) {
  if (node.getAttribute("data-slot") !== "session-plugin-pill"
    || node.getAttribute("aria-haspopup") !== "dialog") return false;
  const label = node.lastElementChild;
  if (label?.tagName !== "SPAN") return false;
  const icon = NATIVE_GOAL_VIEWS[label.textContent];
  if (!icon) return false;
  const href = node.querySelector('svg[data-slot="icon-svg"] > use')?.getAttribute("href");
  return href === `#opencode-v2-icon-${icon}` || href === `#opencode-v2-icon-new-${icon}`;
}

function createNativeGoalFilter({ row, Observer, onChange = () => {} }) {
  const hidden = new Map();
  let stopped = false;
  function restore(node, before) {
    for (const name of [NATIVE_GOAL_MARKER, "aria-hidden", "tabindex"]) {
      if (before[name] === null) node.removeAttribute(name);
      else node.setAttribute(name, before[name]);
    }
    node.inert = before.inert;
  }
  function refresh() {
    if (stopped) return;
    const matches = new Set(Array.from(row.children).filter(isNativeGoalPill));
    let changed = false;
    for (const [node, before] of hidden) {
      if (matches.has(node)) continue;
      restore(node, before); hidden.delete(node); changed = true;
    }
    for (const node of matches) {
      if (hidden.has(node)) continue;
      hidden.set(node, { [NATIVE_GOAL_MARKER]: node.getAttribute(NATIVE_GOAL_MARKER),
        "aria-hidden": node.getAttribute("aria-hidden"), tabindex: node.getAttribute("tabindex"), inert: node.inert });
      node.setAttribute(NATIVE_GOAL_MARKER, "");
      node.setAttribute("aria-hidden", "true");
      node.tabIndex = -1;
      node.inert = true;
      changed = true;
    }
    if (changed) onChange();
  }
  // Row-local only. Excluding style/our marker attributes prevents observer
  // loops; measurement-probe mutations can scan but never schedule unchanged UI.
  const observer = Observer ? new Observer(refresh) : undefined;
  observer?.observe(row, { childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ["href", "aria-haspopup"] });
  refresh();
  return { refresh, get count() { return hidden.size; },
    get visibleCount() { return [...hidden.keys()].filter(node => node.getBoundingClientRect().width > 0).length; },
    dispose() {
    if (stopped) return;
    stopped = true; observer?.disconnect();
    for (const [node, before] of hidden) restore(node, before);
    hidden.clear();
  } };
}

module.exports = { NATIVE_GOAL_VIEWS, NATIVE_GOAL_MARKER, isNativeGoalPill, createNativeGoalFilter };
