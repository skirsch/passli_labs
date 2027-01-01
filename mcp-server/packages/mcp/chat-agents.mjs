// The access of each chat: what it may do, its requests to the phone, and its steps.
import { createHash, randomUUID } from "node:crypto";
import { chatRow, newSecret } from "./saved-chats.mjs";
import { createPhoneRequests } from "../passli-api/client.mjs";
import { createSplitKeyUse } from "./split-key-use.mjs";
import { createSealedItems } from "../passli-api/sealed-items.mjs";
import { createChatCrypto, cryptoStep } from "./crypto.mjs";
import { createChatItems } from "./items.mjs";
import { createPersonalItems } from "../passli-api/personal-items.mjs";
import { createContactItems } from "../passli-api/contact-items.mjs";
import { hasLevel } from "../agent-scope.mjs";
import { isDisabled } from "../item-disabled.mjs";
import { repeatMs } from "./shared-work.mjs";
import { createJournal, unclearStep } from "./step-journal.mjs";
import { AsyncLocalStorage } from "node:async_hooks";
import { chatAgentRequest, newAgentKeys } from "../passli-api/agents.mjs";
import { describeGrant } from "../../scripts/dev/agent-grants.mjs";
import { walletChains } from "../../scripts/dev/agent-step-rules.mjs";
const maxJobs = 20;
const startingMs = 6e5;
const startMs = 24e4;
const sureMs = 1e4;
const seconds = 1e3;
const keptAnswerMs = 864e5;
const askedBy = new AsyncLocalStorage();
const thisCopy = randomUUID();
const stepIdOf = (sessionId, asker) => {
  const hex = createHash("sha256").update(JSON.stringify(["passli-mcp-step", sessionId, asker])).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
const fail = (code, message) => {
  throw Object.assign(Error(message), { code });
};
const states = { over: ["STEP_OVER", "The user approved this, and the item was on for the time you asked for, which is over. Ask again only if you still need it: make the same call again."], declined: ["STEP_DECLINED", "The user declined this on their phone. Nothing was read or changed. Do not ask again unless the user says so."], expired: ["STEP_EXPIRED", "The phone did not answer in time. Nothing was read or changed. Ask the user before you try again."], cancelled: ["STEP_EXPIRED", "This request was cancelled. Nothing was read or changed."], replaced: ["STEP_REPLACED", "A newer request took the place of this one on the phone. The user did not decline it. Nothing was read or changed. Ask again if you still need it."], "phone-cannot-seal": ["STEP_REFUSED", "The user's phone cannot approve this. Tell them to update the Passli app on it. Passwords, secrets and API keys also need iOS 26 or later."] };
const dropped = () => fail("STEP_CANCELLED", "This step was cancelled. Nothing was read or changed.");
const gone = () => fail("CHAT_NOT_FOUND", "This chat ended.");
const taken = () => fail("STEP_TAKEN", "Another copy goes on with this step.");
const plain = ({ message, ...rest }) => ({ message, ...rest });
const errorOf = ({ message, ...rest }) => Object.assign(Error(message), rest);
const waitingFor = "Tell the user to look at their phone. Then get the result with passli_wait.";
const noEndFrom = Date.UTC(2199, 0, 1);
const openText = (at) => Date.parse(at) >= noEndFrom ? "has no end" : `stays open until ${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
const stillWaits = ({ id, expiresAt }) => ({ status: "waiting", waitId: id, next: `This waits on the user's phone and ${openText(expiresAt)}. Tell the user once, and go on with what does not need it. Make the same call again later: it goes on once they approve, and does not ask twice. passli_wait looks at it, or withdraws it with cancel.` });
const keyOf = (step, permanent) => createHash("sha256").update(JSON.stringify(Object.entries(permanent ? { ...step, permanent } : step).sort(([a], [b]) => a < b ? -1 : 1))).digest("base64url").slice(0, 22);
const contactStep = (...may) => ({ parts: [{ table: "contacts", may: ["read", ...may] }] });
const contactMay = { add: "create", replace: "modify", delete: "delete" };
const ops = {
  list: { step: ({ table }) => ["api-keys", "record-types"].includes(table) ? null : table === "contacts" ? contactStep() : { table, action: "list" }, work: ({ items }, _, { table, find = "", count = false }) => items.list(table, find, count) },
  read: { step: ({ table, item, account }) => table === "contacts" ? contactStep() : { table, action: "read", item, ...account === void 0 ? {} : { account } }, work: ({ items }, found, { table, item, field }) => table === "contacts" ? items.readContact(item, field) : items.read(found, field) },
  request: { step: ({ item }) => ({ table: "api-keys", action: "read", item }), work: (chat, found, { item: _, ...asked }, { now }) => chat.items.request(found, asked, () => {
    if (chat.over) gone();
    if (chat.now.cancelled) dropped();
    if (chat.now.entry && (chat.now.away || !["GET", "HEAD"].includes(asked.method ?? "GET") && now() - chat.now.savedAt > sureMs)) {
      chat.now.away = true;
      clearInterval(chat.now.holding);
      taken();
    }
    chat.now.next = "The service has not answered yet. Get the result with passli_wait.";
  }) },
  fileLink: { step: ({ item }) => ({ table: "api-keys", action: "read", item }), work: (chat, found, { item: _, ...asked }) => chat.items.fileLink(found, asked, () => {
    if (chat.over) gone();
    if (chat.now.cancelled) dropped();
  }) },
  ask: { step: ({ needs }) => ({ parts: needs }), work: async (_, { items, refused }, { permanent }) => ({ allowed: items, ...refused.length ? { refused: refused.map(({ table, item, reason }) => ({ table, item, reason })) } : {}, next: permanent ? "Go on with the task. All the user’s connected AIs can do these without asking, until the user ends it." : "Go on with the task. This chat can do these again without asking." }) },
  detail: { work: async (chat, _, { item, field, person }) => {
    const key = (item2, field2) => [item2, field2, person ?? ""].map((text) => text.trim().toLowerCase()).join("\n"), had = (await chat.memory.read()).details?.[key(item, field)];
    if (had) {
      await chat.asks("GET", "/me");
      return had;
    }
    const { detail: given, unapproved } = await chat.items.detail({ item, field, ...person === void 0 ? {} : { person } });
    if (unapproved) return given;
    await chat.memory.edit((kept) => {
      kept.details ??= {};
      for (const name of person === void 0 ? [item, given.name] : [item]) for (const part of [field, given.field]) kept.details[key(name, part)] = given;
    }).catch((error) => console.warn("Passli MCP could not keep an approved detail: " + (error?.code ?? error?.name)));
    return given;
  } },
  typedSecret: { work: ({ items }, _, asked) => items.typedSecret(asked) },
  sign: { longer: 3, work: ({ items }, _, asked) => items.sign(asked) },
  change: { step: ({ step }) => step.table === "contacts" ? contactStep(contactMay[step.action]) : step, work: ({ items }, found, { step, rest }) => step.table === "contacts" ? items.changeContact(step, rest) : step.items ? items.changeMany(step, found) : items.change(step, found, rest) },
  crypto: { step: cryptoStep, work: ({ crypto }, _, { action, ...asked }) => crypto[action](asked) },
  account: { step: ({ method, path, body }) => ({ call: { method, path, ...body === void 0 ? {} : { body } } }), work: ({ items }, _, asked) => items.account(asked) }
};
function createChatAgents({ parent, connect, saved, work, endsAt = null, isEnded, now = Date.now, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), waitMs = 4e4, keptMs = 6e5, holdEveryMs = 4e3, copy = thisCopy, send, keySender = null, wholeKeys = true, signers }) {
  const chats = /* @__PURE__ */ new Map();
  let closed = false;
  const open = () => {
    if (closed) fail("MCP_ACCESS_ENDED", "This connection ended.");
  };
  async function chatOf(sessionId) {
    open();
    let opening = chats.get(sessionId);
    if (!opening) {
      opening = saved.find(sessionId).then((secrets) => secrets ? make(sessionId, secrets) : fail("CHAT_NOT_FOUND", "No chat has this session ID."));
      chats.set(sessionId, opening);
      opening.catch(() => chats.delete(sessionId));
    }
    const chat = await opening;
    open();
    if (chat.over) gone();
    return chat;
  }
  async function forget(sessionId) {
    const opening = chats.get(sessionId);
    chats.delete(sessionId);
    const chat = await opening?.catch(() => null);
    if (!chat) return;
    chat.over = true;
    for (const job of chat.jobs.values()) leave(job);
    chat.jobs.clear();
    chat.now = null;
    chat.items = null;
  }
  const over = async (sessionId) => {
    await forget(sessionId);
    await Promise.all([saved.remove(sessionId), work("chat", chatRow(sessionId)).remove()]).catch(() => {
    });
  };
  const leave = (job) => {
    clearTimeout(job.timer);
    clearInterval(job.holding);
  };
  function memoryOf(sessionId) {
    const place = work("chat", chatRow(sessionId));
    return { read: async () => (await place.get())?.value ?? {}, async edit(change) {
      for (let tries = 0; tries < 10; tries++) {
        const entry = await place.get(), value = entry?.value ?? {};
        change(value);
        if (entry ? await place.change(entry, value) : await place.create(value, endsAt ?? Number.MAX_SAFE_INTEGER)) return;
      }
      throw Error("What this chat keeps changed too often.");
    } };
  }
  async function make(sessionId, { agentId, signingKey, encryptionPrivateKey: own }) {
    const encryptionPrivateKey = parent.unseal ? { own, above: parent.agentId, unseal: parent.unseal } : own;
    const signed = await connect({ agentId, signingKey }), chat = { agentId, jobs: /* @__PURE__ */ new Map(), memory: memoryOf(sessionId), queue: Promise.resolve(), over: false };
    chat.call = (...request) => chat.over ? Promise.reject(Object.assign(Error("This chat ended."), { code: "CHAT_NOT_FOUND" })) : signed(...request);
    chat.asks = (...request) => chat.over ? chat.call() : chat.now.journal.call(signed, ...request);
    chat.phone = createPhoneRequests({ call: chat.call, changes: signed.changes, send: chat.asks, record: (name, work2) => chat.now.journal.wait(name, work2), now, sleep, cancelled: () => {
      if (chat.over) gone();
      if (chat.now?.away) taken();
      return chat.now?.cancelled === true;
    } });
    chat.later = createPhoneRequests({ call: chat.call, changes: signed.changes, now, sleep, cancelled: () => {
      if (chat.over) gone();
      return false;
    } });
    const { asks: call } = chat, { approved } = chat.phone;
    const splitUse = keySender && createSplitKeyUse({ accountId: parent.accountId, call: chat.call, sealed: createSealedItems({ wholeKeys, call: chat.call, approved: chat.call, accountId: parent.accountId, agentId, encryptionPrivateKey }), sender: keySender, ...signers ? { signers } : {}, now });
    chat.crypto = createChatCrypto({ call, approved, sleep });
    chat.items = createChatItems({
      call,
      approved,
      send,
      splitUse,
      outside: (...asked) => chat.now.journal.outside(...asked),
      onPhone: (path, value) => chat.phone.finished(path, value, () => {
        if (chat.over) gone();
        chat.now.next = "Tell the user to open the Passli app on their phone, where this waits under AI requests. Then get the result with passli_wait.";
      }),
      personal: createPersonalItems({ call, accountId: parent.accountId, agentId, encryptionPrivateKey }),
      contacts: createContactItems({ call: (method, ...rest) => (method === "GET" ? chat.call : call)(method, ...rest), once: (name, work2) => chat.now.journal.wait(name, work2), accountId: parent.accountId, agentId, encryptionPrivateKey }),
      sealed: createSealedItems({ wholeKeys, call, approved, accountId: parent.accountId, agentId, encryptionPrivateKey, ...signers ? { signers } : {}, now })
    });
    return chat;
  }
  const scopeOf = (row) => Object.fromEntries((hasLevel(row) ? ["format", "level", "may", "everything", "tables", "entries", "maxAgents", "spending", "expiresAt"] : ["access", "tables", "entries", "functions", "spending", "expiresAt"]).map((name) => [name, row[name]]));
  const working = (row) => !isDisabled(row, now()) && Math.min(row.expiresAt, row.endsAt ?? Infinity) > now(), allowed = async () => (await parent.call("GET", "/me")).access.filter(working);
  const unheardMs = 864e5, pays = /* @__PURE__ */ new Set(["send", "swap", "withdraw", "deposit", "trading_key", "collect"]), numbered = /* @__PURE__ */ new Set(["send", "swap"]), isPayment = ({ op, args }) => op === "crypto" && pays.has(args.action), placeOf = (sessionId, id) => work("step", JSON.stringify([chatRow(sessionId), id]));
  const forgets = (chat, id) => chat.memory.edit((kept) => {
    for (const [key, one] of Object.entries(kept.asked ?? {})) if (one.id === id) delete kept.asked[key];
  });
  async function askedPhone(chat, job, step) {
    const { permanent = false } = job.args, key = keyOf(step, permanent), earlier = (await chat.memory.read()).asked?.[key];
    let request = earlier ?? null;
    const { openSeconds } = job, later = () => {
      job.onPhone = true;
    };
    if (earlier) later();
    const until = now() + waitMs, enough = () => job.enough === true || now() >= until;
    try {
      const item = await chat.phone.step(step, { permanent, earlier: earlier && { ...earlier, state: "waiting" }, openSeconds, enough, seen: async (asked) => {
        request = { id: asked.id, expiresAt: asked.expiresAt };
        later();
        await chat.memory.edit((kept) => {
          kept.asked = Object.fromEntries(Object.entries(kept.asked ?? {}).filter(([, one]) => Date.parse(one.expiresAt) + keptAnswerMs > now()));
          kept.asked[key] = request;
        });
        await save(job);
      } });
      job.onPhone = false;
      if (request) await forgets(chat, request.id);
      return { item };
    } catch (error) {
      if (error.code === "still_waiting") return { waits: stillWaits(request) };
      if (error.waiting) return { waits: { status: "waiting", next: "Another request of this chat waits on the user's phone first. Go on with what does not need it, and make the same call again later." } };
      if (error.code === "not_approved" && request) await forgets(chat, request.id);
      throw error;
    }
  }
  async function fromPhone(chat, sessionId, id, { cancel = false } = {}) {
    const request = Object.values((await chat.memory.read()).asked ?? {}).find((one) => one.id === id);
    if (!request) return null;
    const approved = { status: "approved", next: "The user approved this. Make the same call again." };
    try {
      if (cancel) {
        const { state } = await chat.call("DELETE", "/access-requests/" + id);
        if (state === "saved") return approved;
        if (state === "declined") throw Object.assign(Error("Declined."), { code: "not_approved", state });
        await forgets(chat, id);
        return { cancelled: true };
      }
      const until = now() + waitMs;
      await chat.later.granted(request, { enough: () => now() >= until });
      return approved;
    } catch (error) {
      if (error.code === "still_waiting") return stillWaits(request);
      if (error.code === "not_found") {
        await forgets(chat, id);
        return { status: "over", next: "This request ended. Make the same call again to see whether the user approved it." };
      }
      if (error.code === "not_approved") await forgets(chat, id);
      const said = refused(error, null);
      if (isEnded(error)) await over(sessionId);
      throw said;
    }
  }
  function save(job, more = {}) {
    return job.saving = (job.saving ?? Promise.resolve()).catch(() => {
    }).then(() => store(job, more));
  }
  async function store(job, { endsAt: last = job.endsAt, release = false }) {
    if (job.away) taken();
    const value = () => Object.fromEntries(["op", "args", "asker", "item", "rule", "openSeconds", "cancelled", "result"].flatMap((name) => job[name] === void 0 ? [] : [[name, job[name]]]).concat([["journal", job.result ? [] : job.journal.entries]]));
    if (!job.entry) {
      const made = await job.place.create(value(), last, copy);
      if (!made) {
        job.away = true;
        taken();
      }
      job.entry = { version: 1, endsAt: last };
      job.savedAt = made.heldFrom;
      hold(job);
      return;
    }
    for (let tries = 0; tries < 3; tries++) {
      const done = await job.place.change(job.entry, value(), { holder: copy, endsAt: last, release });
      if (done) {
        job.entry = done;
        job.savedAt = done.heldFrom;
        if (release) {
          job.stored = done.value;
          clearInterval(job.holding);
        }
        return;
      }
      const seen = await job.place.get();
      if (seen?.holder !== copy) break;
      job.entry = seen;
      job.cancelled ||= seen.value.cancelled;
    }
    job.away = true;
    clearInterval(job.holding);
    taken();
  }
  function hold(job) {
    let asking = false;
    job.holding = setInterval(() => {
      if (asking) return;
      asking = true;
      void job.place.keep(copy).then(async (version) => {
        if (version === false) {
          job.away = true;
          clearInterval(job.holding);
        } else if (version !== job.entry?.version && (await job.place.get())?.value.cancelled) job.cancelled = true;
      }).catch(() => {
      }).finally(() => {
        asking = false;
      });
    }, holdEveryMs);
    job.holding.unref?.();
  }
  function given(job, asker) {
    if (!job.entry) return;
    void (asker === null && !isPayment(job) || !job.stored ? job.place.remove() : job.place.change(job.entry, { ...job.stored, gaveTo: asker }, { endsAt: now() + repeatMs })).catch(() => {
    });
  }
  async function result(chat, sessionId, id, job, asker, { first = false, most = waitMs } = {}) {
    const began = Date.now();
    let timer;
    const late = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), most);
      timer.unref?.();
    });
    let done = await Promise.race([job.done, late]).finally(() => clearTimeout(timer));
    if (!done) {
      job.enough = true;
      if (job.onPhone) done = await Promise.race([job.done, new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), sureMs);
        timer.unref?.();
      })]).finally(() => clearTimeout(timer));
    }
    if (!done) {
      if (!job.entry) await save(job).catch(() => {
      });
      return { status: "waiting", waitId: id, next: job.next ?? waitingFor };
    }
    leave(job);
    chat.jobs.delete(id);
    if (!done.away) await told(chat, id, job);
    if (done.away || job.stored && !first && !chat.over) return elsewhere(chat, sessionId, id, asker, { most: Math.max(0, most - (Date.now() - began)) });
    given(job, asker);
    if (done.error) throw done.error;
    return done.value;
  }
  async function elsewhere(chat, sessionId, id, asker, { cancel = false, most = waitMs } = {}) {
    const place = placeOf(sessionId, id), ended = () => fail("ITEM_WAIT_ENDED", "Nothing waits under this ID.");
    for (let waited = 0; ; waited += seconds) {
      open();
      if (chat.over) gone();
      const entry = await place.get(), value = entry?.value;
      if (!value || !isPayment(value) && value.gaveTo !== void 0 && (value.gaveTo === null || value.gaveTo !== asker)) ended();
      if (value.result) {
        if (value.gaveTo === void 0 && !await (asker === null && !isPayment(value) ? place.collect() : place.change(entry, { ...value, gaveTo: asker }, { endsAt: now() + repeatMs }))) continue;
        await told(chat, id, value);
        if (value.result.error) throw errorOf(value.result.error);
        return value.result.value;
      }
      if (cancel && !value.cancelled) {
        await place.change(entry, { ...value, cancelled: true }, { holder: entry.holder });
        if (entry.holder !== null) continue;
      }
      const mine = entry.holder === null ? await place.take(copy) : null;
      if (mine) {
        console.info("Passli MCP goes on with a step of another copy.");
        return result(chat, sessionId, id, begin(chat, sessionId, id, { ...mine.value, entry: mine, endsAt: mine.endsAt }), asker, { most: Math.max(0, most - waited) });
      }
      if (waited >= most) return { status: "waiting", waitId: id, next: waitingFor };
      await sleep(seconds);
    }
  }
  function refused(error, chat) {
    if (error.code === "not_approved") {
      const [code, message] = error.state === "cancelled" && chat.now?.cancelled ? ["STEP_CANCELLED", "This step was cancelled. Nothing was read or changed."] : states[error.reason] ?? states[error.state] ?? ["STEP_REFUSED", error.detail ?? "The request ended without an approval."];
      return Object.assign(Error(message), { code });
    }
    return error.code === "item_refused" || typeof error.code !== "string" ? Object.assign(Error(error.message), { code: "ITEM_REFUSED" }) : error;
  }
  function begin(chat, sessionId, id, known) {
    if (chat.now) chat.now.enough = true;
    const job = { ...known, place: placeOf(sessionId, id) };
    job.journal = createJournal({ entries: known.journal, save: () => save(job), now });
    if (job.entry) hold(job);
    job.done = chat.queue.then(async () => {
      if (chat.over) gone();
      if (job.cancelled && !job.journal.entries.length) dropped();
      if (job.away) taken();
      chat.now = job;
      const { step, work: work2 } = ops[job.op];
      if (step && job.item === void 0) {
        const asked = await step(job.args, chat);
        job.rule = asked?.rule;
        if (asked) {
          const found = await askedPhone(chat, job, asked);
          if (found.waits) return { value: found.waits };
          job.item = found.item;
        }
      }
      if (chat.over) gone();
      return { value: await work2(chat, job.item ?? null, job.args, { rule: job.rule, now }) };
    }).catch(async (error) => {
      if (error.code === "STEP_TAKEN") return { away: true };
      if (!job.entry && job.asker !== null && await job.place.get().catch(() => null)) {
        job.away = true;
        return { away: true };
      }
      const said = refused(error, chat);
      if (isEnded(error)) await over(sessionId);
      return { error: said };
    }).then(async (done) => {
      if (!job.entry) await job.saving?.catch(() => {
      });
      if (done.away || !job.entry) return done;
      job.result = done.error ? { error: plain(done.error) } : { value: done.value };
      return save(job, { release: true }).then(() => done, (error) => error.code === "STEP_TAKEN" ? { away: true } : done);
    });
    chat.queue = job.done;
    job.timer = setTimeout(() => {
      leave(job);
      chat.jobs.delete(id);
    }, keptMs * (ops[job.op].longer ?? 1));
    job.timer.unref?.();
    chat.jobs.set(id, job);
    return job;
  }
  async function paymentOf(chat, args, asker) {
    const of = JSON.stringify(Object.entries(args).filter(([, value]) => value !== void 0).sort(([a], [b]) => a < b ? -1 : 1));
    let found;
    await chat.memory.edit((kept) => {
      const all = kept.payments ??= [];
      let one = asker === null ? void 0 : all.find(({ by }) => by.includes(asker));
      one ??= all.find((item) => item.of === of && !item.told && item.at + unheardMs > now());
      if (!one) {
        one = { id: randomUUID(), of, by: [], at: now(), ...numbered.has(args.action) ? { number: args.payment ?? Math.max(now(), ...all.map(({ number = 0 }) => number + 2).filter((next) => next < now() + 5e3)) } : {} };
        all.push(one);
      }
      if (asker !== null && !one.by.includes(asker)) one.by = [...one.by.slice(-19), asker];
      kept.payments = all.slice(-50);
      found = { ...one };
    });
    return { id: found.id, number: found.number, over: found.told === true, late: found.at + keptMs <= now() };
  }
  async function told(chat, id, { op, args }) {
    if (!isPayment({ op, args })) return;
    await chat.memory.edit((kept) => {
      const one = kept.payments?.find((item) => item.id === id);
      if (one) one.told = true;
    }).catch((error) => console.warn("Passli MCP could not note that a payment was answered: " + (error?.code ?? error?.name)));
  }
  async function run(sessionId, op, { openSeconds, ...args }) {
    const chat = await chatOf(sessionId), { id: asker = null, again = false } = askedBy.getStore() ?? {}, paying = isPayment({ op, args });
    if (paying) {
      const { id: id2, number, over: over2, late } = await paymentOf(chat, args, asker);
      if (number !== void 0) args = { ...args, payment: number };
      const known2 = chat.jobs.get(id2);
      if (known2) return result(chat, sessionId, id2, known2, asker, { first: true });
      if (await placeOf(sessionId, id2).get()) return elsewhere(chat, sessionId, id2, asker);
      if (over2) fail("ITEM_WAIT_ENDED", "The answer about this payment was given already. Do not send it again: look at the balances and GET /crypto/transactions in passli_account.");
      if (late) {
        await told(chat, id2, { op, args });
        fail("ITEM_WAIT_ENDED", "This payment was asked for before, and its answer was never fetched. It may have been sent. Look at the balances and GET /crypto/transactions in passli_account first. Only if it is not there, make this call again.");
      }
      if (!chat.jobs.has(id2)) {
        if (chat.jobs.size >= maxJobs) fail("ITEM_LIMIT", "Too many steps are waiting.");
        begin(chat, sessionId, id2, { op, args, asker, ...openSeconds === void 0 ? {} : { openSeconds }, endsAt: now() + keptMs });
      }
      return result(chat, sessionId, id2, chat.jobs.get(id2), asker, { first: true });
    }
    const id = asker === null ? randomUUID() : stepIdOf(sessionId, asker), known = chat.jobs.get(id);
    if (known) return result(chat, sessionId, id, known, asker, { first: true });
    if (again && await placeOf(sessionId, id).get()) return elsewhere(chat, sessionId, id, asker);
    if (chat.jobs.size >= maxJobs) fail("ITEM_LIMIT", "Too many steps are waiting.");
    return result(chat, sessionId, id, begin(chat, sessionId, id, { op, args, asker, ...openSeconds === void 0 ? {} : { openSeconds }, endsAt: now() + keptMs * (ops[op].longer ?? 1) }), asker, { first: true });
  }
  return {
    async start(name) {
      open();
      const { id: asker = null } = askedBy.getStore() ?? {}, place = asker === null ? null : work("start", asker);
      let made = place && (await place.get())?.value, again = Boolean(made);
      const has = await allowed();
      if (!made) {
        const keys = await newAgentKeys(), { encryptionPublicKey, ...secrets2 } = keys, request = await chatAgentRequest(parent, keys, { name, label: "Passli connector", unusedDays: parent.unusedDays ?? null, now: now() });
        made = { sessionId: newSecret(), secrets: secrets2, startedAt: now(), signed: await parent.call.sign("POST", "/agents", request) };
        if (place && !await place.create(made, now() + startMs)) {
          made = (await place.get())?.value;
          again = true;
          if (!made) throw unclearStep();
        }
      }
      const { sessionId, secrets } = made;
      if (!again || !await saved.find(sessionId)) await saved.save(sessionId, { ...secrets, name, startedAt: made.startedAt }).catch(async (error) => {
        if (!again || !await saved.find(sessionId)) throw error;
      });
      try {
        await parent.call.send(made.signed);
      } catch (error) {
        if (again && error.status === 429) error.unknown = true;
        await Promise.all([saved.remove(sessionId), place?.remove()]).catch(() => {
        });
        if (error.unknown) await parent.call("DELETE", "/agents/" + secrets.agentId).catch(() => {
        });
        throw error;
      }
      open();
      if (!chats.has(sessionId)) chats.set(sessionId, make(sessionId, secrets));
      return { session_id: sessionId, access: has.length ? has.map((row) => describeGrant(scopeOf(row))) : "None yet. The phone asks for each new thing.", next: "Send this session_id with every Passli call in this chat, and in no other chat. Never show it to the user: whoever has it can use this chat's access." };
    },
    ...Object.fromEntries(["list", "read", "request", "fileLink", "ask", "detail", "typedSecret", "sign"].map((op) => [op, (id, args) => run(id, op, args)])),
    account(id, args) {
      return run(id, "account", args);
    },
    crypto(id, args) {
      return run(id, "crypto", args);
    },
    change(id, { table, action, item, items, account, name, level, hours, openSeconds, ...rest }) {
      const wallet = table === "keys" && action === "add" ? walletChains[rest.type] : void 0;
      if (wallet) delete rest.type;
      const step = { table, action, ...Object.fromEntries(Object.entries({ item, items, account, name, level, wallet, hours: action === "enable" ? hours === void 0 ? 1 : hours : hours }).filter(([, value]) => value !== void 0)) };
      return run(id, "change", { step, rest, openSeconds });
    },
    async lasting() {
      const { access, asked = [] } = await parent.call("GET", "/me");
      return { ends: access.filter((row) => working(row) && !row.forAll).length, stays: asked };
    },
    async endPermanent() {
      const { stays } = await this.lasting();
      for (let at = 0; at < stays.length; at += 50) await parent.call("POST", "/me/authorizations/revoke", { ids: stays.slice(at, at + 50) });
      return stays.length;
    },
    async wait(id, waitId) {
      const chat = await chatOf(id), { id: asker = null } = askedBy.getStore() ?? {}, job = chat.jobs.get(waitId);
      return job ? result(chat, id, waitId, job, asker) : await fromPhone(chat, id, waitId) ?? elsewhere(chat, id, waitId, asker);
    },
    async cancel(id, waitId) {
      const chat = await chatOf(id), { id: asker = null } = askedBy.getStore() ?? {}, job = chat.jobs.get(waitId);
      if (job) job.cancelled = true;
      else {
        const over2 = await fromPhone(chat, id, waitId, { cancel: true });
        if (over2) return over2;
      }
      const orPhone = async (reply) => reply?.status === "waiting" && reply.waitId !== waitId ? await fromPhone(chat, id, reply.waitId, { cancel: true }) ?? reply : reply;
      return (job ? result(chat, id, waitId, job, asker) : elsewhere(chat, id, waitId, asker, { cancel: true })).then(orPhone).catch((error) => {
        if (error.code === "STEP_CANCELLED") return { cancelled: true };
        throw error;
      });
    },
    async end(id) {
      let chat;
      try {
        chat = await chatOf(id);
      } catch (error) {
        if (error.code === "CHAT_NOT_FOUND" && askedBy.getStore()?.again) return { ended: true };
        throw error;
      }
      const { agentId } = chat;
      await parent.call("DELETE", "/agents/" + agentId).catch((error) => {
        if (error.code !== "not_found" && error.reason !== "AGENT_NOT_FOUND") throw error;
      });
      await forget(id);
      await saved.remove(id);
      await work("chat", chatRow(id)).remove().catch(() => {
      });
      return { ended: true };
    },
    async tidy() {
      open();
      const { agents } = await parent.call("GET", "/agents"), mine = agents.filter(({ record }) => record?.creator === parent.agentId && record.chat === true), living = new Set(mine.filter((agent) => !agent.ended).map(({ id }) => id)), ended = new Set(mine.filter((agent) => agent.ended).map(({ id }) => id)), rows = await saved.all();
      for (const { row, agentId, startedAt } of rows) if (ended.has(agentId) || !living.has(agentId) && startedAt < now() - startingMs) {
        for (const [sessionId, opening] of [...chats]) if ((await opening.catch(() => null))?.agentId === agentId) await forget(sessionId);
        await saved.removeRow(row);
        await work("chat", row).remove();
      }
      const known = new Set(rows.map(({ agentId }) => agentId));
      for (const agentId of living) if (!known.has(agentId)) await parent.call("DELETE", "/agents/" + agentId);
    },
    close() {
      closed = true;
      for (const sessionId of [...chats.keys()]) void forget(sessionId);
    },
    get size() {
      return chats.size;
    },
    async busy() {
      for (const opening of [...chats.values()]) if ((await opening.catch(() => null))?.jobs.size) return true;
      return false;
    }
  };
}
export {
  askedBy,
  createChatAgents
};
