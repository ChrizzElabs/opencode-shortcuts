"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createRunner, DEFAULTS } = require("../shortcut-logic.cjs");

function fixture(options = {}) {
  let time = 1000, activeKey = "server-a:session-a", receipt, reject, signal;
  const timers = new Map(), events = [], errors = [], calls = [], receipts = [];
  const input = { session: { id: "session-a", server: { id: "server-a", connected: true, compatible: true,
    client: { session: { prompt(request, requestOptions) {
      calls.push(structuredClone(request)); signal = requestOptions.signal;
      return new Promise((yes, no) => { receipt = yes; reject = no; receipts.push({ yes, no }); });
    } } } } } };
  input.bound = () => activeKey === "server-a:session-a";
  const run = createRunner({ now: () => time,
    setTimer: (fn, ms) => { const id = Symbol(); timers.set(id, { fn, at: time + ms }); return id; },
    clearTimer: id => timers.delete(id), onEvent: (event, fields) => events.push({ event, ...fields }),
    onError: (error, sending) => errors.push({ error, sending }), ...options });
  return { run, input, events, errors, calls, timers, receipts,
    signal: () => signal, accept: () => receipt({ id: calls.at(-1).id, sessionID: "session-a" }), reject: () => reject(Error("PRIVATE_TRANSPORT")),
    navigate(key) { activeKey = key; run.targetChanged(key); },
    advance(ms) { time += ms; for (const [id, t] of [...timers]) if (t.at <= time) { timers.delete(id); t.fn(); } },
  };
}
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const insertItem = { ...DEFAULTS[0], mode: "insert" };

test("Deadline begrenzt Wartezeit und propagiert echten nativen AbortSignal; kein Retry", async () => {
  const f = fixture(); const first = f.run(DEFAULTS[0], f.input);
  assert.equal(f.signal().aborted, false); assert.equal(f.calls.length, 1);
  f.advance(5000); assert.ok(f.events.some(e => e.event === "dispatch_waiting"));
  assert.equal(await f.run(DEFAULTS[0], f.input), false);
  f.advance(5000); assert.equal(await first, false);
  assert.equal(f.signal().aborted, true); assert.equal(f.timers.size, 0);
  assert.ok(f.events.some(e => e.event === "dispatch_cancelled" && e.reason === "deadline"));
  assert.equal(await f.run(DEFAULTS[0], f.input), false);
  assert.equal(f.events.findLast(e => e.event === "blocked").reason, "uncertain"); assert.equal(f.calls.length, 1);
  assert.ok(f.errors[0].sending); assert.ok(!JSON.stringify(f.events).includes(DEFAULTS[0].text));
});

test("Abbruch vor Queue-Slot verhindert spätere Aufnahme eines wartenden nativen Requests", async () => {
  const f = fixture(); let queued, starts = 0;
  f.input.session.server.client.session.prompt = (request, { signal }) => new Promise((resolve, reject) => {
    queued = () => { if (signal.aborted) return reject(Error("aborted")); starts++; resolve(); };
  });
  const first = f.run(DEFAULTS[0], f.input); f.advance(10000);
  assert.equal(await first, false); queued(); await settle();
  assert.equal(starts, 0); assert.ok(f.events.some(e => e.event === "dispatch_late_failed"));
});

test("A→B und A→B→A widerrufen Auftrag; kein Lesen eines neuen Ziels nach await", async () => {
  for (const returnToA of [false, true]) {
    const f = fixture(); const first = f.run(DEFAULTS[0], f.input);
    f.navigate("server-a:session-b");
    f.input.session.id = "session-b";
    if (returnToA) { f.navigate("server-a:session-a"); f.input.session.id = "session-a"; }
    assert.equal(await first, false); assert.equal(f.signal().aborted, true);
    f.accept(); await settle();
    assert.equal(f.calls.length, 1); assert.equal(f.calls[0].sessionID, "session-a");
    assert.ok(f.events.some(e => e.event === "dispatch_late_accepted"));
    assert.equal(f.events.filter(e => e.event === "dispatch_accepted").length, 0);
  }
});

test("Pluginende bricht wartenden Request ab und alte Handler bleiben gesperrt", async () => {
  const f = fixture(); const first = f.run(DEFAULTS[0], f.input);
  f.run.dispose(); assert.equal(await first, false); assert.equal(f.signal().aborted, true);
  assert.equal(await f.run(DEFAULTS[0], f.input), false);
  assert.equal(f.events.at(-1).reason, "disposed"); assert.equal(f.timers.size, 0);
  f.reject(); await settle(); assert.equal(f.calls.length, 1);
});

