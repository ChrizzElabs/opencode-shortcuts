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
