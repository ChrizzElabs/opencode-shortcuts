"use strict";

const { Plugin, Store, ComposerPill, Command, SettingsPage, Style, createKeyed } = require("@opencode/plugin/gui");
const { Schema } = require("effect");
const { createComponent: C, createSignal, createEffect, For } = require("solid-js");
const { template, insert, spread } = require("solid-js/web");
const { DEFAULTS, LIMITS, save, move, createRunner } = require("./shortcut-logic.cjs");
const { controlTitle, shortcutTitle, sessionKey, pillSelector, bilingualSelector } = require("./layout-logic.cjs");
const { createLayouts } = require("./layout-controller.cjs");
const { DEFAULT_GOAL, validateGoalText, createGoals } = require("./goal-controller.cjs");
const { languageFor, translate, displayError } = require("./language.cjs");

// Supported Style contribution plus user-approved own-toolbar geometry only.
// These data attributes were checked against the installed 2.2.5 renderer.
const dock = `[data-component="session-composer-dock"] > div > div:has(> [data-component="session-composer-lane"] ${pillSelector("Einstellungen")})`;
const lane = `${dock} > [data-component="session-composer-lane"]`;
const pills = `${lane} > [data-component="session-plugin-pills"]`;
const addButton = `${pills} > ${pillSelector("Hinzufügen")}`;
const settingsButton = `${pills} > ${pillSelector("Einstellungen")}`;
const goalButton = `${pills} > ${pillSelector("Ziel")}`;
const goalStatus = (text) => bilingualSelector("aria-label", "*=", (language) => translate(language, text));
const styles = `
${dock} > * { order: 0; }
${dock} > :last-child { order: 2; }
${lane} {
  position: static; inset: auto; order: 1; width: 100%; min-width: 0;
  display: flex; flex-direction: column; align-items: stretch; gap: 8px; padding: 0;
}
${pills} {
  order: 100 !important; position: relative; display: flex; flex-wrap: wrap; justify-content: flex-start;
  align-items: flex-start; align-content: flex-start; flex: 0 0 auto; height: auto;
  min-height: 30px; max-height: 66px; min-width: 0; width: 100%; max-width: 100%; align-self: flex-start;
  gap: 6px; overflow: clip; margin: 0 0 8px; padding: 0; box-sizing: border-box;
}
${pills} > * { flex: 0 0 auto; height: 30px; max-width: 100%; box-sizing: border-box; }
${pills} > [data-oc-shortcuts-native-goal] { display: none !important; }
${addButton}, ${settingsButton} {
  position: static; width: 30px; min-width: 30px; max-width: 30px; height: 30px;
  padding: 0; gap: 0; display: inline-flex; justify-content: center; align-items: center;
}
${settingsButton} > span:empty { display: none; }
/* Reserve the following Plus while flex lays out Ziel; the Plus cancels that
   reservation. They wrap as a pair without moving host-owned DOM nodes. */
${goalButton} { position: relative; margin-left: 8px; margin-right: 36px; min-width: 46px; justify-content: center; }
${goalButton} + ${pillSelector("Hinzufügen")} { margin-left: -36px; }
${goalButton}::before { content: ""; position: absolute; left: -6px; top: 5px; height: 18px; border-left: 1px solid var(--v2-border-base, #8886); }
${goalButton}${bilingualSelector("aria-label", "*=", (language) => `Status: ${translate(language, "aktiv")}`)} { background: #15713e !important; color: #ffffff !important; border: 1px solid #42c47d; }
${goalButton}${goalStatus("Umschalten läuft")} { opacity: .65; cursor: wait; }
.oc-shortcuts-goal-options { padding-bottom: 12px; border-bottom: 1px solid var(--v2-border-base, #8884); }
.oc-shortcuts .oc-shortcuts-check { display: flex; flex-direction: row; align-items: center; gap: 8px; }
.oc-shortcuts-goal-options details > summary { cursor: pointer; font-size: 12px; }
.oc-shortcuts-goal-options details > div { padding-top: 10px; }
.oc-shortcuts { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.oc-shortcuts-editor { gap: 10px; }
.oc-shortcuts-grid { display: grid; grid-template-columns: minmax(170px, 0.85fr) minmax(0, 1.4fr); gap: 16px; align-items: start; }
.oc-shortcuts-list { display: flex; flex-direction: column; gap: 10px; max-height: 52vh; overflow-y: auto; padding: 2px; }
.oc-shortcuts-card { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid var(--v2-border-base, #8884); border-radius: 10px; background: var(--v2-background-bg-layer-02, #8881); min-width: 0; }
.oc-shortcuts-card[data-selected="true"] { border-color: var(--v2-icon-icon-base, #888); }
.oc-shortcuts-row { display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
.oc-shortcuts p { margin: 0; font-size: 12px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.oc-shortcuts .oc-shortcuts-preview { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; opacity: .7; }
.oc-shortcuts label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 530; }
.oc-shortcuts textarea, .oc-shortcuts select { box-sizing: border-box; width: 100%; padding: 8px; border: 1px solid var(--v2-border-base, #8886); border-radius: 8px; background: var(--v2-background-bg-base, transparent); color: inherit; font: inherit; }
.oc-shortcuts textarea { height: 88px; min-height: 64px; max-height: 35vh; resize: vertical; font-weight: normal; }
.oc-shortcuts [role="alert"] { color: var(--v2-state-fg-danger, #dc6262); }
.oc-shortcuts textarea[aria-invalid="true"] { border-color: var(--v2-state-fg-danger, #dc6262); outline: 1px solid var(--v2-state-fg-danger, #dc6262); }
.oc-shortcuts-heading { font-size: 14px !important; font-weight: 600; }
@media (max-width: 640px) {
  .oc-shortcuts-grid { grid-template-columns: minmax(0, 1fr); }
  .oc-shortcuts-list { max-height: 22vh; }
}
`;

