// Calls to Passli's public API. Every request is signed.
import { createPace, retryAfterMs } from "../request-pace.mjs";
import { createChangeWait } from "../change-wait.mjs";
import { openingHeader, openingHeaderValue } from "../opening-key.mjs";
import { signRequest, unpairedKeyId } from "./request-signature.mjs";
const passliApiOrigin = "https://api.passli.app";
const longestWait = 5;
const longestSlowed = 60;
const resignMs = 5e4;
const signatureMs = 27e4;
const signedAt = ({ headers }) => Number(/;created=(\d+)/.exec(headers["signature-input"])?.[1]) * 1e3;
const isSlowed = (error) => error.status === 429 && (error.reason === void 0 || error.reason === "SLOWED_DOWN") && error.retryAfter > longestWait && error.retryAfter <= longestSlowed;
const ownSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const lost = (cause) => Object.assign(Error("Passli did not answer.", { cause }), { code: "unavailable", unknown: true, lost: true });
function refusal(status, body, retryAfter) {
  const { code, reason, detail, title, needed, approval, waiting, problems } = body;
  return Object.assign(Error(detail ?? title ?? "Passli refused this."), { status, code: typeof code === "string" ? code : "refused", reason, detail, needed, approval, waiting, problems, retryAfter, unknown: code === "unavailable" && !/^Nothing was done/.test(detail ?? "") });
}
const timersOf = (sleep) => ({ setTimer: (work, ms) => {
  const timer = {};
  void sleep(ms).then(() => {
    if (!timer.off) work();
  });
  return timer;
}, clearTimer: (timer) => {
  if (timer) timer.off = true;
} });
const ticketOf = (answer) => typeof answer?.changes?.ticket === "string" ? { changeTicket: answer.changes.ticket, url: answer.changes.url } : void 0;
const changesOf = (call, { now = Date.now, sleep = ownSleep } = {}) => call.changes ?? createChangeWait({ now, ...sleep === ownSleep ? {} : timersOf(sleep), connect: () => Promise.reject(Error("No stream")) });
function createPassliApi({ origin = passliApiOrigin, fetchImpl = fetch, now = Date.now, sleep = ownSleep, retryMs = 3e4, timeoutMs = 3e4, slowWaits = 3 } = {}) {
  async function once(request, extra) {
    let response, body, retryAfter;
    const limit = new AbortController(), timer = setTimeout(() => limit.abort(), timeoutMs);
    try {
      response = await fetchImpl(origin + request.path, { method: request.method, headers: { ...request.headers, ...extra }, ...request.body ? { body: request.body } : {}, redirect: "error", signal: limit.signal });
      retryAfter = retryAfterMs(response, now()) / 1e3 || void 0;
      body = await response.json();
    } catch (error) {
      if (response?.status !== 429) throw Object.assign(lost(error), { retryAfter });
      throw refusal(429, { code: "too_many_requests" }, retryAfter ?? 10);
    } finally {
      clearTimeout(timer);
    }
    if (!body || typeof body !== "object") throw Object.assign(lost(), { retryAfter });
    if (response.ok) return body;
    throw refusal(response.status, body, retryAfter);
  }
  const waits = /* @__PURE__ */ new Map(), eventsPath = "/api/session/events?continuous=1";
  const waitsOf = (key) => {
    let found = waits.get(key);
    if (!found) {
      found = createChangeWait({ now, ...sleep === ownSleep ? {} : timersOf(sleep), connect: ({ changeTicket }, signal) => fetchImpl(origin + eventsPath, { headers: { authorization: "Bearer " + changeTicket }, redirect: "error", signal }), busy: (on) => {
        if (on) waits.set(key, found);
        else waits.delete(key);
      } });
    }
    return found;
  };
  const caller = ({ keyid, privateKey, opening }, key) => {
    const sendOnce = async (signed) => once(signed, opening ? { [openingHeader]: await openingHeaderValue({ ...opening, now: now() }) } : void 0);
    const sign = async (method, path, value) => {
      const address = "/v1" + path, body = value === void 0 ? "" : JSON.stringify(value), headers = { ...body ? { "content-type": "application/json" } : {}, ...await signRequest({ method, url: passliApiOrigin + address, body, keyid, privateKey, created: Math.floor(now() / 1e3) }) };
      return { method, path: address, headers, body };
    };
    async function send(signed, anew) {
      const pace = createPace({ firstMs: 1e3, mostMs: 1e4 });
      for (let until = now() + retryMs, left = slowWaits, unsure = false; ; ) try {
        return await sendOnce(signed);
      } catch (error) {
        unsure ||= Boolean(error.unknown) || error.reason === "REQUEST_NONCE_USED";
        if (unsure && (error.status === 429 || error.status >= 500 || error.reason === "REQUEST_NONCE_USED" || error.status === 401 || ["account_locked", "authorization_disabled"].includes(error.code))) error.unknown = true;
        if (isSlowed(error)) {
          const ms = pace.next(error.retryAfter * 1e3), age = now() + ms - signedAt(signed), renew = anew && !unsure && age > resignMs;
          if (left-- <= 0 || !renew && age > signatureMs) throw error;
          await sleep(ms);
          until += ms;
          if (renew) signed = await anew();
          continue;
        }
        if (!(error.lost || error.code === "unavailable" || error.status === 429 || error.reason === "REQUEST_NONCE_USED") || error.retryAfter > longestWait) throw error;
        const wait = pace.next(retryAfterMs(error, now()));
        if (now() + wait > until) throw error;
        await sleep(wait);
      }
    }
    return Object.assign(async (method, path, value, { once: single = false } = {}) => {
      const anew = () => sign(method, path, value), signed = await anew();
      return single ? sendOnce(signed) : send(signed, anew);
    }, { sign, send: (signed) => send(signed), changes: { watch: () => waitsOf(key).watch() } });
  };
  return {
    now,
    sleep,
    unpaired: ({ publicKey, privateKey }) => unpairedKeyId(publicKey).then((keyid) => caller({ keyid, privateKey }, keyid)),
    paired: ({ accountId, agentId, privateKey, openingSecret }) => caller({ keyid: `${accountId}/${agentId}`, privateKey, ...openingSecret ? { opening: { secret: openingSecret, accountId } } : {} }, accountId)
  };
}
const sorted = (value) => Array.isArray(value) ? value.map(sorted) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1).map(([name, item]) => [name, sorted(item)])) : value;
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const isBusy = (error) => Boolean(error.unknown) || error.status === 429 || ["unavailable", "too_many_requests"].includes(error.code);
const notApproved = ({ state, reason, detail }) => Object.assign(Error(detail ?? `The phone did not approve this: ${state}.`), { code: "not_approved", state, reason, detail });
function createPhoneRequests({ openSeconds: usual, call, send = call, record = (name, work) => work(), now = Date.now, sleep = ownSleep, cancelled = () => false, changes = changesOf(call, { now, sleep }) }) {
  const stopped = () => {
    try {
      return cancelled();
    } catch {
      return true;
    }
  };
  const look = (path, until) => call("GET", path, void 0, { once: now() < until }).catch((error) => {
    if (!isBusy(error)) throw error;
    if (now() < until) return { busy: true, askedMs: retryAfterMs(error, now()) };
    throw Object.assign(error, { code: "unavailable", unknown: true });
  });
  async function follow(path, expiresAt, { result, keeps = false, by = "", enough = () => false }) {
    const watch = changes.watch();
    try {
      for (const until = Date.parse(expiresAt); ; ) {
        if (cancelled()) {
          const ended = await call("DELETE", path + by);
          if (keeps && result.includes(ended.state)) return ended;
          throw notApproved({ state: "cancelled" });
        }
        watch.begin();
        const seen = await look(path, until);
        if (!seen.busy) {
          if (result.includes(seen.state)) return seen;
          if (!["waiting", "approved"].includes(seen.state)) throw notApproved(seen);
        }
        if (enough()) throw Object.assign(Error("This still waits on the phone."), { code: "still_waiting", expiresAt });
        await watch.next({ reply: ticketOf(seen), failed: !!seen.busy, askedMs: seen.askedMs, until, stopped: () => stopped() || enough() });
      }
    } finally {
      watch.close();
    }
  }
  return {
    async approved(method, path, value) {
      try {
        return await send(method, path, value);
      } catch (error) {
        if (error.code !== "approval_required" || !error.approval) throw error;
        const { id, expiresAt } = error.approval;
        await record("approval " + id, () => follow("/approvals/" + id, expiresAt, { result: ["approved"], by: "?by=user" }));
        return send(method, `${path}${path.includes("?") ? "&" : "?"}approval=${id}`, value);
      }
    },
    async step(step, { earlier = null, seen = async () => {
    }, enough, openSeconds = usual, permanent = false } = {}) {
      for (let approved = false; ; ) {
        const before = earlier;
        earlier = null;
        if (before) {
          const seen2 = await call("GET", "/access-requests/" + before.id).catch((error) => {
            if (error.code !== "not_found") throw error;
            return { state: "saved" };
          });
          if (!["saved", "waiting", "approved"].includes(seen2.state)) throw notApproved(seen2);
          if (seen2.state === "saved" && Date.parse(seen2.enabledUntil) <= Date.now()) throw notApproved({ state: "over", detail: "The user approved this, but the item was only on for a time that is over." });
        }
        const asked = await call("POST", "/access-requests", { step, ...permanent ? { permanent } : {}, ...openSeconds === void 0 ? {} : { openSeconds } }).catch((error) => {
          if (!error.waiting || !same(error.waiting.step, step)) throw error;
          return { state: "waiting", ...error.waiting };
        });
        if (asked.state === "covered") return asked.items ? { items: asked.items, refused: asked.refused ?? [] } : asked.item ?? null;
        if (approved) throw notApproved({ state: "failed", detail: "The approval does not cover this step any more. Try again." });
        if (asked.id !== before?.id) await seen({ id: asked.id, expiresAt: asked.expiresAt, state: "waiting" });
        await follow("/access-requests/" + asked.id, asked.expiresAt, { result: ["saved"], enough });
        approved = true;
      }
    },
    granted: ({ id, expiresAt }, { enough } = {}) => follow("/access-requests/" + id, expiresAt, { result: ["saved"], enough }),
    async finished(path, value, asked = () => {
    }) {
      const { id, expiresAt } = await send("POST", path, value);
      asked();
      return record("phone " + id, () => follow(`${path}/${id}`, expiresAt, { result: ["complete", "signed"], keeps: true }).catch((error) => {
        throw error.state === "cancelled" && !cancelled() ? notApproved({ state: "declined" }) : error;
      }));
    }
  };
}
export {
  changesOf,
  createPassliApi,
  createPhoneRequests,
  isBusy,
  passliApiOrigin,
  ticketOf
};
