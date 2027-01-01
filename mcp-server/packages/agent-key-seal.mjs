// An AI's own encryption keys, and opening and sealing items with them.
import { newPairingsUseMlKem } from "./identity-protocol/device-key-schema.mjs";
import { forgetPrivateKey, hpkeKeyPair, hpkeOpen, hpkePrivateKey, olderKeyPair, sealBytes } from "./hpke-seal.mjs";
import { decode64, encode64 } from "./identity-protocol/encoding.mjs";
import { agentKeyInfo, passedKeyInfo, readAgentKeyBundle } from "./agent-key-bundle.mjs";
import { passwordAad, usernameAad } from "./password-sites.mjs";
import { itemAad } from "./store-keys.mjs";
async function generateAgentEncryptionKey({ mlKem = newPairingsUseMlKem } = {}) {
  const { publicKey, privateKey } = await (mlKem ? hpkeKeyPair() : olderKeyPair());
  try {
    return { publicKey, privateKey: encode64(privateKey) };
  } finally {
    privateKey.fill(0);
  }
}
async function opened(privateKey, sealed, info) {
  const raw = decode64(privateKey), key = hpkePrivateKey(raw);
  try {
    return await hpkeOpen(key, sealed, info, info);
  } finally {
    raw.fill(0);
    await forgetPrivateKey(key);
  }
}
async function sealAgentKeys(encryptionPublicKey, plaintext, binding) {
  const info = agentKeyInfo(binding);
  return sealBytes(encryptionPublicKey, info, info, plaintext);
}
async function openAgentKeys(encryptionPrivateKey, sealed, binding) {
  const plaintext = await opened(encryptionPrivateKey, sealed, agentKeyInfo(binding));
  try {
    return readAgentKeyBundle(plaintext);
  } finally {
    plaintext.fill(0);
  }
}
async function sealPassedKey(encryptionPublicKey, privateKey, binding) {
  const info = passedKeyInfo(binding), plain = decode64(privateKey);
  try {
    return await sealBytes(encryptionPublicKey, info, info, plain);
  } finally {
    plain.fill(0);
  }
}
async function openPassedKey(encryptionPrivateKey, sealed, binding) {
  const plain = await opened(encryptionPrivateKey, sealed, passedKeyInfo(binding));
  try {
    return encode64(plain);
  } finally {
    plain.fill(0);
  }
}
async function openHeldKeys(encryptionPrivateKey, { passed = [], grantId, sealedTo, ...sealed }, { account, agentId }) {
  const { own, above, unseal } = typeof encryptionPrivateKey === "string" ? { own: encryptionPrivateKey } : encryptionPrivateKey;
  if (above !== void 0 && passed.at(-1)?.agentId === above) {
    const plain = await unseal(sealed, agentKeyInfo({ account, grantId, agentId: sealedTo ?? above }));
    try {
      return readAgentKeyBundle(plain);
    } finally {
      plain.fill(0);
    }
  }
  let key = own, holder = agentId;
  for (const { agentId: creator, ...step } of passed) {
    key = await openPassedKey(key, step, { account, creator, agentId: holder });
    holder = creator;
  }
  return openAgentKeys(key, sealed, { account, grantId, agentId: sealedTo ?? holder });
}
const aes = (raw, use) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, [use]);
async function openPart(itemKey, aad, sealed) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode64(sealed.iv, 12), additionalData: aad }, await aes(itemKey, "decrypt"), decode64(sealed.ciphertext)));
}
async function sealPart(itemKey, key, aad, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  try {
    return { format: 2, key, algorithm: "AES-GCM", iv: encode64(iv), ciphertext: encode64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, await aes(itemKey, "encrypt"), plain))) };
  } finally {
    plain.fill(0);
  }
}
const text = (value) => new TextEncoder().encode(value);
async function openAgentItem(itemKey, store, id, sealed) {
  const plain = await openPart(itemKey, itemAad(store, id), sealed);
  try {
    const value = JSON.parse(new TextDecoder().decode(plain));
    if (typeof value?.value !== "string") throw Error("This item has an unknown format.");
    return value.value;
  } finally {
    plain.fill(0);
  }
}
const sealAgentItem = (itemKey, key, store, id, value) => sealPart(itemKey, key, itemAad(store, id), text(JSON.stringify({ value })));
async function openAgentPassword(itemKey, id, sealed) {
  const plain = await openPart(itemKey, passwordAad(id), sealed);
  try {
    const value = JSON.parse(new TextDecoder().decode(plain));
    if (typeof value?.password !== "string") throw Error("This password has an unknown format.");
    return { password: value.password, ...typeof value.notes === "string" ? { notes: value.notes } : {} };
  } finally {
    plain.fill(0);
  }
}
const sealAgentPassword = (itemKey, key, id, { password, notes }) => sealPart(itemKey, key, passwordAad(id), text(JSON.stringify({ password, ...notes ? { notes } : {} })));
async function openAgentUsername(itemKey, { id, origins, frameSites, sealedUsername }) {
  const plain = await openPart(itemKey, usernameAad(id, origins, frameSites), sealedUsername);
  try {
    return new TextDecoder().decode(plain);
  } finally {
    plain.fill(0);
  }
}
const sealAgentUsername = (itemKey, key, { id, origins, frameSites }, username) => sealPart(itemKey, key, usernameAad(id, origins, frameSites), text(username));
async function inheritsFrom(creator, child, { id = crypto.randomUUID(), limit } = {}) {
  const { accountId: account, agentId, keyId, encryptionPrivateKey } = creator, binding = { account, creator: agentId, agentId: child.agentId };
  return { id, ...limit ? { limit } : {}, ...encryptionPrivateKey ? { key: { from: keyId, messages: await Promise.all(child.keys.map(async (key) => ({ keyId: key.id, ...await sealPassedKey(key.encryptionPublicKey, encryptionPrivateKey, binding) }))) } } : {} };
}
export {
  generateAgentEncryptionKey,
  inheritsFrom,
  openAgentItem,
  openAgentPassword,
  openAgentUsername,
  openHeldKeys,
  sealAgentItem,
  sealAgentKeys,
  sealAgentPassword,
  sealAgentUsername
};
