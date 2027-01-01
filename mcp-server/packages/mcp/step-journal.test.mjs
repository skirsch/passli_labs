// Tests of step-journal.mjs.
import { test } from "node:test";
import { createJournal } from "./step-journal.mjs";
import { default as assert } from "node:assert/strict";
function fixture() {
  const sent = [], clock = { now: 1e12 };
  let made = 0;
  const signer = { sign: async (method, path, value) => ({ method, path, value, nonce: ++made }), send: async (signed) => {
    sent.push(signed);
    return { n: signed.nonce };
  } };
  let saved = [];
  const journal = (entries = []) => {
    const own = createJournal({ entries, now: () => clock.now, save: async () => {
      saved = structuredClone(own.entries);
    } });
    return own;
  };
  return { sent, clock, signer, journal, takeOver: () => journal(structuredClone(saved)), saved: () => saved };
}
test("a change is saved signed before it is sent, and sent again as the same bytes", async () => {
  const f = fixture(), first = f.journal();
  let before;
  f.signer.send = async () => {
    before = f.saved();
    return new Promise(() => {
    });
  };
  assert.equal(await Promise.race([first.call(f.signer, "POST", "/items", { id: "a" }), new Promise((resolve) => setTimeout(resolve, 20, "stopped"))]), "stopped");
  assert.equal(before.length, 1);
  f.signer.send = async (signed) => {
    f.sent.push(signed);
    return { ok: true };
  };
  assert.deepEqual(await f.takeOver().call(f.signer, "POST", "/items", { id: "another" }), { ok: true });
  assert.deepEqual(f.sent, [{ method: "POST", path: "/items", value: { id: "a" }, nonce: 1 }]);
  f.clock.now += 27e4;
  await assert.rejects(f.takeOver().call(f.signer, "POST", "/items", { id: "a" }), { code: "STEP_UNCLEAR" });
  assert.equal(f.sent.length, 1);
});
test("a change sent again after an unknown first sending, and then slowed down, may have been done", async () => {
  const f = fixture(), slowed = async () => {
    throw Object.assign(Error("Try again in 24 seconds."), { code: "too_many_requests", status: 429 });
  };
  f.signer.send = () => new Promise(() => {
  });
  void f.journal().call(f.signer, "POST", "/items", { id: "a" });
  await new Promise((resolve) => setTimeout(resolve, 10));
  f.signer.send = slowed;
  await assert.rejects(f.takeOver().call(f.signer, "POST", "/items", { id: "a" }), { status: 429, unknown: true });
  await assert.rejects(f.journal().call(f.signer, "POST", "/items", { id: "b" }), (error) => error.status === 429 && error.unknown === void 0);
});
test("what has an answer is not asked again, a refusal too, and another request in its place stops the step", async () => {
  const f = fixture(), first = f.journal();
  await first.call(f.signer, "GET", "/list");
  f.signer.send = async () => {
    throw Object.assign(Error("Ask the phone."), { code: "approval_required", approval: { id: "x" } });
  };
  await assert.rejects(first.call(f.signer, "POST", "/a", {}), { code: "approval_required" });
  await first.wait("approval x", async () => ({ state: "approved" }));
  await first.outside("service", false, async () => "done");
  await first.outside("late", false, async () => {
    throw Error("lost");
  }).catch(() => {
  });
  const sent = f.sent.length, next = createJournal({ entries: structuredClone(first.entries), save: async () => {
  } });
  assert.deepEqual(await next.call(f.signer, "GET", "/list"), { n: 1 });
  await assert.rejects(next.call(f.signer, "POST", "/a", {}), { code: "approval_required", approval: { id: "x" }, message: "Ask the phone." });
  assert.deepEqual(await next.wait("approval x", () => assert.fail()), { state: "approved" });
  assert.equal(await next.outside("service", false, () => assert.fail()), "done");
  assert.equal(f.sent.length, sent);
  await assert.rejects(createJournal({ entries: structuredClone(first.entries), save: async () => {
  } }).call(f.signer, "DELETE", "/list"), { code: "STEP_UNCLEAR" });
});
test("a copy that lost the step sends nothing", async () => {
  const f = fixture(), lost = createJournal({ save: async () => {
    throw Object.assign(Error("taken"), { code: "STEP_TAKEN" });
  } });
  let called = false;
  await assert.rejects(lost.call(f.signer, "POST", "/a", {}), { code: "STEP_TAKEN" });
  await assert.rejects(createJournal({ save: async () => {
    throw Error("taken");
  } }).outside("service", false, async () => {
    called = true;
  }));
  assert.deepEqual([f.sent.length, called], [0, false]);
});
test("reads that run side by side may come in any order when a step is taken over", async () => {
  const f = fixture(), first = f.journal(), later = async (...args) => {
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 10));
    return { method: args[0], path: args[1], nonce: args[1] };
  };
  f.signer.sign = later;
  const paths = ["/a", "/b", "/c", "/d"];
  await Promise.all(paths.map((path) => first.call(f.signer, "GET", path)));
  await first.call(f.signer, "POST", "/x", {});
  const next = createJournal({ entries: structuredClone(first.entries), save: async () => {
  } }), sent = f.sent.length;
  assert.deepEqual(await Promise.all([...paths].reverse().map((path) => next.call(f.signer, "GET", path))), [...paths].reverse().map((n) => ({ n })));
  assert.deepEqual(await next.call(f.signer, "POST", "/x", {}), { n: "/x" });
  assert.equal(f.sent.length, sent);
});
