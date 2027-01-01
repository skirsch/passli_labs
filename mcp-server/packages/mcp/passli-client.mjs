// One connection of an AI app to Passli: pairing it, and using it.
import { createPassliApi, passliApiOrigin } from "../passli-api/client.mjs";
import { cancelPairing, pairingState, resumePairing, signingKeyOf, startPairing, waitForPairing } from "../passli-api/agents.mjs";
import { isDeepStrictEqual } from "node:util";
import { openingSecretOf } from "../opening-key.mjs";
import { createChatAgents } from "./chat-agents.mjs";
const isEnded = (error) => ["pairing_ended", "MCP_ACCESS_ENDED"].includes(error?.code);
const keyLabel = "Passli connector";
function createPassliClient({ apiOrigin = passliApiOrigin, testOnlyLoopback = false, chatOptions = {}, ...options } = {}) {
  const origin = new URL(apiOrigin);
  if (origin.origin !== apiOrigin || origin.username || origin.password || origin.protocol !== "https:" && !(testOnlyLoopback && origin.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname))) throw Error("A fixed HTTPS Passli API origin is required.");
  const api = createPassliApi({ origin: apiOrigin, slowWaits: 1, ...options }), { now, sleep } = api;
  const keyFor = ({ signer, signingKey }) => signer ?? signingKeyOf(signingKey);
  const ender = async (secrets) => {
    const { accountId, agentId } = secrets, call = api.paired({ accountId, agentId, privateKey: await keyFor(secrets) });
    return () => call("DELETE", "/me");
  };
  return {
    keyOf: async ({ accountId, agentId, signer, openingSecret }) => (await api.paired({ accountId, agentId, privateKey: signer, openingSecret })("GET", "/me")).keyId,
    async begin({ name, grants = [], endsAt = null, unusedDays = null }) {
      const { call, ...pending } = await startPairing(api, { deviceName: name, keyLabel, grants, endsAt });
      return { ...pending, grants, unusedDays };
    },
    async wait(pending, options2) {
      const { access, accountName, ...secrets } = await waitForPairing(api, await resumePairing(api, pending), options2);
      if (!isDeepStrictEqual(access.map(({ id, ...scope }) => scope), pending.grants)) {
        await ender(secrets).then((end) => end()).catch(() => {
        });
        throw Error("Passli gave another access than was asked for.");
      }
      return { accountName, secrets: { ...secrets, unusedDays: pending.unusedDays } };
    },
    state: async (pending) => pairingState(await resumePairing(api, pending)),
    cancel: async (pending) => cancelPairing(await resumePairing(api, pending)),
    async open(secrets, { endsAt = null, saved, work }) {
      const signed = async (keys) => {
        const { agentId, signingKey, openingSecret } = keys;
        const call2 = api.paired({ accountId: secrets.accountId, agentId, privateKey: await keyFor(keys), openingSecret: openingSecret ?? await openingSecretOf(signingKey) });
        const timely = (work2) => async (...request) => {
          if (endsAt !== null && endsAt <= now()) throw Object.assign(Error("Connect this AI again."), { code: "MCP_ACCESS_ENDED" });
          return work2(...request);
        };
        return Object.assign(timely(call2), { sign: timely(call2.sign), send: timely(call2.send), changes: call2.changes });
      }, call = await signed(secrets);
      const onlyEnded = (promise) => promise.then(() => {
      }, (error) => {
        if (isEnded(error)) throw error;
      });
      const chats = createChatAgents({ parent: { ...secrets, call }, connect: signed, saved, work, endsAt, isEnded, now, sleep, ...chatOptions });
      return {
        agentId: secrets.agentId,
        call,
        chats,
        end: await ender(secrets),
        verify: () => onlyEnded(call("GET", "/me")),
        tidy: () => onlyEnded(chats.tidy())
      };
    }
  };
}
export {
  createPassliClient,
  isEnded
};