test("Späte Annahme beendet Unklarheit, aber entsperrt niemals einen neueren Request", async () => {
  const f = fixture({ confirmUncertain: async () => true });
  const first = f.run(DEFAULTS[0], f.input);
  f.advance(10000); assert.equal(await first, false);
  const second = f.run(DEFAULTS[0], f.input); await settle();
  f.receipts[0].yes(); await settle();
  assert.equal(f.calls.length, 2); assert.equal(await f.run(DEFAULTS[0], f.input), false);
  f.accept(); assert.equal(await second, true);
});

test("Späte native Annahme klärt ursprünglichen Versuch ohne Zusatzabruf", async () => {
  const f = fixture(); const first = f.run(DEFAULTS[0], f.input);
  f.advance(10000); await first; f.accept(); await settle();
  assert.equal(await f.run(DEFAULTS[0], f.input), false);
  assert.equal(f.events.at(-1).reason, "cooldown");
  f.advance(801); const second = f.run(DEFAULTS[0], f.input);
  assert.equal(f.calls.length, 2); f.accept(); assert.equal(await second, true);
});

test("Unbestätigte Annahme verlangt ausdrückliche Entscheidung, Ablehnung sendet nichts", async () => {
  let confirmations = 0, allow = false;
  const f = fixture({ confirmUncertain: async () => { confirmations++; return allow; } });
  const first = f.run(DEFAULTS[0], f.input); f.advance(10000); await first;
  assert.equal(await f.run(DEFAULTS[0], f.input), false); assert.equal(f.calls.length, 1);
  allow = true; const second = f.run(DEFAULTS[0], f.input); await settle();
  assert.equal(confirmations, 2); assert.equal(f.calls.length, 2);
  f.accept(); assert.equal(await second, true);
});

test("Chatwechsel während Bestätigungsdialog verhindert neuen Versand", async () => {
  let confirm;
  const f = fixture({ confirmUncertain: () => new Promise(resolve => { confirm = resolve; }) });
  const first = f.run(DEFAULTS[0], f.input); f.advance(10000); await first;
  const second = f.run(DEFAULTS[0], f.input); f.navigate("server-a:session-b");
  confirm(true); assert.equal(await second, false); assert.equal(f.calls.length, 1);
  assert.equal(f.events.findLast(e => e.event === "blocked").reason, "target_changed");
});

test("Native Annahme während Bestätigungsdialog löst keinen doppelten Versand aus", async () => {
  let confirm;
  const f = fixture({ confirmUncertain: () => new Promise(resolve => { confirm = resolve; }) });
  const first = f.run(DEFAULTS[0], f.input); f.advance(10000); await first;
  const second = f.run(DEFAULTS[0], f.input); f.accept(); await settle();
  confirm(true); assert.equal(await second, false); assert.equal(f.calls.length, 1);
  assert.equal(f.events.findLast(e => e.event === "blocked").reason, "resolved_during_confirmation");
});

test("Ungültige alte Bindung sendet nichts; Erfolg räumt beide Timer auf", async () => {
  const f = fixture(); f.navigate("server-a:session-b");
  assert.equal(await f.run(DEFAULTS[0], f.input), false); assert.equal(f.calls.length, 0);
  f.navigate("server-a:session-a"); const first = f.run(DEFAULTS[0], f.input);
  f.accept(); assert.equal(await first, true); assert.equal(f.timers.size, 0);
});

test("Reactive Sitzungs-/Clientwerte werden vor externen Callbacks als Werte eingefroren", async () => {
  const calls = []; let id = "session-a", serverID = "server-a";
  let client = { session: { prompt: async request => { calls.push(request); } } };
  const input = { session: { get id() { return id; }, server: { get id() { return serverID; },
    connected: true, compatible: true, get client() { return client; } } } };
  const run = createRunner({ onEvent: event => { if (event === "dispatch_start") {
    id = "session-b"; serverID = "server-b"; client = { session: { prompt: () => { throw Error("wrong client"); } } };
  } } });
  assert.equal(await run(DEFAULTS[0], input), true);
  assert.equal(calls.length, 1); assert.equal(calls[0].sessionID, "session-a");
});

test("Einfügen wartet auf native Quittung und benutzt niemals route-following insert als Fallback", async () => {
  const f = fixture(); let resolve, request, focus = 0;
  f.input.screen = { composer: { insert: () => { throw Error("unsafe fallback"); }, focus: () => focus++,
    transfer: value => { request = value; return new Promise(yes => { resolve = yes; }); } } };
  const first = f.run(insertItem, f.input);
  assert.equal(request.submit, false); assert.equal(request.signal.aborted, false);
  assert.equal(f.events.some(e => e.event === "inserted"), false); assert.equal(f.calls.length, 0);
  resolve({ insertion: "applied", admission: "not-requested" });
  assert.equal(await first, true); assert.equal(focus, 1); assert.equal(f.timers.size, 0);
});

