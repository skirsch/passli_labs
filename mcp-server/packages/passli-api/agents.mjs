// Pairs an AI, and lets it make another one with no more rights than its own.
import { base64url, curve, newAgentKeys, publicPart, signingKeyOf } from "./agent-keys.mjs";
import { startLocker, waitForLocker } from "./pairing.mjs";
import { inheritsFrom } from "../agent-key-seal.mjs";
import { createdRecordMessage } from "../created-agent-record.mjs";
import { pairingState, cancelPairing } from "./pairing.mjs";
const cryptoKeysOf = async ({ signingKey }) => ({ privateKey: await signingKeyOf(signingKey), publicKey: await crypto.subtle.importKey("jwk", publicPart(signingKey), curve, true, ["verify"]) });
const resumePairing = async (api, saved) => ({ ...saved, call: await api.unpaired(await cryptoKeysOf(saved.keys)) });
async function startPairing(api, { deviceName, keyLabel, grants = [], unusedDays = null, endsAt = null }) {
  const keys = await newAgentKeys(), signingPublicKey = publicPart(keys.signingKey);
  return { keys, ...await startLocker(api, await cryptoKeysOf(keys), { type: "agent", agent: { deviceId: keys.agentId, deviceName, agentKind: "api", keyLabel, signingPublicKey, encryptionPublicKey: keys.encryptionPublicKey, grants, unusedDays, endsAt } }) };
}
async function waitForPairing(api, { keys, call, path }, options) {
  const { account, agent, keyId, access } = await waitForLocker(api, { call, path }, options);
  if (agent.id !== keys.agentId) throw Error("Passli paired another agent.");
  return { accountId: account.id, accountName: account.name, agentId: agent.id, keyId, access, signingKey: keys.signingKey, encryptionPrivateKey: keys.encryptionPrivateKey };
}
const signWith = async ({ signer, signingKey }, bytes) => signer ? signer.sign(bytes) : crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await signingKeyOf(signingKey), bytes);
async function chatAgentRequest(parent, keys, { name, label, unusedDays = null, now = Date.now() }) {
  const agentId = keys.agentId, own = [{ id: "key-" + crypto.randomUUID(), label, publicKey: publicPart(keys.signingKey), encryptionPublicKey: keys.encryptionPublicKey, addedAt: now }];
  const record = { version: 1, account: parent.accountId, agentId, number: 1, name, kind: "api", keys: own, creator: parent.agentId, chat: true, inherits: await inheritsFrom(parent, { agentId, keys: own }) };
  const signature = await signWith(parent, new TextEncoder().encode(createdRecordMessage(record)));
  return { record, signature: base64url(signature), ...unusedDays === null ? {} : { unusedDays } };
}
export {
  cancelPairing,
  chatAgentRequest,
  newAgentKeys,
  pairingState,
  resumePairing,
  signingKeyOf,
  startPairing,
  waitForPairing
};
