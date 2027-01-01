// An API key in two halves, one for the user and one for Passli's signers.
import { serviceKeyLimits, serviceValueShown } from "./service-keys.mjs";
import { decode64, encode64 } from "./identity-protocol/encoding.mjs";
import { sha256 } from "@noble/hashes/sha256";
import { concatBytes } from "@noble/hashes/utils";
const splitBlock = 512;
const splitHalfLimit = Math.ceil((serviceKeyLimits.value * 3 + 4) / splitBlock) * splitBlock;
const idBytes = 16;
const utf8 = new TextEncoder();
const domain = utf8.encode("passli:split-api-key:v1");
const splitError = (message, code = "SPLIT_KEY_INVALID") => Object.assign(Error(message), { code });
const invalid = () => {
  throw splitError("This split key is invalid.");
};
const plain = (value, keys) => !!value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).sort().join() === [...keys].sort().join();
const bytesOf = (value, length) => {
  try {
    return decode64(value, length);
  } catch {
    return null;
  }
};
const validSplitId = (value) => typeof value === "string" && !!bytesOf(value, idBytes);
const validHalf = (bytes) => !!bytes && bytes.length > 0 && bytes.length <= splitHalfLimit && bytes.length % splitBlock === 0;
const randomBytes = (length) => globalThis.crypto.getRandomValues(new Uint8Array(length));
function randomOf(length, random) {
  const bytes = new Uint8Array(length);
  for (let at = 0; at < length; at += 1024) {
    const size = Math.min(1024, length - at), part = random(size);
    if (part.length !== size) invalid();
    bytes.set(part, at);
    part.fill(0);
  }
  return bytes;
}
const xor = (a, b) => {
  if (a.length !== b.length) invalid();
  return a.map((byte, at) => byte ^ b[at]);
};
function pad(value) {
  const text = utf8.encode(value);
  if (typeof value !== "string" || !text.length || value.length > serviceKeyLimits.value) invalid();
  const padded = new Uint8Array(Math.ceil((text.length + 4) / splitBlock) * splitBlock);
  new DataView(padded.buffer).setUint32(0, text.length);
  padded.set(text, 4);
  text.fill(0);
  return padded;
}
const hashOf = (id, padded) => sha256(concatBytes(domain, decode64(id, idBytes), padded));
function splitValue(value, random = randomBytes) {
  const padded = pad(value);
  try {
    const split = encode64(random(idBytes)), user = randomOf(padded.length, random);
    return { split, user, passli: xor(padded, user), hash: hashOf(split, padded) };
  } finally {
    padded.fill(0);
  }
}
function apiKeysOf(text) {
  let keys;
  try {
    keys = JSON.parse(text);
  } catch {
  }
  const known = (key) => typeof key?.name === "string" && (Object.hasOwn(key, "half") || Object.hasOwn(key, "split") ? plain(key, ["name", "split", "half"]) && validSplitId(key.split) && validHalf(bytesOf(key.half)) && !serviceValueShown(key.name) : typeof key.value === "string");
  if (!Array.isArray(keys) || !keys.length || !keys.every(known)) throw splitError("These keys have an unknown format.");
  return keys.map(({ name, value, split, half }) => split === void 0 ? { name, value } : { name, split, half });
}
const isSplitKey = (key) => key?.split !== void 0;
const splitNotShown = (name) => splitError(`"${name}" is split between you and Passli. It can be used, but nobody can see it again.`, "SPLIT_KEY_NOT_SHOWN");
function wholeKeysOf(text) {
  const keys = apiKeysOf(text), split = keys.find(isSplitKey);
  if (split) throw splitNotShown(split.name);
  return keys;
}
export {
  apiKeysOf,
  isSplitKey,
  splitError,
  splitNotShown,
  splitValue,
  wholeKeysOf
};
