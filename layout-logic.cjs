"use strict";
const GAP = 6, HEIGHT = 30, MAX_ROWS = 2, TOOL_WIDTHS = [30, 30];

function rowsNeeded(widths, width) {
  if (!Number.isFinite(width) || width <= 0) return Infinity;
  let rows = 1, used = 0;
  for (const raw of widths) {
    if (!Number.isFinite(raw) || raw <= 0) return Infinity;
    if (raw > width + 0.01) return Infinity;
    const item = raw;
    if (used && used + GAP + item > width + 0.01) { rows++; used = 0; }
    used = used ? used + GAP + item : item;
  }
  return rows;
}
function visibleCount(widths, width, tools = TOOL_WIDTHS, prefix = []) {
  let count = 0;
  if (rowsNeeded([...prefix, ...tools], width) > MAX_ROWS) return 0;
  while (count < widths.length && rowsNeeded([...prefix, ...widths.slice(0, count + 1), ...tools], width) <= MAX_ROWS) count++;
  return count;
}
function sessionKey(input) {
  const s = input?.session;
  return s?.id && s.server?.id ? `${s.server.id}:${s.id}` : undefined;
}
function controlTitle(kind, key) { return `Schnellanweisungen: ${kind} · ${key}`; }
function shortcutTitle(item, key) { return `Schnellanweisungen: Button ${encodeURIComponent(item.id)} · ${key}\n${item.title}: ${item.text}`; }
module.exports = { GAP, HEIGHT, MAX_ROWS, TOOL_WIDTHS, rowsNeeded, visibleCount, sessionKey, controlTitle, shortcutTitle };
