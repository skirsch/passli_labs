// Pairing with a QR code.
import { sealLocker } from "./pairing-locker.mjs";
import { changesOf, isBusy, ticketOf } from "./client.mjs";
import { retryAfterMs } from "../request-pace.mjs";
async function startLocker(api, { publicKey, privateKey }, wanted) {
  const locker = await sealLocker(wanted), path = "/lockers/" + locker.number, call = await api.unpaired({ publicKey, privateKey });
  const { expiresAt } = await call("PUT", path, { sealed: locker.sealed });
  return { call, path, link: locker.link, expiresAt: Date.parse(expiresAt) };
}
const pairingState = ({ call, path }) => call("GET", path).then(({ state }) => state, (error) => {
  if (error.code === "not_found") return "expired";
  throw error;
});
const cancelPairing = ({ call, path }) => call("DELETE", path);
const longestPairing = 25 * 6e4;
async function waitForLocker(api, { call, path }, { seen = () => {
}, stopped = () => false } = {}) {
  const watch = changesOf(call, api).watch();
  let answer, failed, askedMs, ends;
  try {
    for (const until = ends = api.now() + longestPairing; !await stopped() && api.now() < until; await watch.next({ reply: ticketOf(answer), failed, askedMs, until: ends, stopped, stoppedMs: 2e3 })) try {
      watch.begin();
      answer = void 0;
      failed = false;
      askedMs = 0;
      answer = await call("GET", path, void 0, { once: true });
      ends = Date.parse(answer.expiresAt) || until;
      const { state } = answer;
      await seen(state);
      if (["approved", "finished"].includes(state)) {
        return await call("POST", path + "/finish");
      }
      if (!["waiting", "scanned"].includes(state)) throw Object.assign(Error("The phone did not approve this: " + state), { code: "not_approved", state });
    } catch (error) {
      if (!isBusy(error)) throw error.code === "not_found" ? Object.assign(error, { code: "not_approved", state: "expired" }) : error;
      failed = true;
      askedMs = retryAfterMs(error, api.now());
    }
  } finally {
    watch.close();
  }
  throw Object.assign(Error("The phone did not approve this in time."), { code: "not_approved", state: "expired" });
}
export {
  cancelPairing,
  pairingState,
  startLocker,
  waitForLocker
};
