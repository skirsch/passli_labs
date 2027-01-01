// The key of each item, made from the key of its table.
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha256";
const bytes = (text) => new TextEncoder().encode(text);
const items = { secrets: "passli:secret:v2:", "api-keys": "passli:api-key:v2:", passwords: null, contacts: "passli:contact:v1:" };
const encryptedStores = Object.freeze(Object.keys(items));
const piiStores = Object.freeze(["pii-contact", "pii-ids", "pii-financial", "pii-health", "pii-general"]);
const unsortedStore = "pii-unsorted";
const piiKeyStores = Object.freeze([...piiStores, unsortedStore]);
const agentStores = Object.freeze([...encryptedStores, ...piiKeyStores]);
const known = (store) => {
  if (!Object.hasOwn(items, store) && !piiKeyStores.includes(store)) throw Error("Unknown store.");
  return store;
};
const itemId = (id) => {
  if (typeof id !== "string" || !/^[-\w:]{1,160}$/.test(id)) throw Error("Unknown item.");
  return id;
};
const validKeyNumber = (key) => Number.isSafeInteger(key) && key >= 1;
const keyNumber = (key) => {
  if (!validKeyNumber(key)) throw Error("Unknown key number.");
  return key;
};
function itemAad(store, id) {
  const prefix = items[known(store)];
  if (!prefix) throw Error("This store names its own associated data.");
  return bytes(prefix + itemId(id));
}
function deriveItemKey(storeKey, key, id) {
  if (!(storeKey instanceof Uint8Array) || storeKey.length !== 32) throw Error("The key for this store is invalid.");
  return hkdf(sha256, storeKey, bytes("passli:item-key:v1"), bytes(keyNumber(key) + ":" + itemId(id)), 32);
}
export {
  agentStores,
  deriveItemKey,
  itemAad,
  piiKeyStores,
  piiStores,
  unsortedStore,
  validKeyNumber
};
