// Uses a split API key for one request.
import { createSignerCheck } from "../signer-list.mjs";
import { bodyOf, refuse } from "./key-request.mjs";
import { callDigest, useCall } from "../split-api-calls.mjs";
import { hpkeSeal } from "../hpke-seal.mjs";
import { itemPath } from "../passli-api/sealed-items.mjs";
import { noTokenId } from "./service-request.mjs";
import { serviceValueShown } from "../service-keys.mjs";
const nothingSent = () => refuse("Passli could not use this key at the moment. Nothing was sent. Try again.");
const tooMany = () => refuse("Too many requests with this user’s keys are running. Nothing was sent. Try again when one is done.");
const unlisted = () => refuse("The key sender on this server is not on Passli’s list of valid ones at the moment. Nothing was sent. Try again later.");
const mostIds = 1e3;
const builtIn = createSignerCheck();
function createSplitKeyUse({ accountId, call, sealed, sender, signers = builtIn, now = Date.now }) {
  const tokenIds = /* @__PURE__ */ new Map();
  const keyOf = (keys) => keys.map((key) => key.split).filter(Boolean).join();
  async function once({ id, keys, signer, of }, asked) {
    let own;
    try {
      own = await sender.identity();
    } catch {
      nothingSent();
    }
    const proof = sender.proof?.(), { call: said, envelope } = await useCall({ accountId, entryId: id, ...of, keys, asked: proof ? { ...asked, caller: proof.caller } : asked, sender: own }, { certificate: signer, signers, seal: hpkeSeal, now: now() });
    return { ...await call("POST", itemPath("api-keys", id, "/use"), { call: said, envelope }), said, proof, digest: Buffer.from(callDigest(said)).toString("base64url") };
  }
  async function used(entry, asked) {
    try {
      return await once(entry, asked);
    } catch (error) {
      if (["API_KEY_SENDER_UNLISTED", "API_KEY_SENDER_LIST_MISSING"].includes(error.reason)) unlisted();
      if (error.reason !== "API_KEY_READ_AGAIN") throw error;
      let again;
      try {
        again = await sealed.keysToUse(entry.id, { quiet: true });
      } catch {
        nothingSent();
      }
      if (!again.signer || keyOf(again.keys) !== keyOf(entry.keys)) nothingSent();
      Object.assign(entry, again);
      return once(entry, asked);
    }
  }
  async function made(entry, asked) {
    const place = keyOf(entry.keys);
    let answer = await used(entry, { ...asked, tokenId: tokenIds.get(place) });
    if (answer.tokenId) {
      let id = null;
      for (const line of answer.tokenId) {
        id = (await sender.send(line, { call: answer.digest, said: answer.said, proof: answer.proof, account: accountId }).catch((error) => {
          if (error.code === "SENDER_ACCOUNT_BUSY") tooMany();
          return {};
        })).id ?? null;
        if (id) break;
      }
      if (!id) noTokenId();
      if (tokenIds.size >= mostIds) tokenIds.delete(tokenIds.keys().next().value);
      tokenIds.set(place, id);
      answer = await used(entry, { ...asked, tokenId: id });
    }
    if (answer.refused) refuse(answer.refused);
    return answer;
  }
  return {
    async request(entry, { url, method = "GET", headers = {}, body, sign }, before = () => {
    }) {
      const content = body === void 0 ? void 0 : bodyOf({ name: entry.name, values: entry.keys.map((key) => ({ name: key.name, value: serviceValueShown(key.name) ? key.value : "key" })) }, { url, method, headers, body, sign });
      const { line, digest, said, proof } = await made(entry, { kind: "request", url, method, headers, sign, ...content ? { body: { length: content.length, type: content.type, sha256: content.sha256, md5: content.md5 } } : {} });
      if (!line) nothingSent();
      before();
      let answer;
      try {
        answer = await sender.send(line, { call: digest, said, proof, account: accountId, body: content?.bytes });
      } catch (error) {
        if (error.unknown) refuse("Passli’s key sender did not finish. The request may or may not have been carried out: check before you repeat it.");
        if (error.code === "SENDER_ACCOUNT_BUSY") tooMany();
        nothingSent();
      }
      if (answer.refused) refuse(answer.refused);
      return answer.answer;
    },
    async link(entry, { url, sign, ...link }, before = () => {
    }) {
      const { file } = await made(entry, { kind: "link", url, sign, link });
      if (!file) nothingSent();
      before();
      return file;
    }
  };
}
export {
  createSplitKeyUse
};
