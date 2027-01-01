// Waits for the answer to a request without asking all the time.
import { createPace, retryAfterMs } from "./request-pace.mjs";
import { waitForChange } from "./change-stream.mjs";
const steadyMs = 6e4;
function createChangeWait({ connect, now = Date.now, random = Math.random, setTimer = setTimeout, clearTimer = clearTimeout, firstMs = 2e3, mostMs = 6e4, gapMs = 500, busyGapMs = 2e3, idleMs = 65e3, busy = () => {
} }) {
  const watches = /* @__PURE__ */ new Set(), again = createPace({ firstMs: 1500, factor: 2, mostMs, random });
  let news = 0, link = null, nextTry = 0, hold = 0;
  const tell = () => {
    news++;
    for (const watch of watches) watch.wake?.();
  };
  async function open(reply) {
    const abort = new AbortController(), mine = link = { abort, open: false };
    let quiet, asked = 0;
    const heard = () => {
      clearTimer(quiet);
      quiet = setTimer(() => abort.abort(), idleMs);
    };
    const ended = new Promise((_, reject) => abort.signal.addEventListener("abort", () => reject(Error("Closed")), { once: true }));
    try {
      heard();
      await Promise.race([ended, waitForChange({ ...reply, streamOrigin: "https://api.passli.app" }, async () => {
        const response = await connect(reply, abort.signal);
        if (!response.ok || !response.body) {
          asked = retryAfterMs(response, now());
          return response;
        }
        return { ok: true, headers: response.headers, body: { getReader() {
          const reader = response.body.getReader();
          return { read: () => reader.read().then((part) => {
            heard();
            return part;
          }), cancel: () => reader.cancel(), releaseLock: () => reader.releaseLock() };
        } } };
      }, abort.signal, () => {
        if (link !== mine) return;
        mine.open = true;
        mine.at = now();
        tell();
      }, () => {
        if (link === mine) tell();
      })]);
    } catch {
    } finally {
      clearTimer(quiet);
      abort.abort();
      if (link === mine) {
        link = null;
        if (mine.open && now() - mine.at >= steadyMs) again.reset();
        const wait = again.next(asked);
        nextTry = now() + wait;
        if (mine.open) {
          news++;
          for (const watch of watches) watch.lost?.(wait);
        }
      }
    }
  }
  return {
    connected: () => link?.open === true,
    watch() {
      if (!watches.size) busy(true);
      const pace = createPace({ firstMs, mostMs, random }), watch = {};
      let seen = -1, readAt = -Infinity, readings = 0;
      watches.add(watch);
      return {
        begin() {
          seen = news;
          readings = now() - readAt < 5e3 ? readings + 1 : 0;
          readAt = now();
          return !link && now() >= nextTry;
        },
        next({ reply, failed = false, askedMs = 0, until = Infinity, stopped = () => false, stoppedMs = 1e3 } = {}) {
          if (askedMs > 0) hold = Math.max(hold, now() + askedMs);
          if (!link && !failed && reply?.changeTicket && now() >= nextTry) void open(reply);
          return new Promise((resolve) => {
            let timer, look, over = false;
            const done = () => {
              over = true;
              clearTimer(timer);
              clearTimer(look);
              watch.wake = watch.lost = void 0;
              resolve();
            };
            const soon = (ms) => {
              clearTimer(timer);
              timer = setTimer(done, Math.max(ms, readAt + (readings > 10 ? busyGapMs : gapMs) - now(), Math.min(hold - now(), until - now() + 200), 0));
            };
            const left = until - now(), listening = link?.open === true && !failed;
            if (!failed) {
              watch.wake = () => soon(0);
              watch.lost = (ms) => soon(Math.min(ms, 2e3) + 50);
            }
            const check = async () => {
              let stop;
              try {
                stop = await stopped();
              } catch {
                stop = true;
              }
              if (over) return;
              if (stop) return done();
              look = setTimer(check, stoppedMs);
            };
            if (listening) pace.reset();
            if (listening && news === seen) {
              if (left < 2147483647) soon(left > 0 ? left + 200 : pace.next());
            } else if (!failed && news !== seen) soon(link ? 0 : Math.min(Math.max(0, nextTry - now()), 2e3) + 50);
            else {
              const wait = pace.next(askedMs);
              soon(left > 0 ? Math.min(left + 200, wait) : wait);
            }
            look = setTimer(check, stoppedMs);
          });
        },
        close() {
          if (!watches.delete(watch)) return;
          watch.wake?.();
          if (!watches.size) {
            const old = link;
            link = null;
            old?.abort.abort();
            busy(false);
          }
        }
      };
    }
  };
}
export {
  createChangeWait
};
