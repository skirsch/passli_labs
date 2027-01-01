// Tests of client.mjs.
import { test } from "node:test";
import { default as assert } from "node:assert/strict";
import { createPassliApi, createPhoneRequests } from "./client.mjs";
const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const problem = (status, body, wait) => new Response(JSON.stringify({ status, ...body }), { status, headers: wait ? { "retry-after": String(wait) } : {} });
function api(replies) {
  const sent = [], clock = { now: Date.UTC(2027, 0, 1) }, made = createPassliApi({ fetchImpl: async (url, { method, headers, body }) => {
    sent.push({ method, path: url.slice("https://api.passli.app/v1".length), headers, body });
    const reply = typeof replies === "function" ? replies(sent.at(-1)) : replies.shift();
    if (reply instanceof Error) throw reply;
    return reply instanceof Response ? reply : Response.json(reply);
  }, now: () => clock.now, sleep: async (ms) => {
    clock.now += ms;
  } });
  return { sent, clock, call: made.paired({ accountId: "account", agentId: "agent-1", privateKey: keys.privateKey }), phone(cancelled) {
    return createPhoneRequests({ call: this.call, now: made.now, sleep: made.sleep, cancelled });
  } };
}
const soon = () => new Date(Date.UTC(2027, 0, 1) + 6e4).toISOString();
test("a request without an answer is sent again exactly as it was, and a refusal is not", async () => {
  const one = api([TypeError("fetch failed"), problem(503, { code: "unavailable", detail: "It is not known whether the request was done." }, 2), problem(409, { code: "in_progress", reason: "REQUEST_NONCE_USED" }, 2), { done: true }]);
  assert.deepEqual(await one.call("POST", "/agents", { record: 1 }), { done: true });
  assert.equal(one.sent.length, 4);
  for (const again of one.sent) assert.deepEqual(again, one.sent[0]);
  assert.match(one.sent[0].headers["signature-input"], /keyid="account\/agent-1"/);
  const refused = api([problem(403, { code: "authorization_required", reason: "AUTHORIZATION_REQUIRED", detail: "No.", needed: { table: "keys" } })]);
  await assert.rejects(refused.call("GET", "/keys"), { code: "authorization_required", reason: "AUTHORIZATION_REQUIRED", message: "No.", needed: { table: "keys" }, unknown: false });
  assert.equal(refused.sent.length, 1);
  const busy = api([problem(503, { code: "unavailable", detail: "Nothing was done. Try again." }, 20)]);
  await assert.rejects(busy.call("GET", "/keys"), { code: "unavailable", retryAfter: 20, unknown: false });
  assert.equal(busy.sent.length, 1);
  const gone = api(() => TypeError("fetch failed"));
  await assert.rejects(gone.call("GET", "/keys"), { code: "unavailable", unknown: true });
  assert.ok(gone.sent.length >= 5 && gone.sent.length <= 9 && gone.clock.now - Date.UTC(2027, 0, 1) <= 3e4);
});
test("an approval is waited for, and then the same request is sent with it", async () => {
  const asked = problem(403, { code: "approval_required", approval: { id: "a1", expiresAt: soon() } }), one = api([asked, { id: "a1", state: "waiting" }, { id: "a1", state: "approved" }, { deleted: true }]);
  assert.deepEqual(await one.phone().approved("DELETE", "/tables/secrets/items/one?revision=1"), { deleted: true });
  assert.deepEqual(one.sent.map(({ method, path }) => method + " " + path), ["DELETE /tables/secrets/items/one?revision=1", "GET /approvals/a1", "GET /approvals/a1", "DELETE /tables/secrets/items/one?revision=1&approval=a1"]);
  for (const state of ["declined", "replaced", "expired"]) {
    const other = api([problem(403, { code: "approval_required", approval: { id: "a1", expiresAt: soon() } }), { id: "a1", state }]);
    await assert.rejects(other.phone().approved("GET", "/keys"), { code: "not_approved", state });
  }
  const stopped = api([problem(403, { code: "approval_required", approval: { id: "a1", expiresAt: soon() } }), { id: "a1", state: "cancelled" }]);
  await assert.rejects(stopped.phone(() => true).approved("GET", "/keys"), { code: "not_approved", state: "cancelled" });
  assert.equal(stopped.sent.at(-1).path, "/approvals/a1?by=user");
});
test("while Passli is busy, a request that waits on the phone goes on, and its end is never called nothing", async () => {
  const busy = () => problem(503, { code: "unavailable", detail: "Nothing was done. Try again." }, 20), start = { id: "d1", state: "waiting", expiresAt: soon() };
  const one = api([start, busy(), problem(429, { code: "too_many_requests" }, 20), { state: "complete", value: "x" }]);
  assert.equal((await one.phone().finished("/details", {})).value, "x");
  assert.equal(one.sent.filter(({ method }) => method === "POST").length, 1);
  const gone = api((request) => request.method === "POST" ? start : busy());
  await assert.rejects(gone.phone().finished("/details", {}), { code: "unavailable", unknown: true });
});
test("a step follows its own earlier request, leaves another one alone, and can be come back to", async () => {
  const step = { table: "secrets", action: "read", item: "Door" }, covered = { state: "covered", item: { id: "door" } }, waiting = (step2) => problem(409, { code: "in_progress", waiting: { id: "r1", expiresAt: soon(), step: step2 } });
  const same = api([waiting({ item: "Door", action: "read", table: "secrets" }), { state: "saved" }, covered]);
  assert.deepEqual(await same.phone().step(step), { id: "door" });
  assert.deepEqual(same.sent.map(({ method }) => method), ["POST", "GET", "POST"]);
  const other = api([waiting({ ...step, item: "Gate" })]);
  await assert.rejects(other.phone().step(step), (error) => error.waiting?.id === "r1");
  assert.deepEqual(other.sent.map(({ method }) => method), ["POST"], "nothing is taken off the phone");
  const later = api([{ id: "r2", state: "waiting", expiresAt: soon() }, { state: "waiting" }]), heard = [];
  await assert.rejects(later.phone().step(step, { openSeconds: null, enough: () => true, seen: async (one) => heard.push(one.id) }), { code: "still_waiting" });
  assert.deepEqual([heard, later.sent.map(({ method }) => method)], [["r2"], ["POST", "GET"]]);
  const earlier = { id: "r2", state: "waiting", expiresAt: soon() }, back = api([{ state: "saved" }, covered]);
  assert.deepEqual(await back.phone().step(step, { earlier }), { id: "door" });
  assert.deepEqual(back.sent.map(({ method }) => method), ["GET", "POST"]);
  const no = api([{ state: "declined" }]);
  await assert.rejects(no.phone().step(step, { earlier }), { code: "not_approved", state: "declined" });
  assert.equal(no.sent.length, 1);
  const gone = api([problem(404, { code: "not_found" }), covered]);
  assert.deepEqual(await gone.phone().step(step, { earlier }), { id: "door" });
  const never = api([{ id: "r1", state: "waiting", expiresAt: soon() }, { state: "saved" }, { id: "r2", state: "waiting", expiresAt: soon() }]);
  await assert.rejects(never.phone().step(step), { code: "not_approved", state: "failed" }, "it does not ask without end");
});
test("what the phone finishes is given even when it was cancelled too late, and the user's no is a no", async () => {
  const start = { id: "d1", state: "waiting", expiresAt: soon() }, late = api([start, { state: "complete", value: "x" }]);
  assert.equal((await late.phone(() => true).finished("/details", { record: "Passport" })).value, "x");
  assert.equal(late.sent[1].method, "DELETE");
  await assert.rejects(api([start, { state: "cancelled" }]).phone().finished("/details", {}), { state: "declined" });
  await assert.rejects(api([start, { state: "cancelled" }]).phone(() => true).finished("/details", {}), { state: "cancelled" });
});
test("while the phone is waited for, a server that is away is asked once each time, and what a proxy says counts", async () => {
  const start = { id: "d1", state: "waiting", expiresAt: new Date(Date.UTC(2027, 0, 1) + 6e5).toISOString() }, gone = api((request) => request.method === "POST" ? start : TypeError("fetch failed"));
  await assert.rejects(gone.phone().finished("/details", {}), { code: "unavailable" });
  assert.ok(gone.sent.length < 35, "in ten minutes, the last 30 seconds included: " + gone.sent.length);
  const proxy = api([new Response("<html>Busy</html>", { status: 503, headers: { "retry-after": "20" } })]);
  await assert.rejects(proxy.call("GET", "/keys"), { code: "unavailable", retryAfter: 20 });
  assert.equal(proxy.sent.length, 1);
});
const slow = (wait) => problem(429, { code: "too_many_requests", detail: "Too many requests." }, wait);
const begun = Date.UTC(2027, 0, 1);
test("told to wait 40 seconds, a call waits and then goes on with the same signature", async () => {
  const one = api([slow(40), { done: true }]);
  assert.deepEqual(await one.call("POST", "/agents", { record: 1 }), { done: true });
  assert.ok(one.clock.now - begun >= 4e4);
  assert.equal(one.sent.length, 2);
  assert.deepEqual(one.sent[1], one.sent[0]);
});
test("a signature that got old while waiting is made anew, because nothing was done", async () => {
  const one = api([slow(40), slow(40), { done: true }]);
  await one.call("POST", "/agents", { record: 1 });
  assert.deepEqual(one.sent[1], one.sent[0]);
  assert.notEqual(one.sent[2].headers["signature-input"], one.sent[0].headers["signature-input"]);
  assert.equal(one.sent[2].body, one.sent[0].body);
});
test("after a lost answer a locked account or a disabled authorization leaves the end unknown; a question for the phone does not", async () => {
  for (const [status, code, unknown] of [[423, "account_locked", true], [403, "authorization_disabled", true], [403, "approval_required", false]]) {
    const gone = api([TypeError("fetch failed"), problem(status, { code })]);
    await assert.rejects(gone.call("POST", "/crypto/payments", { payment: 1 }), (error) => error.code === code && Boolean(error.unknown) === unknown, code);
  }
  const plain = api([problem(423, { code: "account_locked" })]);
  await assert.rejects(plain.call("GET", "/keys"), { code: "account_locked", unknown: false });
});
test("after a lost answer a short wait that is given up also leaves the end unknown", async () => {
  for (const wait of [1, 3, 5]) {
    const gone = api([TypeError("fetch failed"), ...Array.from({ length: 60 }, () => slow(wait))]);
    await assert.rejects(gone.call("POST", "/agents", { record: 1 }), { code: "too_many_requests", unknown: true });
  }
  const first = api(() => slow(3));
  await assert.rejects(first.call("POST", "/agents", { record: 1 }), { code: "too_many_requests", unknown: false });
});
test("after a lost answer the same bytes are sent, however long the wait, and the end is unknown", async () => {
  const one = api([TypeError("fetch failed"), slow(40), slow(40), { done: true }]);
  await one.call("POST", "/agents", { record: 1 });
  for (const again of one.sent) assert.deepEqual(again, one.sent[0]);
  const gone = api([TypeError("fetch failed"), slow(60), slow(60), slow(60), slow(60)]);
  await assert.rejects(gone.call("POST", "/agents", { record: 1 }), { unknown: true, retryAfter: 60 });
});
test("it waits three times at most, and a caller that keeps its signed request gets it sent unchanged", async () => {
  const one = api(() => slow(60));
  await assert.rejects(one.call("GET", "/keys"), { code: "too_many_requests", retryAfter: 60, unknown: false });
  assert.equal(one.sent.length, 4);
  assert.ok(one.clock.now - begun <= 217e3);
  const kept = api([slow(40), slow(40), { done: true }]), signed = await kept.call.sign("POST", "/agents", { record: 1 });
  assert.deepEqual(await kept.call.send(signed), { done: true });
  for (const again of kept.sent) assert.deepEqual(again, kept.sent[0]);
});
test("Cloudflare's own page is waited for too, 10 seconds if it does not say", async () => {
  const page = (wait) => new Response("<html>Too many requests</html>", { status: 429, headers: wait ? { "retry-after": String(wait) } : {} });
  for (const [wait, ms] of [[void 0, 1e4], [25, 25e3]]) {
    const one = api([page(wait), { done: true }]);
    assert.deepEqual(await one.call("GET", "/keys"), { done: true });
    assert.ok(one.clock.now - begun >= ms && one.clock.now - begun <= ms * 1.2);
  }
});
test("a limit of another kind is an answer, not a reason to wait", async () => {
  const one = api([problem(429, { code: "too_many_requests", reason: "PUSH_PIN_LOCKED" }, 40)]);
  await assert.rejects(one.call("GET", "/keys"), { reason: "PUSH_PIN_LOCKED" });
  assert.equal(one.sent.length, 1);
});
