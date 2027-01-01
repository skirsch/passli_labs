// The sealed messages for one use of a split API key.
import { serviceId, serviceValueShown } from "./service-keys.mjs";
import { splitError } from "./split-api-keys.mjs";
import { canonicalAccountId, certificateDigest, frame, sealingSigner } from "./signer-unlock.mjs";
import { decode64, encode64 } from "./identity-protocol/encoding.mjs";
import { sha256 } from "@noble/hashes/sha256";
const KEY_CALL_FORMAT = "passli.api-key-call.v1";
const callNonceBytes = 24;
const placeNames = Object.freeze(["url", "s3 endpoint"]);
const isPlace = (name) => placeNames.includes(serviceId(name));
const sorted = (value) => Array.isArray(value) ? value.map(sorted) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((name) => [name, sorted(value[name])])) : value;
const oneText = (value) => JSON.stringify(sorted(value));
const callDigest = (call) => sha256(frame(KEY_CALL_FORMAT, oneText(call)));
const callInfo = (certificate) => frame(KEY_CALL_FORMAT, "info", decode64(certificateDigest(certificate)));
const callAad = ({ call, nonce, hostId }) => frame(KEY_CALL_FORMAT, "aad", callDigest(call), decode64(nonce, callNonceBytes), hostId);
function newNonce(now = Date.now(), random = (length) => globalThis.crypto.getRandomValues(new Uint8Array(length))) {
  const nonce = Uint8Array.from(random(callNonceBytes));
  new DataView(nonce.buffer).setBigUint64(0, BigInt(now));
  return encode64(nonce);
}
const accountOf = (id) => canonicalAccountId(id) ?? (() => {
  throw splitError("This account cannot have split keys.");
})();
async function sealed({ call, plaintext, certificate, signers, seal, now, random }) {
  try {
    const signer = await sealingSigner(certificate, signers), { hostId, publicKey } = signer, nonce = newNonce(now, random);
    return { call, envelope: { format: KEY_CALL_FORMAT, hostId, nonce, ...await seal(publicKey, encode64(callInfo(signer)), encode64(callAad({ call, nonce, hostId })), encode64(plaintext)) } };
  } finally {
    plaintext.fill(0);
  }
}
const saveCall = ({ accountId, entryId, name, service, places, value }, options) => sealed({ call: { kind: "save", account: accountOf(accountId), entryId, name, service: serviceId(service), places: places.filter((place) => isPlace(place.name)).map(({ name: name2, value: value2 }) => ({ name: serviceId(name2), value: value2 })), split: value.split }, plaintext: frame(value.user, value.passli, value.hash), ...options });
async function useCall({ accountId, entryId, keys, asked, sender, share = void 0 }, options) {
  const values = keys.map((key) => {
    if (key.split !== void 0) return { name: key.name, split: key.split };
    if (!serviceValueShown(key.name)) throw splitError(`"${key.name}" is not split.`);
    return { name: key.name, value: key.value };
  });
  return sealed({ call: { account: accountOf(accountId), entryId, values, sender, ...share ? { share: { person: accountOf(share.person), shareId: share.shareId } } : {}, ...asked }, plaintext: frame(...keys.filter((key) => key.split !== void 0).map((key) => decode64(key.half))), ...options });
}
export {
  callDigest,
  isPlace,
  saveCall,
  useCall
};
