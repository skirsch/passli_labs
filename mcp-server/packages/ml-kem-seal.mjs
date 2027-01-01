// HPKE (RFC 9180, base mode) with ML-KEM-1024, HKDF-SHA384 and AES-256-GCM.
import { fromBase64, sealForm, validSealKey, validSealed } from "./ml-kem-shapes.mjs";
import { ml_kem1024 } from "@noble/post-quantum/ml-kem.js";
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils";
import { expand, extract } from "@noble/hashes/hkdf";
import { sha384 } from "@noble/hashes/sha512";
import { encode64 } from "./identity-protocol/encoding.mjs";
import { gcm } from "@noble/ciphers/aes";
const isBytes = (value, size) => value instanceof Uint8Array && (size === void 0 || value.length === size);
function fresh(randomBytes, size) {
  const value = randomBytes(size);
  if (!isBytes(value, size) || value.every((byte) => byte === 0)) throw Error("Secure random source unavailable.");
  return value;
}
const unknown = () => Error("This has an unknown format.");
function checkInfo(info, aad = none) {
  if (!isBytes(info) || !info.length || !isBytes(aad)) throw unknown();
}
function sealInfo(...parts) {
  if (!parts.length || !parts.every((part) => typeof part === "string" && !/[\ud800-\udfff]/u.test(part))) throw unknown();
  return concatBytes(...parts.flatMap((part) => {
    const text = utf8ToBytes(part), size = new Uint8Array(4);
    new DataView(size.buffer).setUint32(0, text.length);
    return [size, text];
  }));
}
const suite = concatBytes(utf8ToBytes("HPKE"), new Uint8Array([0, 66, 0, 2, 0, 2]));
const version = utf8ToBytes("HPKE-v1");
const none = new Uint8Array();
const labeledExtract = (salt, name, ikm) => extract(sha384, concatBytes(version, suite, utf8ToBytes(name), ikm), salt);
const labeledExpand = (secret, name, info, size) => expand(sha384, secret, concatBytes(new Uint8Array([size >> 8, size & 255]), version, suite, utf8ToBytes(name), info), size);
function schedule(shared, info, use) {
  let secret;
  try {
    const context = concatBytes(new Uint8Array([0]), labeledExtract(none, "psk_id_hash", none), labeledExtract(none, "info_hash", info));
    secret = labeledExtract(shared, "secret", none);
    return use(secret, context);
  } finally {
    secret?.fill(0);
    shared.fill(0);
  }
}
const messageKey = (secret, context) => ({ key: labeledExpand(secret, "key", context, 32), nonce: labeledExpand(secret, "base_nonce", context, 12) });
const exported = (label) => (secret, context) => {
  const exporter = labeledExpand(secret, "exp", context, 48);
  try {
    return labeledExpand(exporter, "sec", label, 32);
  } finally {
    exporter.fill(0);
  }
};
function encapsulate(publicKey, coins) {
  if (!validSealKey(publicKey)) throw unknown();
  return ml_kem1024.encapsulate(fromBase64(publicKey), coins);
}
function decapsulate(privateKey, enc) {
  if (!isBytes(privateKey, 64)) throw unknown();
  const { secretKey } = ml_kem1024.keygen(privateKey);
  try {
    return ml_kem1024.decapsulate(fromBase64(enc), secretKey);
  } finally {
    secretKey.fill(0);
  }
}
function newSealKey(randomBytes) {
  const privateKey = fresh(randomBytes, 64);
  try {
    return { privateKey, publicKey: sealPublicKey(privateKey) };
  } catch (error) {
    privateKey.fill(0);
    throw error;
  }
}
function sealPublicKey(privateKey) {
  if (!isBytes(privateKey, 64)) throw unknown();
  const { publicKey, secretKey } = ml_kem1024.keygen(privateKey);
  secretKey.fill(0);
  return encode64(publicKey);
}
function seal({ publicKey, info, aad = none, plain, randomBytes }) {
  checkInfo(info, aad);
  if (!isBytes(plain)) throw unknown();
  const coins = fresh(randomBytes, 32);
  let key;
  try {
    const { cipherText, sharedSecret } = encapsulate(publicKey, coins), made = schedule(sharedSecret, info, messageKey);
    key = made.key;
    return { form: sealForm, enc: encode64(cipherText), ciphertext: encode64(gcm(key, made.nonce, aad).encrypt(plain)) };
  } finally {
    coins.fill(0);
    key?.fill(0);
  }
}
function open({ privateKey, info, aad = none, sealed }) {
  checkInfo(info, aad);
  if (!validSealed(sealed)) throw unknown();
  const { key, nonce } = schedule(decapsulate(privateKey, sealed.enc), info, messageKey);
  try {
    return gcm(key, nonce, aad).decrypt(fromBase64(sealed.ciphertext));
  } finally {
    key.fill(0);
  }
}
const secretLabel = utf8ToBytes("passli:shared-secret");
function sendSecret({ publicKey, info, label = secretLabel, randomBytes }) {
  checkInfo(info);
  const coins = fresh(randomBytes, 32);
  try {
    const { cipherText, sharedSecret } = encapsulate(publicKey, coins);
    return { enc: encode64(cipherText), secret: schedule(sharedSecret, info, exported(label)) };
  } finally {
    coins.fill(0);
  }
}
function receiveSecret({ privateKey, info, label = secretLabel, enc }) {
  checkInfo(info);
  if (!validSealKey(enc)) throw unknown();
  return schedule(decapsulate(privateKey, enc), info, exported(label));
}
export {
  newSealKey,
  open,
  receiveSecret,
  seal,
  sealForm,
  sealInfo,
  sealPublicKey,
  sendSecret,
  validSealKey,
  validSealed
};