const boxTemplate = template('<div></div>');
const textTemplate = template('<p></p>');
const labelTemplate = template('<label></label>');
const areaTemplate = template('<textarea></textarea>');
const selectTemplate = template('<select><option value="send"></option><option value="insert"></option></select>');
const checkTemplate = template('<input type="checkbox">');
const detailsTemplate = template('<details></details>');
const summaryTemplate = template('<summary></summary>');

function Box(children, className = "oc-shortcuts", props = {}) {
  const node = boxTemplate();
  spread(node, { class: className, ...props });
  insert(node, children);
  return node;
}
function Text(children, className = "", props = {}) {
  const node = textTemplate();
  spread(node, { class: className, ...props });
  insert(node, children);
  return node;
}
function Label(title, field) {
  const node = labelTemplate();
  insert(node, [title, field]);
  return node;
}

function setup(ctx) {
  const language = () => languageFor(ctx.locale?.locale?.()
    || globalThis.document?.documentElement?.lang || globalThis.navigator?.language);
  const t = (text) => translate(language(), text);
  const label = (text) => () => t(text);
  let clickSequence = 0, logSequence = 0;
  const generation = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  // Metadata only. No IDs/names, prompt text, directories, errors or responses.
  const diagnostic = (event, fields = {}) => {
    try { console.info("[plugin] opencode-shortcuts diagnostic " + JSON.stringify({ generation, seq: ++logSequence, event, ...fields })); } catch {}
  };
  const targets = new Map();
  function targetToken(input) {
    const key = sessionKey(input);
    if (!key) return 0;
    if (!targets.has(key)) targets.set(key, targets.size + 1);
    return targets.get(key);
  }
  function click(control, input) {
    const attempt = ++clickSequence;
    diagnostic("click", { attempt, control, target: targetToken(input) }); return attempt;
  }
  function dialogBlocked(attempt) {
    if (!ctx.dialogs.active()) return false;
    diagnostic("blocked", { attempt, reason: "dialog_active" }); return true;
  }
  const ui = ctx.ui;
  const store = ctx.stores.shortcuts;
  const prefs = ctx.stores.goalOptions;
  const [layoutRevision, setLayoutRevision] = createSignal(0);
  const [goalRevision, setGoalRevision] = createSignal(0);
  const [navigationRevision, setNavigationRevision] = createSignal(0);
  const layouts = createLayouts({ getItems: () => store.value.items,
    defer: typeof requestAnimationFrame === "function" ? (fn) => requestAnimationFrame(fn) : queueMicrotask,
    onEvent: diagnostic,
    document: typeof document === "undefined" ? undefined : document,
    ResizeObserver: typeof ResizeObserver === "undefined" ? undefined : ResizeObserver,
    MutationObserver: typeof MutationObserver === "undefined" ? undefined : MutationObserver,
    onChange: () => setLayoutRevision((n) => n + 1),
    onMeasure: (report) => console.info("[plugin] opencode-shortcuts toolbar " + JSON.stringify(report)),
  });
  const goals = createGoals({ onChange: () => { setGoalRevision((n) => n + 1); layouts.refresh(); },
    onError: (error) => ctx.toast.show({ variant: "error", title: t("Ziel-Umschaltung nicht bestätigt"),
       description: `${displayError(t, error.message, "Zielzustand nicht lesbar.")} ${t("Keine automatische Wiederholung. Bitte den angezeigten Zustand prüfen.")}` }),
  });
  const currentTarget = () => ({ session: ctx.sessions?.current(), screen: ctx.screen?.current() });
  let targetKey, targetEpoch = 0;
  createEffect(() => { store.value.items.map((item) => `${item.id}:${item.title}:${item.text}`).join("|"); layouts.refresh(); });
  createEffect(() => { if (!prefs.value.enabled) goals.reset(); layouts.refresh(); });
  createEffect(() => { language(); layouts.refresh(); });
  const run = createRunner({
    onEvent: diagnostic,
    onBlocked(reason) {
      if (["cooldown", "confirmation_declined", "disposed"].includes(reason)) return;
      const inflight = reason === "inflight", resolved = reason === "resolved_during_confirmation";
       ctx.toast.show({ title: t(inflight ? "Versand läuft noch" : resolved ? "Vorheriger Versand inzwischen bestätigt" : "Chatbindung nicht mehr gültig"),
         description: t(inflight ? "Kein weiterer Versand ausgelöst. Nach spätestens 10 Sekunden wird der offene Versuch abgebrochen und sein Status angezeigt."
           : resolved ? "Keine zweite Nachricht gesendet." : "Keine Nachricht gesendet. Bitte die Taste im gewünschten Chat erneut anklicken.") });
    },
     onSlow() { ctx.toast.show({ title: t("Versand wartet auf OpenCode"),
       description: t("Seit 5 Sekunden keine Annahmebestätigung. Abbruch nach insgesamt 10 Sekunden; kein automatischer Neuversand.") }); },
     confirmUncertain: () => ctx.dialogs.confirm({ title: t("Vorheriger Versand unbestätigt"),
       description: t("Der vorherige Versuch wurde beendet, könnte im ursprünglichen Chat aber bereits angekommen sein. Prüfe dort den Verlauf. Möchtest du trotzdem eine neue Anweisung senden? Eine doppelte Übermittlung ist möglich."),
       confirm: t("Trotzdem senden"), cancel: t("Nicht senden") }),
    onError(error, sending, details) {
       const cancelled = t(details.reason === "deadline" ? "Nach 10 Sekunden abgebrochen."
         : details.reason === "navigation" ? "Wegen Chatwechsel abgebrochen." : "Versuch beendet.") + " ";
       ctx.toast.show({ variant: "error", title: t(sending ? "Versand nicht bestätigt" : details.uncertain ? "Einfügen nicht bestätigt" : "Einfügen nicht möglich"),
         description: sending ? details.uncertain
           ? cancelled + t("Keine automatische Wiederholung. Annahme im ursprünglichen Chat unklar; prüfe dort den Verlauf vor einem neuen Versand.")
           : t("Keine Nachricht gesendet. Bitte Chat und Serververbindung prüfen und erneut anklicken.")
           : details.uncertain ? cancelled + t("Einfügen im ursprünglichen Chat unbestätigt. Dort vor erneutem Klick prüfen; kein automatischer Neuversuch.")
             : displayError(t, error.message, "Bitte im gewünschten Chat erneut versuchen.") });
    },
  });
  createEffect(() => {
    const session = ctx.sessions?.current();
    const key = sessionKey({ session });
    if (key !== targetKey) { targetKey = key; targetEpoch++; setNavigationRevision(targetEpoch); }
    run.targetChanged(key);
    diagnostic("target_state", { targetEpoch, target: targetToken({ session }), available: !!key, pending: !!session?.pending,
      connected: !!session?.server?.connected, compatible: !!session?.server?.compatible,
      boundInsert: typeof ctx.screen?.current()?.composer?.transfer === "function" });
    // Probe the owned toolbar even if the host never invokes a pill's show.
    // No retries, global observers, or chat DOM reads.
    layouts.wake({ session });
  });
  ctx.add(Style, styles);

  function GoalOptions() {
    const [draft, setDraft] = createSignal(prefs.value.objective);
    const [error, setError] = createSignal("");
     const check = checkTemplate(), area = areaTemplate(), details = detailsTemplate(), summary = summaryTemplate();
     spread(check, { get "aria-label"() { return t("Ziel-Taste anzeigen"); }, get checked() { return prefs.value.enabled; }, onChange: (event) => {
      prefs.update((value) => { value.enabled = event.currentTarget.checked; }); layouts.refresh();
    } });
     spread(area, { maxLength: 4000, get value() { return draft(); },
       get "aria-label"() { return t("Auftrag für Ziel"); },
       get placeholder() { return t("Welches Projektziel soll verfolgt werden?"); },
      get "aria-invalid"() { return String(!!error()); },
      onInput: (event) => { setDraft(event.currentTarget.value); setError(""); } });
     insert(summary, label("Zielauftrag bearbeiten"));
     insert(details, [summary, Box([Label(label("Auftrag für einen neuen Zielstart"), area),
       Text(label("Gilt für neue Ziele. Ein pausiertes Ziel wird mit seinem vorhandenen Auftrag fortgesetzt. Goal kann zusätzlichen Modellverbrauch auslösen.")),
       Text(() => t(error()), "", { role: "alert" }),
       C(ui.Button, { get children() { return t("Zielauftrag speichern"); }, onClick: () => {
        try { const text = validateGoalText(draft()); prefs.update((value) => { value.objective = text; });
           setError(""); ctx.toast.show({ title: t("Zielauftrag gespeichert") });
        } catch (reason) { setError(reason.message); }
      } }),
    ])]);
     const checkLabel = labelTemplate(); spread(checkLabel, { class: "oc-shortcuts-check" }); insert(checkLabel, [check, label("Ziel-Taste anzeigen")]);
    return Box([checkLabel,
       Text(label("Blendet die feste Taste ein oder aus. Laufende Ziele werden dadurch nicht pausiert. Ausschalten über die Ziel-Taste pausiert weitere automatische Schritte; laufende Arbeit wird nicht abgebrochen.")),
      details,
    ], "oc-shortcuts oc-shortcuts-goal-options");
  }

  function Manager(props) {
    const initial = props.view === "manage" ? store.value.items[0] : undefined;
    const [editing, setEditing] = createSignal(initial ? { ...initial } : null);
    const [title, setTitle] = createSignal(initial?.title ?? "");
    const [text, setText] = createSignal(initial?.text ?? "");
    const [mode, setMode] = createSignal(initial?.mode ?? "send");
    const [error, setError] = createSignal("");
    const [fields, setFields] = createSignal({});
    const target = props.target ?? currentTarget();
    function clearError() { setError(""); setFields({}); }
    function overflow() { layoutRevision(); return layouts.overflow(target); }

    function select(item) {
      setEditing(item ? { ...item } : null);
      setTitle(item?.title ?? "");
      setText(item?.text ?? "");
      setMode(item?.mode ?? "send");
      clearError();
    }
    function commit() {
      try {
        const before = editing();
        const id = before?.id ?? crypto.randomUUID();
        const next = save(store.value.items, { title: title(), text: text(), mode: mode() }, id, before);
        layouts.check(target, next, before);
        store.update((draft) => { draft.items = next; });
        layouts.refresh();
        if (props.view === "add") props.close();
        else select(next.find((item) => item.id === id));
         ctx.toast.show({ title: t(before ? "Shortcut gespeichert" : "Shortcut hinzugefügt") });
      } catch (reason) { setError(reason.message); setFields(reason.fields ?? {}); }
    }
    function remove(item) {
      const snapshot = { ...item };
      const current = store.value.items.find((entry) => entry.id === snapshot.id);
      if (JSON.stringify(current) !== JSON.stringify(snapshot)) {
        setError("Der Shortcut wurde inzwischen geändert. Bitte erneut prüfen.");
        return;
      }
      store.update((draft) => { draft.items = draft.items.filter((entry) => entry.id !== snapshot.id); });
      layouts.refresh();
      if (editing()?.id === snapshot.id) select(null);
    }
    function reorder(item, direction) {
      try {
        const next = move(store.value.items, item.id, direction);
        layouts.check(target, next);
        store.update((draft) => { draft.items = next; });
        layouts.refresh();
        clearError();
      } catch (reason) { setError(reason.message); }
    }
     function Status() {
       return Text(() => Object.keys(fields()).length ? Object.values(fields()).map(t).join(" ") : t(error()),
         "", { role: "alert", "aria-live": "polite" });
     }
    function Editor() {
      const area = areaTemplate(), action = selectTemplate();
       spread(area, { maxLength: LIMITS.text, get value() { return text(); },
         get "aria-label"() { return t("Vollständige Anweisung"); },
         get placeholder() { return t("Welche vollständige Anweisung soll der Button geben?"); },
        get "aria-invalid"() { return String(!!fields().text); },
        onInput: (event) => { setText(event.currentTarget.value); clearError(); } });
       insert(action.firstChild, label("Direkt senden"));
       insert(action.lastChild, label("Nur einfügen"));
       spread(action, { get "aria-label"() { return t("Beim Anklicken"); },
         get value() { return mode(); }, onChange: (event) => setMode(event.currentTarget.value) });
      return Box([
         props.view === "add" ? null : Text(() => t(editing() ? "Bearbeiten" : "Neu"), "oc-shortcuts-heading"),
         Label("Name", C(ui.TextInput, { get label() { return t("Buttonname"); }, get value() { return title(); },
           get invalid() { return !!fields().title; },
           onInput: (value) => { setTitle(value); clearError(); },
           get placeholder() { return t("Leer = Kurzfassung der Beschreibung"); } })),
         Text(() => t(fields().title ?? ""), "", { role: "alert" }),
         Label(label("Anweisung"), area), Text(() => t(fields().text ?? ""), "", { role: "alert" }), Label(label("Aktion"), action),
      ], "oc-shortcuts oc-shortcuts-editor");
    }
    function List() {
      return Box([
        Box([Text("Buttons", "oc-shortcuts-heading"),
           C(ui.Button, { get children() { return t("+ Neu"); }, onClick: () => select(null) })], "oc-shortcuts-row"),
         Text(() => overflow() ? `${overflow()} ${t("weitere Buttons passen bei dieser Fensterbreite nicht in zwei Zeilen. Sie bleiben hier bearbeitbar.")}` : ""),
         () => store.value.items.length ? null : Text(label("Noch keine Buttons.")),
        C(For, { get each() { return store.value.items; }, children: (item, index) => {
          const card = Box([
            C(ui.Button, { get children() { return item.title; }, onClick: () => select(item) }),
            Text(() => item.text, "oc-shortcuts-preview"),
            Box([
               C(ui.IconButton, { icon: "arrow-left", variant: "ghost-muted",
                 get label() { return t("Nach links verschieben"); },
                 get disabled() { return index() === 0; }, onClick: () => reorder(item, -1),
               }),
               C(ui.IconButton, { icon: "arrow-right", variant: "ghost-muted",
                 get label() { return t("Nach rechts verschieben"); },
                 get disabled() { return index() === store.value.items.length - 1; },
                 onClick: () => reorder(item, 1),
               }),
               C(ui.IconButton, { icon: "trash", get label() { return t("Löschen"); }, variant: "ghost-muted", onClick: () => remove(item) }),
            ], "oc-shortcuts-row"),
          ], "oc-shortcuts-card");
          spread(card, { get "data-selected"() { return String(editing()?.id === item.id); } });
          return card;
        } }),
      ], "oc-shortcuts-list");
    }
    if (props.inline) return Box([
       Text(label("Schnellanweisungen"), "oc-shortcuts-heading"),
      C(GoalOptions, {}),
      Box([C(List, {}), C(Editor, {})], "oc-shortcuts oc-shortcuts-grid"),
      C(Status, {}),
      Box([C(ui.Button, { variant: "contrast",
         get children() { return t(editing() ? "Speichern" : "Hinzufügen"); }, onClick: commit,
      })], "oc-shortcuts-row"),
    ]);
    return C(ui.Dialog, {
       get title() { return t(props.view === "add" ? "Neuer Button" : "Schnellanweisungen"); },
      size: props.view === "add" ? "large" : "x-large",
      get footer() { return Box([C(Status, {}), Box([
         C(ui.Button, { get children() { return t(props.view === "add" ? "Abbrechen" : "Schließen"); }, onClick: props.close }),
         C(ui.Button, { variant: "contrast", get children() { return t(editing() ? "Speichern" : "Hinzufügen"); }, onClick: commit }),
      ], "oc-shortcuts-row")]); },
      get children() { return props.view === "add" ? C(Editor, {})
        : Box([C(GoalOptions, {}), Box([C(List, {}), C(Editor, {})], "oc-shortcuts oc-shortcuts-grid")]); },
    });
  }
  function openManager(view = "manage", target = currentTarget()) {
    const attempt = click(view === "add" ? "add" : "settings", target);
    if (dialogBlocked(attempt)) return;
    diagnostic("dialog_open", { attempt });
    ctx.dialogs.open((dialog) => C(Manager, { view, target, close: dialog.close }));
  }

  createKeyed(() => store.value.items.map((item) => item.id).join(","), () => {
    store.value.items.forEach((item, index) => {
      ctx.add(ComposerPill, { id: `shortcut-${item.id}`, order: 100 + index,
        show(input) {
          const current = store.value.items.find((entry) => entry.id === item.id);
          if (!current) return undefined;
          const shownKey = sessionKey(input), shownEpoch = navigationRevision();
          layouts.wake(input);
           return { label: current.title, title: shortcutTitle(current, sessionKey(input), language()), run() {
            const attempt = click("shortcut", input);
            if (dialogBlocked(attempt)) return;
            // Resolve by stable ID at click time; a rendered view can outlive an edit.
            const latest = store.value.items.find((entry) => entry.id === item.id);
            if (!latest) { diagnostic("blocked", { attempt, reason: "removed_shortcut" }); return; }
            const inserting = latest.mode === "insert", client = input.session?.server?.client;
            // Only ctx.screen carries the plugin-lifetime-bound native transfer;
            // the raw ComposerPill screen intentionally has no write authority.
            const screen = inserting ? ctx.screen?.current() : input.screen;
            const bound = () => {
              const current = ctx.sessions?.current();
              return shownEpoch === targetEpoch && shownKey === sessionKey(input)
                && shownKey === sessionKey({ session: current })
                && current?.server?.client === client
                && (inserting ? ctx.screen?.current() === screen : true);
            };
            const target = { session: input.session, screen, bound };
            return run({ ...latest }, target, attempt);
          } };
        },
      });
    });
  });
  ctx.add(ComposerPill, { id: "goal", order: 99999, show(input) {
    if (!prefs.value.enabled) return undefined;
    goalRevision();
    const state = goals.view(input);
    layouts.wake(input);
     return { label: t("Ziel"), tone: state.active ? "success" : undefined,
       title: `${controlTitle("Ziel", sessionKey(input), language())}\nStatus: ${t(state.state)}${state.busy ? `\n${t("Umschalten läuft")}` : ""}\n${displayError(t, state.detail, "Zielzustand nicht lesbar.")}`,
      run() {
        const attempt = click("goal", input);
        if (dialogBlocked(attempt)) return;
        diagnostic("goal_toggle_start", { attempt });
        return Promise.resolve(goals.toggle({ session: input.session }, prefs.value.objective))
          .then((accepted) => diagnostic("goal_toggle_end", { attempt, accepted: accepted === true }),
            () => diagnostic("goal_toggle_failed", { attempt }));
      },
    };
  } });
  ctx.add(ComposerPill, { id: "add", order: 100000,
     show: (input) => { layouts.wake(input); return { label: "+", title: controlTitle("Hinzufügen", sessionKey(input), language()), run: () => openManager("add", { session: input.session, screen: input.screen }) }; } });
  ctx.add(ComposerPill, { id: "settings", order: 100001,
     show: (input) => { layouts.wake(input); return { label: "", icon: "settings-gear", title: controlTitle("Einstellungen", sessionKey(input), language()), run: () => openManager("manage", { session: input.session, screen: input.screen }) }; } });
   ctx.add(Command, { id: "manage", get title() { return t("Schnellanweisungen verwalten"); },
     get group() { return t("Schnellanweisungen"); }, run: () => openManager() });
  // 2.2.5 does not expose the SettingsLayout/Section/Row shown in newer docs.
   ctx.add(SettingsPage, { id: "quick-instructions", get title() { return t("Schnellanweisungen"); }, icon: "prompt",
    render: () => C(Manager, { view: "manage", inline: true }) });
   console.info("[plugin] opencode-shortcuts 1.1.0 ready");
  diagnostic("setup");
  return () => { diagnostic("cleanup"); run.dispose(); goals.dispose(); layouts.dispose(); };
}

module.exports.default = Plugin.define({
  stores: { shortcuts: Store.global(Schema.Struct({ items: Schema.Array(Schema.Struct({
    id: Schema.String, title: Schema.String, text: Schema.String, mode: Schema.Literal("send", "insert"),
  })) }), { items: DEFAULTS.map((item) => ({ ...item })) }),
    goalOptions: Store.global(Schema.Struct({ enabled: Schema.Boolean, objective: Schema.String }), { enabled: true, objective: DEFAULT_GOAL }),
  },
  setup,
});