test("Kein sicherer Transferport oder native Ablehnung: keine optimistische Einfügequittung", async () => {
  for (const supported of [false, true]) {
    const f = fixture(); let fallback = 0;
    f.input.screen = { composer: { insert: () => fallback++, focus: () => fallback++,
      ...(supported ? { transfer: async () => ({ insertion: "not-applied", admission: "not-sent" }) } : {}) } };
    assert.equal(await f.run(insertItem, f.input), false); assert.equal(fallback, 0);
    assert.equal(f.events.some(e => e.event === "inserted"), false); assert.equal(f.calls.length, 0);
  }
});

test("Einfügen während Draftladen wird bei A→B→A widerrufen und niemals später fokussiert", async () => {
  const f = fixture(); let apply, signal, writes = 0, focus = 0;
  f.input.screen = { composer: { focus: () => focus++, transfer: request => {
    signal = request.signal;
    return new Promise(resolve => { apply = () => {
      if (!request.signal.aborted && request.bound()) { writes++; resolve({ insertion: "applied" }); }
      else resolve({ insertion: "not-applied" });
    }; });
  } } };
  const first = f.run(insertItem, f.input); f.navigate("server-a:session-b"); f.navigate("server-a:session-a");
  assert.equal(await first, false); assert.equal(signal.aborted, true);
  apply(); await settle(); assert.equal(writes, 0); assert.equal(focus, 0);
  assert.ok(f.events.some(e => e.event === "insert_late_refused"));
});

test("Einfüge-Deadline/Pluginende enden auch bei ignoriertem Abort; keine späte Fokusübernahme", async () => {
  for (const dispose of [false, true]) {
    const f = fixture(); let resolve, signal, focus = 0;
    f.input.screen = { composer: { focus: () => focus++, transfer: request => {
      signal = request.signal; return new Promise(yes => { resolve = yes; });
    } } };
    const first = f.run(insertItem, f.input); if (dispose) f.run.dispose(); else f.advance(10000);
    assert.equal(await first, false); assert.equal(signal.aborted, true); assert.equal(f.timers.size, 0);
    resolve({ insertion: "applied" }); await settle(); assert.equal(focus, 0);
    assert.ok(f.events.some(e => e.event === "insert_late_applied"));
  }
});

test("Jeder neue ausdrückliche Versand erhält eigene ID; falsche Bestätigung bleibt unklar", async () => {
  const f = fixture({ confirmUncertain: async () => true });
  const first = f.run(DEFAULTS[0], f.input);
  f.receipts[0].yes({ id: f.calls[0].id, sessionID: "session-b" });
  assert.equal(await first, false); assert.ok(f.events.some(e => e.event === "failed" && e.uncertain));
  const second = f.run({ ...DEFAULTS[0], text: "PRIVATE_EDITED_TEXT" }, f.input); await settle();
  assert.notEqual(f.calls[0].id, f.calls[1].id); f.accept(); assert.equal(await second, true);
  const json = JSON.stringify(f.events);
  assert.ok(!json.includes(f.calls[0].id)); assert.ok(!json.includes("PRIVATE_EDITED_TEXT"));
});

test("Bestätigung verbraucht alte Unklarheit bei Verbindungsfehler vor Versand nicht", async () => {
  let confirmations = 0;
  const f = fixture({ confirmUncertain: async () => { confirmations++; return true; } });
  const first = f.run(DEFAULTS[0], f.input); f.advance(10000); await first;
  f.input.session.server.connected = false;
  assert.equal(await f.run(DEFAULTS[0], f.input), false); assert.equal(confirmations, 1);
  f.input.session.server.connected = true;
  const next = f.run(DEFAULTS[0], f.input); await settle();
  assert.equal(confirmations, 2); assert.equal(f.calls.length, 2);
  f.accept(); assert.equal(await next, true);
});

test("Navigation/Dispose lösen auch einen nie beantworteten Warnbestätigungsdialog lokal auf", async () => {
  for (const dispose of [false, true]) {
    const f = fixture({ confirmUncertain: () => new Promise(() => {}) });
    const first = f.run(DEFAULTS[0], f.input); f.advance(10000); await first;
    const next = f.run(DEFAULTS[0], f.input);
    if (dispose) f.run.dispose(); else f.navigate("server-a:session-b");
    assert.equal(await next, false); assert.equal(f.timers.size, 0); assert.equal(f.calls.length, 1);
    if (!dispose) {
      f.navigate("server-a:session-a");
      const again = f.run(DEFAULTS[0], f.input); await settle();
      assert.equal(f.events.findLast(e => e.event === "uncertain_confirmation").mode, "send");
      f.run.dispose(); assert.equal(await again, false);
    }
  }
});

test("Fehlgeschlagener Fokus ändert bestätigte Einfügung nicht in Fehler", async () => {
  const f = fixture(); f.input.screen = { composer: {
    transfer: async () => ({ insertion: "applied", admission: "not-requested" }),
    focus: () => { throw Error("focus unavailable"); },
  } };
  assert.equal(await f.run(insertItem, f.input), true); assert.equal(f.errors.length, 0);
});
