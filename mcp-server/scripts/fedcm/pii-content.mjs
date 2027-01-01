// Opens and seals the content of a personal record.
import { payloadAad } from "./pii-flat-model.mjs";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const encode64 = (bytes) => {
  let raw = "";
  for (const byte of new Uint8Array(bytes)) raw += String.fromCharCode(byte);
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const decode64 = (value) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
function keyCheck(key) {
  if (!key || key.type !== "secret" || key.extractable || key.algorithm?.name !== "AES-GCM") throw Error("Open Passli on an authorized device to continue.");
}
async function sealPii(key, owner, record, payload) {
  if (key?.seal) return key.seal(encoder.encode(JSON.stringify(payload)), encoder.encode(payloadAad(owner, record)));
  keyCheck(key);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(payloadAad(owner, record)), tagLength: 128 }, key, encoder.encode(JSON.stringify(payload)));
  return { algorithm: "AES-GCM", iv: encode64(iv), ciphertext: encode64(ciphertext) };
}
async function openPii(key, owner, record) {
  let value;
  if (key?.open) value = await key.open(record.encrypted, encoder.encode(payloadAad(owner, record)));
  else {
    keyCheck(key);
    value = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode64(record.encrypted.iv), additionalData: encoder.encode(payloadAad(owner, record)), tagLength: 128 }, key, decode64(record.encrypted.ciphertext));
  }
  const payload = JSON.parse(decoder.decode(value));
  if (!payload || !payload.data || typeof payload.data !== "object" || Array.isArray(payload.data) || Object.keys(payload).some((key2) => !["data", "portrait", "credentialEvidence", "chipFields", "clientChecks", "devicePortrait", "originalVerification"].includes(key2))) throw Error("Invalid encrypted record contents.");
  return payload;
}
export {
  openPii,
  sealPii
};
