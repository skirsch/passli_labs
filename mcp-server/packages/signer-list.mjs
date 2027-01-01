// Checks the signed list of Passli's valid signers.
import { BUILT_IN_SIGNER_LIST, SIGNER_LIST_KEYS } from "./signer-list-key.mjs";
import { decode64, encode64 } from "./identity-protocol/encoding.mjs";
import { sha256 } from "@noble/hashes/sha256";
import { frame, signerKeyName } from "./signer-unlock.mjs";
import { ml_dsa87 } from "@noble/post-quantum/ml-dsa.js";
const SIGNER_LIST_FORMAT = "passli.account-signer-list.v2";
const LIST_PUBLIC_KEY_BYTES = 2592;
const LIST_SIGNATURE_BYTES = 4627;
const listFields = ["format", "keyId", "number", "signature", "signers"];
const mostSigners = 50;
const fail = (message, code) => {
  throw Object.assign(Error(message), { code });
};
const onlyFields = (value, names) => !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).sort().join() === names.join();
const listMessage = (list) => frame(SIGNER_LIST_FORMAT, String(list.number), list.keyId, String(list.signers.length), ...list.signers.flatMap(({ hostId, key, statementKey }) => [hostId, decode64(key, 32), decode64(statementKey, 32)]));
const validList = (list) => Number.isSafeInteger(list.number) && list.number > 0 && Array.isArray(list.signers) && list.signers.length > 0 && list.signers.length <= mostSigners && list.signers.every((item) => onlyFields(item, ["hostId", "key", "statementKey"]) && typeof item.hostId === "string" && /^[a-z0-9-]{1,64}$/.test(item.hostId) && typeof item.key === "string" && typeof item.statementKey === "string") && new Set(list.signers.map((item) => item.key)).size === list.signers.length;
const context = new TextEncoder().encode(SIGNER_LIST_FORMAT);
const signerListKeyId = (publicKey) => encode64(sha256(frame("passli.account-signer-list-key.v1", publicKey)).slice(0, 16));
function verifySignerList(list, listKeys = SIGNER_LIST_KEYS) {
  let valid = false;
  try {
    if (onlyFields(list, listFields) && list.format === SIGNER_LIST_FORMAT && validList(list)) {
      const key = listKeys.map((item) => decode64(item, LIST_PUBLIC_KEY_BYTES)).find((item) => signerListKeyId(item) === list.keyId);
      valid = !!key && ml_dsa87.verify(decode64(list.signature, LIST_SIGNATURE_BYTES), listMessage(list), key, { context });
    }
  } catch {
  }
  if (!valid) fail("This list of signers is not valid.", "SIGNER_LIST_INVALID");
  return list;
}
const entryOf = (list, certificate) => {
  try {
    const key = signerKeyName(certificate);
    return list.signers.find((item) => item.hostId === certificate.hostId && item.key === key);
  } catch {
    return void 0;
  }
};
const signerListed = (list, certificate) => !!entryOf(list, certificate);
const listedStatementKey = (list, certificate) => entryOf(list, certificate)?.statementKey ?? null;
function createSignerCheck({ listKeys = SIGNER_LIST_KEYS, builtIn = listKeys === SIGNER_LIST_KEYS ? BUILT_IN_SIGNER_LIST : null, load = async () => null, save = async () => {
} } = {}) {
  let newest = null, last = Promise.resolve();
  const seen = /* @__PURE__ */ new Map();
  const valid = (list) => {
    if (!list) return null;
    const text = JSON.stringify(list);
    if (!seen.has(text)) {
      if (seen.size >= 8) seen.clear();
      let good = null;
      try {
        good = verifySignerList(list, listKeys);
      } catch {
      }
      seen.set(text, good);
    }
    return seen.get(text);
  };
  async function take(offered) {
    let kept = null, read = true;
    try {
      kept = valid(await load());
    } catch {
      read = false;
    }
    for (const list of [kept, valid(builtIn), valid(offered)]) if (list && list.number > (newest?.number ?? 0)) newest = list;
    if (read && newest && newest.number > (kept?.number ?? 0)) try {
      await save(newest);
    } catch {
    }
    return newest;
  }
  const learn = (offered) => last = last.then(() => take(offered));
  const known = async () => newest ?? learn(null);
  return {
    learn,
    lists: async (certificate) => {
      const list = await known();
      return !!list && signerListed(list, certificate);
    },
    replaced: async (certificate) => (await known())?.signers.filter((item) => item.hostId === certificate.hostId).length > 1,
    async check(certificate) {
      if (!certificate) return certificate;
      const { signers, mlKem: _, ...own } = certificate, list = await learn(signers);
      if (!list) fail("This device has no list of Passli’s valid servers yet, so nothing was signed. Try again later.", "SIGNER_LIST_NEEDED");
      if (!signerListed(list, own)) fail("This Passli server is not on Passli’s list of valid signers. Nothing was signed. Try again later.", "SIGNER_UNLISTED");
      return own;
    },
    async statementKey(certificate) {
      const own = await this.check(certificate);
      return listedStatementKey(newest, own);
    }
  };
}
export {
  createSignerCheck
};
