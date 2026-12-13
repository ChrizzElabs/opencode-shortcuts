'use strict';
const modules={"gui-source.cjs":(module,exports,load)=>{
"use strict";

const { Plugin, Store, ComposerPill, Command, SettingsPage, Style, createKeyed } = require("@opencode/plugin/gui");
const { Schema } = require("effect");
const { createComponent: C, createSignal, createEffect, For } = require("solid-js");
const { template, insert, spread } = require("solid-js/web");
const { DEFAULTS, LIMITS, save, move, createRunner } = load("shortcut-logic.cjs");
const { controlTitle, shortcutTitle, sessionKey, pillSelector, bilingualSelector } = load("layout-logic.cjs");
const { createLayouts } = load("layout-controller.cjs");
const { DEFAULT_GOAL, validateGoalText, createGoals } = load("goal-controller.cjs");
const { languageFor, translate, displayError } = load("language.cjs");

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

},
"language.cjs":(module,exports,load)=>{
"use strict";

const english = Object.freeze({
  "Schnellanweisungen": "Quick Instructions",
  "Schnellanweisungen verwalten": "Manage Quick Instructions",
  "Einstellungen": "Settings",
  "Hinzufügen": "Add",
  "Ziel": "Goal",
  "Umschalten läuft": "Changing goal status",
  "aktiv": "active",
  "pausiert": "paused",
  "erreicht": "complete",
  "aus": "off",
  "nicht verfügbar": "unavailable",
  "unbekannt": "unknown",
  "wird geladen": "loading",
  "Ziel-Umschaltung nicht bestätigt": "Goal change not confirmed",
  "Keine automatische Wiederholung. Bitte den angezeigten Zustand prüfen.": "No automatic retry. Check the displayed status.",
  "Versand läuft noch": "Send still in progress",
  "Vorheriger Versand inzwischen bestätigt": "Previous send has now been confirmed",
  "Chatbindung nicht mehr gültig": "Chat is no longer available for this action",
  "Kein weiterer Versand ausgelöst. Nach spätestens 10 Sekunden wird der offene Versuch abgebrochen und sein Status angezeigt.": "No additional message was sent. The pending attempt will be stopped after 10 seconds at most and its status will be shown.",
  "Keine zweite Nachricht gesendet.": "No second message was sent.",
  "Keine Nachricht gesendet. Bitte die Taste im gewünschten Chat erneut anklicken.": "No message was sent. Click the button again in the intended chat.",
  "Versand wartet auf OpenCode": "Waiting for OpenCode to confirm the send",
  "Seit 5 Sekunden keine Annahmebestätigung. Abbruch nach insgesamt 10 Sekunden; kein automatischer Neuversand.": "No confirmation for 5 seconds. The attempt stops after 10 seconds in total and will not be retried automatically.",
  "Vorheriger Versand unbestätigt": "Previous send not confirmed",
  "Der vorherige Versuch wurde beendet, könnte im ursprünglichen Chat aber bereits angekommen sein. Prüfe dort den Verlauf. Möchtest du trotzdem eine neue Anweisung senden? Eine doppelte Übermittlung ist möglich.": "The previous attempt ended, but the message may already be in the original chat. Check its history. Send a new instruction anyway? This could send a duplicate.",
  "Trotzdem senden": "Send anyway",
  "Nicht senden": "Do not send",
  "Nach 10 Sekunden abgebrochen.": "Stopped after 10 seconds.",
  "Wegen Chatwechsel abgebrochen.": "Stopped because the chat changed.",
  "Versuch beendet.": "Attempt ended.",
  "Versand nicht bestätigt": "Send not confirmed",
  "Einfügen nicht bestätigt": "Insertion not confirmed",
  "Einfügen nicht möglich": "Could not insert",
  "Keine automatische Wiederholung. Annahme im ursprünglichen Chat unklar; prüfe dort den Verlauf vor einem neuen Versand.": "No automatic retry. The original chat may have received the message. Check its history before sending again.",
  "Keine Nachricht gesendet. Bitte Chat und Serververbindung prüfen und erneut anklicken.": "No message was sent. Check the chat and server connection before clicking again.",
  "Einfügen im ursprünglichen Chat unbestätigt. Dort vor erneutem Klick prüfen; kein automatischer Neuversuch.": "Insertion in the original chat was not confirmed. Check it before trying again. There is no automatic retry.",
  "Bitte im gewünschten Chat erneut versuchen.": "Try again in the intended chat.",
  "Vollständige Anweisung": "Full instruction",
  "Welche vollständige Anweisung soll der Button geben?": "Enter the full instruction for this button.",
  "Beim Anklicken": "On click",
  "Direkt senden": "Send immediately",
  "Nur einfügen": "Insert only",
  "Ziel-Taste anzeigen": "Show Goal button",
  "Auftrag für Ziel": "Goal instruction",
  "Welches Projektziel soll verfolgt werden?": "What goal should OpenCode work toward?",
  "Zielauftrag bearbeiten": "Edit goal instruction",
  "Auftrag für einen neuen Zielstart": "Instruction for a new goal",
  "Gilt für neue Ziele. Ein pausiertes Ziel wird mit seinem vorhandenen Auftrag fortgesetzt. Goal kann zusätzlichen Modellverbrauch auslösen.": "Applies to new goals. Resuming a paused goal keeps its existing instruction. Goal mode may increase model usage.",
  "Zielauftrag speichern": "Save goal instruction",
  "Zielauftrag gespeichert": "Goal instruction saved",
  "Blendet die feste Taste ein oder aus. Laufende Ziele werden dadurch nicht pausiert. Ausschalten über die Ziel-Taste pausiert weitere automatische Schritte; laufende Arbeit wird nicht abgebrochen.": "Shows or hides the Goal button without pausing active goals. Turning a goal off with the Goal button pauses future automatic steps; work already running continues.",
  "Shortcut gespeichert": "Shortcut saved",
  "Shortcut hinzugefügt": "Shortcut added",
  "Der Shortcut wurde inzwischen geändert. Bitte erneut prüfen.": "This shortcut has changed. Check it again before continuing.",
  "Bearbeiten": "Edit",
  "Neu": "New",
  "Buttonname": "Button name",
  "Leer = Kurzfassung der Beschreibung": "Leave blank to use a short version of the instruction",
  "Anweisung": "Instruction",
  "Aktion": "Action",
  "+ Neu": "+ New",
  "weitere Buttons passen bei dieser Fensterbreite nicht in zwei Zeilen. Sie bleiben hier bearbeitbar.": "more buttons do not fit in two rows at this window width. You can still edit them here.",
  "Noch keine Buttons.": "No buttons yet.",
  "Nach links verschieben": "Move left",
  "Nach rechts verschieben": "Move right",
  "Löschen": "Delete",
  "Speichern": "Save",
  "Neuer Button": "New button",
  "Abbrechen": "Cancel",
  "Schließen": "Close",
  "Bitte eine Beschreibung eingeben.": "Enter a full instruction.",
  "Die Beschreibung darf höchstens 20.000 Zeichen enthalten.": "The instruction must be at most 20,000 characters.",
  "Der Name darf höchstens 40 Zeichen enthalten.": "The name must be at most 40 characters.",
  "Bitte die markierten Felder prüfen.": "Check the highlighted fields.",
  "Unbekannte Shortcut-Aktion.": "Unknown shortcut action.",
  "Dieser Shortcut wurde inzwischen geändert. Bitte erneut öffnen.": "This shortcut has changed. Open it again.",
  "Diese Shortcut-Kennung ist schon vergeben.": "This shortcut ID is already in use.",
  "Dieser Chat wird noch angelegt. Bitte kurz warten.": "This chat is still being created. Wait a moment.",
  "Der geladene OpenCode-Host bietet kein sicher gebundenes Einfügen. Kein Text eingefügt.": "This version of OpenCode does not support session-bound insertion. No text was inserted.",
  "Einfügen vor Übergabe abgebrochen.": "Insertion stopped before handoff.",
  "Einfügen abgebrochen; Ergebnis im ursprünglichen Chat unbestätigt.": "Insertion stopped; the result in the original chat was not confirmed.",
  "OpenCode hat das Einfügen nicht angewendet. Bitte im gewünschten Chat erneut anklicken.": "OpenCode did not insert the text. Click again in the intended chat.",
  "Die Shortcut-Leiste ist nicht mehr verfügbar. Bitte erneut öffnen.": "The shortcut toolbar is no longer available. Open it again.",
  "Die Leistenbreite ist noch nicht verfügbar. Bitte den Chat anzeigen und erneut versuchen.": "The toolbar width is not available yet. Open the chat and try again.",
  "Die Buttonbreite konnte nicht ermittelt werden.": "Could not measure the button width.",
  "Die Buttonbreite ist noch nicht verfügbar.": "The button width is not available yet.",
  "Kein Platz in zwei Zeilen. Bitte einen Namen kürzen oder einen Shortcut löschen.": "There is no room in two rows. Shorten a name or delete a shortcut.",
  "Die Zweizeilengrenze kann hier noch nicht gemessen werden. Bitte einen Chat anzeigen und Plus oder Zahnrad an seiner Leiste verwenden.": "The two-row limit cannot be measured here yet. Open a chat and use its toolbar’s plus or settings button.",
  "Der Server hat einen unbekannten Zielzustand geliefert.": "The server returned an unknown goal status.",
  "Bitte einen Zielauftrag eingeben.": "Enter a goal instruction.",
  "Der Zielauftrag darf höchstens 4.000 Zeichen enthalten.": "The goal instruction must be at most 4,000 characters.",
  "Bitte einen Zielauftrag statt eines Steuerbefehls eingeben.": "Enter a goal instruction instead of a control command.",
  "Die Zielverbindung wurde inzwischen geändert. Bitte erneut prüfen.": "The goal connection has changed. Check it again.",
  "Der aktuelle Zielzustand ist nicht sicher lesbar.": "The current goal status could not be verified.",
  "Keine verbundene, kompatible Zielsitzung.": "No connected, compatible goal session.",
  "Klick: automatische Ziel-Fortsetzung pausieren. Laufende Arbeit wird nicht abgebrochen.": "Click to pause automatic goal continuation. Work already running will continue.",
  "Klick: das vorhandene Ziel ausdrücklich fortsetzen.": "Click to resume the existing goal.",
  "Klick: den hinterlegten Projektzielauftrag nativ starten. Kann weiteren Modellverbrauch auslösen.": "Click to start the saved goal using OpenCode’s Goal mode. This may increase model usage.",
  "Der native Zielmodus ist für diesen Chat nicht verfügbar.": "Native Goal mode is unavailable in this chat.",
  "Der Zielzustand hat sich inzwischen geändert. Bitte die aktuelle Anzeige prüfen.": "The goal status has changed. Check the current display.",
  "Zielzustand nicht lesbar.": "Could not read the goal status.",
});

function languageFor(tag) {
  return /^de(?:[-_]|$)/i.test(tag ?? "") ? "de" : "en";
}

function translate(language, text) {
  return language === "en" && Object.hasOwn(english, text) ? english[text] : text;
}

function displayError(t, message, fallback) {
  return Object.hasOwn(english, message) ? t(message) : t(fallback);
}

module.exports = { languageFor, translate, displayError };

},
"shortcut-logic.cjs":(module,exports,load)=>{
"use strict";

const LIMITS = Object.freeze({ title: 40, text: 20000 });
const DEFAULTS = Object.freeze([
  Object.freeze({ id: "umsetzen", title: "Umsetzen", text: "Setz es um, was du gerade geplant hast.", mode: "send" }),
]);

function summaryTitle(text) {
  const chars = Array.from(text.trim().replace(/\s+/g, " "));
  return chars.length > 20 ? chars.slice(0, 20).join("") + "..." : chars.join("");
}

function validate(input) {
  let title = typeof input.title === "string" ? input.title.trim() : "";
  const text = typeof input.text === "string" ? input.text : "";
  const fields = {};
  if (!text.trim()) fields.text = "Bitte eine Beschreibung eingeben.";
  else if (text.length > LIMITS.text) fields.text = "Die Beschreibung darf höchstens 20.000 Zeichen enthalten.";
  if (Array.from(title).length > LIMITS.title) fields.title = "Der Name darf höchstens 40 Zeichen enthalten.";
  if (Object.keys(fields).length) {
    const error = Error(Object.values(fields).join(" "));
    error.fields = fields;
    throw error;
  }
  if (!title) title = summaryTitle(text);
  if (!["send", "insert"].includes(input.mode)) throw Error("Unbekannte Shortcut-Aktion.");
  return { title, text, mode: input.mode };
}

function save(items, input, id, expected) {
  const value = validate(input);
  const index = items.findIndex((item) => item.id === id);
  if (expected && (index < 0 || JSON.stringify(items[index]) !== JSON.stringify(expected))) {
    throw Error("Dieser Shortcut wurde inzwischen geändert. Bitte erneut öffnen.");
  }
  if (!expected && index >= 0) throw Error("Diese Shortcut-Kennung ist schon vergeben.");
  const next = items.map((item) => ({ ...item }));
  if (index < 0) next.push({ id, ...value });
  else next[index] = { id, ...value };
  return next;
}

function move(items, id, direction) {
  const next = [...items];
  const from = next.findIndex((item) => item.id === id);
  const to = from + direction;
  if (from >= 0 && to >= 0 && to < next.length && [-1, 1].includes(direction)) {
    [next[from], next[to]] = [next[to], next[from]];
  }
  return next;
}

// No retries and no background work. A rejected request may already have arrived:
// the caller must make that uncertainty visible rather than resend automatically.
function createRunner({ now = Date.now, onError = () => {}, onEvent = () => {}, onBlocked = () => {}, onSlow = () => {},
  confirmUncertain, deadlineMs = 10000, newMessageID = () => `msg_${globalThis.crypto.randomUUID().replaceAll("-", "")}`,
  setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  const locked = new Map();
  const accepted = new Map();
  const uncertain = new Map();
  let sequence = 0, disposed = false;
  const safely = (fn, ...args) => { try { fn(...args); } catch { /* Diagnostics must never change delivery. */ } };
  const cancelled = Symbol("cancelled");
  async function run(item, input = {}, click) {
    // SessionRef/ServerRef can be reactive getters. Never read them again after
    // an await, and never fetch the then-current chat as a replacement target.
    const session = input.session, server = session?.server;
    const sessionID = session?.id, serverID = server?.id, pending = session?.pending;
    const connected = server?.connected, compatible = server?.compatible;
    const client = item?.mode === "send" ? server?.client : undefined;
    const nativeSession = client?.session, prompt = nativeSession?.prompt;
    const composer = input.screen?.composer;
    const transfer = composer?.transfer;
    const bound = () => { try { return !disposed && (typeof input.bound !== "function" || input.bound()); } catch { return false; } };
    const attempt = click ?? ++sequence, started = now();
    const mode = item?.mode === "send" ? "send" : item?.mode === "insert" ? "insert" : "invalid";
    const emit = (event, details = {}) => safely(onEvent, event, { attempt, mode, ms: Math.max(0, now() - started), ...details });
    const block = (reason, details = {}) => { emit("blocked", { reason, ...details }); safely(onBlocked, reason); return false; };
    emit("run");
    if (disposed) return block("disposed");
    if (!sessionID || !serverID) return block("missing_target");
    if (!bound()) return block("target_changed");
    const key = `${serverID}:${sessionID}`;
    if (locked.has(key)) return block("inflight", { waitingMs: Math.max(0, now() - locked.get(key).started) });
    if (now() - (accepted.get(key) ?? -Infinity) < 800) return block("cooldown");
    const own = { started, state: "active" };
    locked.set(key, own);
    let timer, deadline, stage = "pending_session", dispatched = false, insertionStarted = false;
    const controller = new AbortController();
    const stop = new Promise(resolve => {
      own.cancel = reason => {
        if (own.state !== "active") return;
        own.state = "cancelled"; own.reason = reason;
        if (dispatched) uncertain.set(key, own);
        emit(mode === "send" ? "dispatch_cancelled" : "insert_cancelled", { reason, uncertain: dispatched || insertionStarted });
        controller.abort();
        resolve(cancelled);
      };
    });
    try {
      if (pending) throw Error("Dieser Chat wird noch angelegt. Bitte kurz warten.");
      stage = "validation";
      const value = validate(item);
      if (value.mode === "insert") {
        stage = "composer";
        if (typeof transfer !== "function") throw Error("Der geladene OpenCode-Host bietet kein sicher gebundenes Einfügen. Kein Text eingefügt.");
        if (!bound()) return block("target_changed");
        emit("insert_start");
        deadline = setTimer(() => own.cancel("deadline"), deadlineMs);
        if (own.state === "cancelled") throw Error("Einfügen vor Übergabe abgebrochen.");
        insertionStarted = true;
        const work = Promise.resolve(transfer.call(composer, { text: value.text, submit: false,
          signal: controller.signal, bound }));
        const receipt = await Promise.race([work.then(result => {
          if (own.state === "cancelled") emit(result?.insertion === "applied" ? "insert_late_applied" : "insert_late_refused");
          return result;
        }, error => { if (own.state === "cancelled") emit("insert_late_failed"); throw error; }), stop]);
        if (receipt === cancelled) throw Error("Einfügen abgebrochen; Ergebnis im ursprünglichen Chat unbestätigt.");
        insertionStarted = false;
        if (receipt?.insertion !== "applied") {
          emit("insert_refused");
          throw Error("OpenCode hat das Einfügen nicht angewendet. Bitte im gewünschten Chat erneut anklicken.");
        }
        own.state = "settled";
        // A focus failure must not turn an acknowledged insertion into failure.
        if (bound()) safely(() => composer.focus());
        emit("inserted");
      } else {
        const previous = uncertain.get(key);
        if (previous) {
          if (typeof confirmUncertain !== "function") return block("uncertain");
          emit("uncertain_confirmation");
          const confirmation = await Promise.race([Promise.resolve(confirmUncertain()), stop]);
          if (confirmation === cancelled) return block(disposed ? "disposed" : "target_changed");
          if (confirmation !== true) return block("confirmation_declined");
          if (!bound()) return block("target_changed");
          // A late native receipt while the dialog was open is not permission
          // to duplicate that now-confirmed message.
          if (uncertain.get(key) !== previous) return block("resolved_during_confirmation");
          emit("uncertain_confirmed");
        }
        stage = "connection";
        if (!connected || !compatible || typeof prompt !== "function") {
          throw Error("Der Server dieses Chats ist nicht verbunden oder nicht kompatibel.");
        }
        // Explicit click, normal user message, existing session agent/model. Draft,
        // mentions and attachments are deliberately NOT read, cleared or sent.
        stage = "dispatch";
        if (!bound()) return block("target_changed");
        const messageID = newMessageID();
        emit("dispatch_start");
        timer = setTimer(() => { emit("dispatch_waiting"); safely(onSlow); }, 5000);
        deadline = setTimer(() => own.cancel("deadline"), deadlineMs);
        if (own.state === "cancelled") throw Error("Versand vor Übergabe abgebrochen.");
        // Permission for a new click is not evidence that the old one arrived.
        // Preserve old ambiguity if any pre-dispatch check above fails.
        if (previous && uncertain.get(key) === previous) uncertain.delete(key);
        dispatched = true;
        const request = Promise.resolve(prompt.call(nativeSession, {
          id: messageID,
          sessionID,
          text: value.text,
          delivery: "steer",
          resume: true,
        }, { signal: controller.signal }));
        // Observe late settlements even if the host ignores abort. No retries,
        // late focus/insertion, or unhandled rejection after cancellation.
        const receipt = request.then(result => {
          if ((result?.id && result.id !== messageID) || (result?.sessionID && result.sessionID !== sessionID)) {
            throw Error("Annahmebestätigung passt nicht zum ursprünglichen Versand.");
          }
          if (own.state === "cancelled") {
            emit("dispatch_late_accepted");
            if (uncertain.get(key) === own) uncertain.delete(key);
            accepted.set(key, now());
          }
          return result;
        }, error => {
          if (own.state === "cancelled") emit("dispatch_late_failed", { uncertain: true });
          throw error;
        });
        const result = await Promise.race([receipt, stop]);
        if (result === cancelled) throw Error("Versand abgebrochen; Annahme im ursprünglichen Chat unklar.");
        own.state = "settled";
        emit("dispatch_accepted");
      }
      accepted.set(key, now());
      return true;
    } catch (error) {
      // Never serialize error messages/stacks: transport errors may echo bodies.
      emit("failed", { stage, uncertain: dispatched || insertionStarted });
      if (dispatched && own.state !== "cancelled") uncertain.set(key, own);
      safely(onError, error, mode === "send", { uncertain: dispatched || insertionStarted, reason: own.reason, stage });
      return false;
    } finally {
      if (timer !== undefined) clearTimer(timer);
      if (deadline !== undefined) clearTimer(deadline);
      if (locked.get(key) === own) locked.delete(key);
      emit("released");
    }
  }
  run.targetChanged = key => { for (const [target, own] of locked) if (target !== key) own.cancel("navigation"); };
  run.dispose = () => { disposed = true; for (const own of locked.values()) own.cancel("disposed"); };
  return run;
}

module.exports = { LIMITS, DEFAULTS, summaryTitle, validate, save, move, createRunner };

},
"layout-logic.cjs":(module,exports,load)=>{
"use strict";
const { translate } = load("language.cjs");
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
function controlPrefix(kind, language) {
  const head = `${translate(language, "Schnellanweisungen")}: ${translate(language, kind)}`;
  return head + (kind === "Button" ? " " : " · ");
}
function controlTitle(kind, key, language = "de") { return controlPrefix(kind, language) + key; }
function shortcutTitle(item, key, language = "de") {
  return `${controlPrefix("Button", language)}${encodeURIComponent(item.id)} · ${key}\n${item.title}: ${item.text}`;
}
function bilingualSelector(attribute, operator, value) {
  const selectors = ["de", "en"].map((language) => `[${attribute}${operator}${JSON.stringify(value(language))}]`);
  return `:is(${selectors.join(",")})`;
}
function pillSelector(kind) {
  return bilingualSelector("aria-label", "^=", (language) => controlPrefix(kind, language));
}
function titleKey(title, kind) {
  for (const language of ["de", "en"]) {
    const prefix = controlPrefix(kind, language);
    if (title?.startsWith(prefix)) return title.slice(prefix.length);
  }
}
module.exports = { GAP, HEIGHT, MAX_ROWS, TOOL_WIDTHS, rowsNeeded, visibleCount, sessionKey,
  controlTitle, shortcutTitle, bilingualSelector, pillSelector, titleKey };

},
"layout-controller.cjs":(module,exports,load)=>{
"use strict";
const { TOOL_WIDTHS, MAX_ROWS, rowsNeeded, visibleCount, sessionKey,
  shortcutTitle, pillSelector, titleKey } = load("layout-logic.cjs");
const { createNativeGoalFilter } = load("native-goal-ui.cjs");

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

},
"goal-controller.cjs":(module,exports,load)=>{
"use strict";

// Only native Goal commands. No prompts, retries, timers, execution loops, or
// persisted Goal flags: the server owns the truth for each server/session.
const DEFAULT_GOAL = "Erreiche das in diesem Chat vereinbarte Ziel. Prüfe das Ergebnis und melde offene Hindernisse.";

// Rpc.define in the installed 2.2.5 SDK returns this portable definition
// unchanged. JSON Schemas avoid importing private @opencode/schema/goal code.
const stateSchema = { anyOf: [{ type: "null" }, { type: "object",
  properties: { id: { type: "string" }, objective: { type: "string" },
    status: { type: "string", enum: ["active", "paused", "complete"] }, updatedAt: { type: "number" } },
  required: ["id", "objective", "status", "updatedAt"], additionalProperties: true }] };
const GOAL_RPC = { id: "opencode.goal", methods: { get: {
  input: { type: "object", properties: { sessionID: { type: "string" } }, required: ["sessionID"], additionalProperties: false },
  output: stateSchema,
} }, events: { changed: { schema: { type: "object", properties: {
  sessionID: { type: "string" }, goal: stateSchema,
}, required: ["sessionID", "goal"], additionalProperties: true } } } };

function checkedGoal(value) {
  if (value === null) return null;
  if (!value || typeof value.id !== "string" || typeof value.objective !== "string"
    || !["active", "paused", "complete"].includes(value.status) || !Number.isFinite(value.updatedAt)) {
    throw Error("Der Server hat einen unbekannten Zielzustand geliefert.");
  }
  return { ...value };
}

function validateGoalText(text) {
  if (typeof text !== "string" || !text.trim()) throw Error("Bitte einen Zielauftrag eingeben.");
  const trimmed = text.trim();
  if (trimmed.length > 4000) throw Error("Der Zielauftrag darf höchstens 4.000 Zeichen enthalten.");
  if (["pause", "resume", "clear"].includes(trimmed.toLowerCase().replace(/^["'“‘]|["'”’]$/g, "").trim())) {
    throw Error("Bitte einen Zielauftrag statt eines Steuerbefehls eingeben.");
  }
  return trimmed;
}

function createGoals({ onChange = () => {}, onError = () => {} } = {}) {
  const entries = new Map();
  let stopped = false;
  function notify(entry) { if (!stopped && !entry.disposed) onChange(); }
  function release(entry) {
    if (!entry || entry.disposed) return;
    entry.disposed = true;
    entry.abort.abort();
    entry.unsubscribe?.();
    if (entries.get(entry.key) === entry) entries.delete(entry.key);
  }
  function valid(entry) { return !stopped && !entry.disposed && entries.get(entry.key) === entry; }
  function apply(entry, value) {
    const next = checkedGoal(value);
    if (next && entry.goal && next.updatedAt < entry.goal.updatedAt) return;
    entry.goal = next;
    entry.known = true;
    entry.error = "";
    notify(entry);
  }
  async function read(entry) {
    const revision = entry.revision;
    const value = await entry.rpc.get({ sessionID: entry.id }, {
      location: { directory: entry.directory }, signal: entry.abort.signal,
    });
    if (!valid(entry)) throw Error("Die Zielverbindung wurde inzwischen geändert. Bitte erneut prüfen.");
    // An event after the request started is newer than its snapshot, including
    // a clear (null) event that cannot be compared via updatedAt.
    if (revision === entry.revision) apply(entry, value);
    if (!entry.known) throw Error("Der aktuelle Zielzustand ist nicht sicher lesbar.");
    return entry.goal;
  }
  function ensure(input) {
    const session = input?.session;
    if (stopped || !session?.id || !session.server?.id) return undefined;
    const server = session.server, key = `${server.id}:${session.id}`;
    let entry = entries.get(key);
    if (entry && (entry.client !== server.client || entry.directory !== session.directory
      || !server.connected || !server.compatible || session.pending)) { release(entry); entry = undefined; }
    if (entry) return entry;
    if (!server.connected || !server.compatible || session.pending) return undefined;
    if (typeof server.client?.rpc !== "function" || typeof server.client?.session?.command !== "function") return undefined;
    entry = { key, id: session.id, directory: session.directory, client: server.client,
      abort: new AbortController(), known: false, goal: null, busy: false, error: "", revision: 0, disposed: false };
    entries.set(key, entry);
    try {
      entry.rpc = entry.client.rpc(GOAL_RPC);
      entry.unsubscribe = entry.rpc.events.on("changed", (event) => {
        if (!valid(entry) || event.data?.sessionID !== entry.id) return;
        if (event.location?.directory && event.location.directory !== entry.directory) return;
        try { entry.revision++; apply(entry, event.data.goal); }
        catch (error) { entry.known = false; entry.error = error.message; notify(entry); }
      }, { signal: entry.abort.signal });
      entry.ready = read(entry).catch((error) => {
        if (valid(entry)) { entry.known = false; entry.error = error.message; notify(entry); }
      });
    } catch (error) { entry.error = error.message; entry.ready = Promise.resolve(); }
    return entry;
  }
  return {
    view(input) {
      const entry = ensure(input);
      if (!entry) return { state: "nicht verfügbar", active: false, busy: false, detail: "Keine verbundene, kompatible Zielsitzung." };
      const state = !entry.known ? (entry.error ? "unbekannt" : "wird geladen")
        : ({ active: "aktiv", paused: "pausiert", complete: "erreicht" }[entry.goal?.status] ?? "aus");
      return { state, active: entry.known && entry.goal?.status === "active", busy: entry.busy,
        detail: entry.error || (entry.goal?.status === "active" ? "Klick: automatische Ziel-Fortsetzung pausieren. Laufende Arbeit wird nicht abgebrochen."
          : entry.goal?.status === "paused" ? "Klick: das vorhandene Ziel ausdrücklich fortsetzen."
            : "Klick: den hinterlegten Projektzielauftrag nativ starten. Kann weiteren Modellverbrauch auslösen.") };
    },
    async toggle(input, objective) {
      // Never look up ctx.sessions.current after awaiting: this click is pinned.
      const entry = ensure(input);
      if (!entry) { onError(Error("Der native Zielmodus ist für diesen Chat nicht verfügbar.")); return false; }
      if (entry.busy) return false;
      entry.busy = true; notify(entry);
      try {
        await entry.ready;
        if (!valid(entry)) return false;
        const goal = await read(entry);
        if (!valid(entry)) return false;
        const text = goal?.status === "active" ? "pause"
          : goal?.status === "paused" ? "resume" : validateGoalText(objective);
        const expected = text === "pause" ? "paused" : "active";
        await entry.client.session.command({ sessionID: entry.id, name: "goal", text }, {
          location: { directory: entry.directory }, signal: entry.abort.signal,
        });
        const after = await read(entry);
        if (after?.status !== expected) throw Error("Der Zielzustand hat sich inzwischen geändert. Bitte die aktuelle Anzeige prüfen.");
        return true;
      } catch (error) {
        // The command may already have arrived. Only read back; never retry it
        // or send a normal prompt as a fallback. Unknown is not falsely 'off'.
        if (valid(entry)) {
          try { await read(entry); } catch { entry.known = false; entry.error = "Zielzustand nicht lesbar."; }
          onError(error); notify(entry);
        }
        return false;
      } finally { entry.busy = false; notify(entry); }
    },
    reset() { for (const entry of [...entries.values()]) release(entry); },
    dispose() { stopped = true; for (const entry of [...entries.values()]) release(entry); },
  };
}

module.exports = { DEFAULT_GOAL, GOAL_RPC, checkedGoal, validateGoalText, createGoals };

},
"native-goal-ui.cjs":(module,exports,load)=>{
"use strict";

// OpenCode 2.5 ships an English-only Goal catalog and registered status icons.
// Keep the older 2.2.5 label and built-in icon pairs for compatible hosts.
// Inspect only direct toolbar pills, never their objective/title or chat DOM.
const NATIVE_GOAL_VIEWS = {
  Goal: "outline-steer",
  "Goal paused": "circle-exclamation",
  "Goal met": "circle-check",
};
const NATIVE_GOAL_MARKER = "data-oc-shortcuts-native-goal";
const REGISTERED_GOAL_LABELS = new Set(["Following goal", "Goal paused", "Goal reached"]);

function isNativeGoalPill(node) {
  if (node.getAttribute("data-slot") !== "session-plugin-pill"
    || node.getAttribute("aria-haspopup") !== "dialog") return false;
  const label = node.lastElementChild;
  if (label?.tagName !== "SPAN") return false;
  const href = node.querySelector('svg[data-slot="icon-svg"] > use')?.getAttribute("href");
  if (REGISTERED_GOAL_LABELS.has(label.textContent) && /^#opencode-v2-icon-registered-\d+$/.test(href)) return true;
  const icon = Object.hasOwn(NATIVE_GOAL_VIEWS, label.textContent) && NATIVE_GOAL_VIEWS[label.textContent];
  return !!icon && (href === `#opencode-v2-icon-${icon}` || href === `#opencode-v2-icon-new-${icon}`);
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

}};
const cache=Object.create(null);
function load(name){if(cache[name])return cache[name].exports;const module={exports:{}};cache[name]=module;modules[name](module,module.exports,load);return module.exports;}
module.exports=load('gui-source.cjs');
