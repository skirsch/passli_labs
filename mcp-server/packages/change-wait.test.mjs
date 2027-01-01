// Tests of change-wait.mjs.
import { test } from "node:test";
import { createChangeWait } from "./change-wait.mjs";
import { default as assert } from "node:assert/strict";
const later = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (check) => {
  for (let i = 0; i < 400 && !check(); i++) await later(5);
  assert.ok(check());
};
function fixture({ refuse = () => 0, firstMs = 6e4, idleMs = 65e3 } = {}) {
  const streams = [], busy = [], reads = [];
  let state = "waiting", tickets = 0;
  const changes = createChangeWait({ firstMs, idleMs, gapMs: 0, random: () => -1.96, busy: (on) => busy.push(on), connect: async (reply, signal) => {
    const status = refuse();
    if (status) return { ok: false, status };
    let out;
    const body = new ReadableStream({ start(controller) {
      out = controller;
    } }), stream = { ticket: reply.changeTicket, open: true, say: (text) => out.enqueue(new TextEncoder().encode(text)), cut() {
      stream.open = false;
      out.close();
    } };
    signal.addEventListener("abort", () => {
      if (stream.open) {
        stream.open = false;
        out.error(Error("aborted"));
      }
    });
    streams.push(stream);
    stream.say(": connected\n\n");
    return { ok: true, body, headers: new Headers({ "content-type": "text/event-stream" }) };
  } });
  async function wait({ end = Date.now() + 6e4, stopped } = {}) {
    const watch = changes.watch();
    try {
      for (; ; ) {
        if (stopped?.()) return "stopped";
        const reply = watch.begin() ? { changeTicket: "ticket-" + ++tickets } : {};
        reads.push(state);
        if (state !== "waiting") return state;
        if (Date.now() >= end) return "expired";
        await watch.next({ reply, until: end, stopped });
      }
    } finally {
      watch.close();
    }
  }
  return { changes, streams, busy, reads, wait, tickets: () => tickets, set(value, tell = true) {
    state = value;
    if (tell) {
      for (const stream of streams) if (stream.open) stream.say("data: changed\n\n");
    }
  } };
}
test("an answer arrives with three readings: at the start, once connected, and at the change", async () => {
  const f = fixture(), done = f.wait();
  await until(() => f.reads.length === 2);
  await later(60);
  assert.equal(f.reads.length, 2, "Nothing is asked while nothing changes");
  f.set("approved");
  assert.equal(await done, "approved");
  assert.equal(f.reads.length, 3);
  assert.equal(f.tickets(), 1);
  assert.deepEqual(f.busy, [true, false]);
  assert.equal(f.streams[0].open, false, "The connection ends with the last wait");
});
test("an answer given while the stream connected is not missed", async () => {
  const f = fixture();
  const done = f.wait();
  f.set("declined", false);
  assert.equal(await done, "declined");
  assert.equal(f.reads.length, 2);
});
test("several requests share one connection, and one that ends leaves it to the others", async () => {
  const f = fixture(), watchers = [f.wait(), f.wait(), f.wait({ end: Date.now() + 150 })];
  await until(() => f.changes.connected());
  assert.equal(await watchers[2], "expired", "The end of the time arrives without a change");
  assert.equal(f.streams.length, 1);
  assert.equal(f.streams[0].open, true);
  f.set("approved");
  assert.deepEqual(await Promise.all(watchers.slice(0, 2)), ["approved", "approved"]);
  assert.equal(f.streams.length, 1);
});
test("a cut connection is made again and the status read once", async () => {
  const f = fixture(), done = f.wait();
  await until(() => f.reads.length === 2);
  f.streams[0].cut();
  await until(() => f.streams.length === 2);
  await until(() => f.reads.length === 4);
  await later(50);
  assert.equal(f.reads.length, 4);
  f.set("approved");
  assert.equal(await done, "approved");
});
test("a connection that says nothing any more counts as cut", async () => {
  const f = fixture({ idleMs: 40 }), done = f.wait();
  await until(() => f.streams.length >= 2);
  f.set("approved");
  assert.equal(await done, "approved");
});
test("without a stream the status is asked at a slower pace, and the stream is tried less and less often", async () => {
  let tried = 0;
  const f = fixture({ firstMs: 20, refuse: () => {
    tried++;
    return 429;
  } }), done = f.wait();
  await later(500);
  assert.ok(f.reads.length >= 8, String(f.reads.length));
  assert.ok(tried <= 6, String(tried));
  f.set("approved");
  assert.equal(await done, "approved");
  assert.equal(f.streams.length, 0);
});
test("a server that gives no ticket is asked at the slower pace", async () => {
  const changes = createChangeWait({ firstMs: 20, gapMs: 0, connect: () => assert.fail("No ticket, no connection") }), watch = changes.watch();
  for (let i = 0; i < 3; i++) {
    assert.equal(watch.begin(), true);
    await watch.next({ reply: { state: "waiting" } });
  }
  watch.close();
});
test("what is cancelled here stops within a second, without a request", async () => {
  const f = fixture();
  let off = false;
  const done = f.wait({ stopped: () => off });
  await until(() => f.reads.length === 2);
  off = true;
  assert.equal(await done, "stopped");
  assert.equal(f.reads.length, 2);
});
test("a reading that failed at the very change is done again, though nothing more is said", async () => {
  let out;
  const body = new ReadableStream({ start(controller) {
    out = controller;
  } }), say = (text) => out.enqueue(new TextEncoder().encode(text));
  say(": connected\n\n");
  const changes = createChangeWait({ gapMs: 0, firstMs: 30, connect: async () => ({ ok: true, body, headers: new Headers({ "content-type": "text/event-stream" }) }) }), watch = changes.watch();
  watch.begin();
  await watch.next({ reply: { changeTicket: "one" } });
  assert.ok(changes.connected());
  watch.begin();
  setTimeout(() => say("data: changed\n\n"), 10);
  await watch.next({ reply: {} });
  watch.begin();
  const at = Date.now();
  await watch.next({ failed: true });
  assert.ok(Date.now() - at < 1e3);
  watch.close();
});
test("changes do not put off the reading after a failed one, and a check that throws ends the wait quietly", async () => {
  let out;
  const body = new ReadableStream({ start(controller) {
    out = controller;
  } }), say = (text) => out.enqueue(new TextEncoder().encode(text));
  say(": connected\n\n");
  const changes = createChangeWait({ gapMs: 0, firstMs: 100, connect: async () => ({ ok: true, body, headers: new Headers({ "content-type": "text/event-stream" }) }) }), watch = changes.watch();
  watch.begin();
  await watch.next({ reply: { changeTicket: "one" } });
  watch.begin();
  const more = setInterval(() => say("data: changed\n\n"), 20), at = Date.now();
  await watch.next({ failed: true });
  clearInterval(more);
  assert.ok(Date.now() - at < 1e3);
  await later(50);
  watch.begin();
  await watch.next({ reply: {}, stoppedMs: 10, stopped: async () => {
    throw Error("no database");
  } });
  watch.close();
});
