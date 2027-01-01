// Crypto for a chat: limits, balances, send and swap, through Passli's public API.
const crypto = "/crypto/";
const sharedWallets = crypto + "shared-wallets";
const onPage = "Ask the user to open passli.app, Authorizations, Crypto by AIs, and turn it on for this AI. You cannot turn it on, and the phone is not asked for it.";
const cryptoActions = Object.freeze(["status", "send", "swap", "withdraw", "deposit", "continue", "stop", "trading_key", "collect"]);
const refuse = (message) => {
  throw Object.assign(Error(message), { code: "ITEM_REFUSED" });
};
const going = (operation) => ["running", "pending"].includes(operation?.status);
const takes = { status: [], send: ["asset", "to", "amount", "purpose", "payment", "new_account_fee", "from"], swap: ["asset", "to", "amount", "payment"], withdraw: ["to", "amount"], deposit: [], continue: ["id"], stop: ["id"], trading_key: ["request"], collect: ["request"] };
const needs = { send: ["asset", "to", "amount", "purpose"], swap: ["asset", "to", "amount"], withdraw: ["to", "amount"], continue: ["id"], stop: ["id"], trading_key: ["request"], collect: ["request"] };
function checkCrypto({ action, ...args }) {
  const given = Object.keys(args).filter((name) => args[name] !== void 0 && !["openSeconds", "profile"].includes(name)), wrong = given.find((name) => !takes[action].includes(name)), missing = (needs[action] ?? []).filter((name) => args[name] === void 0);
  if (wrong) refuse(`${action} takes no ${wrong}.`);
  if (action === "trading_key" && args.profile !== void 0) refuse("trading_key takes no profile.");
  if (missing.length) refuse(`${action} also needs ${missing.join(" and ")}.`);
}
const cryptoStep = ({ action, profile }) => action === "status" ? { call: { method: "GET", path: crypto + "balances" + query(profile) } } : null;
const removes = ({ params }) => {
  const typed = typeof params?.[1] === "string" ? JSON.parse(params[1]) : params?.[1];
  return /^0x0{40}$/i.test(typed?.message?.agentAddress ?? "");
};
const query = (profile) => profile === void 0 ? "" : "?profile=" + profile;
function createChatCrypto({ call, approved, sleep }) {
  const known = (promise) => promise.catch((error) => {
    if (error.code === "crypto_off" || error.reason === "CRYPTO_OFF") refuse("Crypto is off for this AI. " + onPage);
    throw error;
  });
  const once = (path, body) => known(approved("POST", path, body)).catch((error) => {
    if (error.code !== "changed") throw error;
    return known(approved("POST", path, body));
  });
  const pay = async (path, body) => {
    try {
      return await once(path, body);
    } catch (error) {
      if (error.unknown || ["TRANSFER_UNCONFIRMED", "SWAP_UNCONFIRMED"].includes(error.reason)) refuse(`Passli does not know whether this went through. It may have been sent. Do not start a new one: make this call again within 10 minutes with payment: ${body.payment}, which never pays twice, or look at the balances and GET /crypto/transactions in passli_account.`);
      throw error;
    }
  };
  const ready = async () => {
    const limits = await call("GET", crypto + "limits");
    if (limits.on === false) refuse("Crypto is off for this AI. " + onPage);
  };
  const left = async () => known(call("GET", crypto + "limits")).catch(() => void 0);
  const shown = async (result, limits = left()) => {
    const said = await limits;
    return { ...result, ...said ? { limits: said } : {} };
  };
  async function follow(operation) {
    const waits = [1e3, 2e3, 4e3, 8e3].values();
    for (let tries = 0; tries < 5 && going(operation); tries++) {
      const before = operation;
      ({ operation } = await known(approved("POST", `${crypto}usdc/${encodeURIComponent(operation.id)}/advance`, {})));
      if (operation.error || before.status === "pending" && operation.status === "pending" && before.stage === operation.stage) break;
      const wait = waits.next().value;
      if (wait && going(operation)) await sleep(wait);
    }
    return shown({ transfer: operation, ...going(operation) ? { next: `This is still running. Call continue with id ${operation.id} in a minute. Do not start another one.` } : {} });
  }
  return {
    async status({ profile }) {
      const limits = await left(), { address, balances, ...rest } = await call("GET", crypto + "balances" + query(profile));
      const { operation } = await call("GET", crypto + "usdc" + query(profile)).catch(() => ({})), { friends = [] } = limits?.on ? await call("GET", sharedWallets).catch(() => ({})) : {};
      return { limits: limits ?? "unknown", ...limits?.on === false ? { next: onPage } : {}, address, balances, ...rest, ...operation ? { usdcTransfer: operation } : {}, ...friends.length ? { sharedByFriends: friends } : {} };
    },
    async send({ from, asset, to, amount, purpose, payment, new_account_fee, profile }) {
      if (from !== void 0) return fromFriend({ from, asset, to, amount, purpose, payment, new_account_fee, profile });
      await ready();
      const number = payment, at = profile === void 0 ? {} : { profile };
      const recipient = await call("POST", crypto + "recipients/search", { to, ...at });
      if (recipient.activationRequired && !new_account_fee) return { sent: false, recipient, next: "This recipient is new at Hyperliquid, so the sender pays 1 USDC more. Tell the user, and if they agree send it with new_account_fee: true." };
      const answer = await pay(crypto + "payments", { payment: number, to, asset, amount, purpose, ...recipient.activationRequired ? { activationConsent: { receiverId: recipient.recipientId, tokenId: asset, size: amount, feeUsdc: "1" } } : {}, ...at });
      return shown({ sent: true, payment: number, to: recipient.alias ?? to, ...answer });
    },
    async swap({ asset, to, amount, payment, profile }) {
      await ready();
      const number = payment, answer = await pay(crypto + "swaps", { payment: number, from: asset, to, amount, ...profile === void 0 ? {} : { profile } }), done = answer.swap?.status === "completed";
      return shown({ swapped: done, payment: number, ...answer, ...done ? {} : answer.swap?.nothingSent ? { next: "Nothing was sold or bought, and nothing was sent." } : { next: "This swap is not complete: it may be sold but not bought. Look at the balances before you do anything else, and tell the user." } });
    },
    async withdraw({ to, amount, profile }) {
      return move({ direction: "withdraw", amount, destination: to, ...profile === void 0 ? {} : { profile } });
    },
    async deposit({ profile }) {
      return move({ direction: "deposit", ...profile === void 0 ? {} : { profile } });
    },
    async continue({ id }) {
      const { operation } = await known(approved("POST", `${crypto}usdc/${encodeURIComponent(id)}/advance`, {}));
      return follow(operation);
    },
    async trading_key({ request }) {
      await ready();
      const answer = await once(crypto + "trading-keys", { action: request });
      return shown({ ...answer, next: removes(request) ? "With this signature the program is removed at Hyperliquid once it is sent there." : "The key can now trade by itself until the user removes it at Hyperliquid. Turning crypto off here does not stop it. Tell the user." });
    },
    async collect({ request, profile }) {
      await ready();
      return shown(await once(crypto + "pull-payments", { authorization: request, ...profile === void 0 ? {} : { profile } }));
    },
    async stop({ id }) {
      return known(call("POST", `${crypto}usdc/${encodeURIComponent(id)}/cancel`, {}));
    }
  };
  async function fromFriend({ from, asset, to, amount, purpose, payment, new_account_fee, profile }) {
    await ready();
    let { id, state, reason } = await pay(sharedWallets + "/payments", { payment, friend: from, to, asset, amount, purpose, ...new_account_fee ? { newAccountFee: true } : {}, ...profile === void 0 ? {} : { profile } });
    for (const wait of [1e3, 2e3, 4e3]) {
      if (state !== "working") break;
      await sleep(wait);
      const { friends = [] } = await call("GET", sharedWallets).catch(() => ({})), found = friends.flatMap(({ payments }) => payments).find((one) => one.id === id);
      if (found) ({ state, reason } = found);
    }
    const next = { working: "It is on its way. Look with status in a minute.", asks: "Their friend, who owns the wallet, must approve this within a day. Look with status.", unknown: "It may have been sent. Look at the recipient before anything else, and tell the user." }[state];
    return shown({ sent: state === "sent", payment, state, ...reason ? { reason } : {}, ...next ? { next: next + " Do not send it again." } : {} });
  }
  async function move(asked) {
    await ready();
    const quote = await known(call("POST", crypto + "usdc/quotes", asked)), { operation } = quote;
    if (operation?.status !== "quoted") return { started: false, ...quote, ...going(operation) ? { next: `Another USDC transfer is running. Call continue with id ${operation.id} first.` } : {} };
    return follow((await known(approved("POST", `${crypto}usdc/${encodeURIComponent(operation.id)}/start`, {}))).operation);
  }
}
export {
  checkCrypto,
  createChatCrypto,
  cryptoActions,
  cryptoStep
};
