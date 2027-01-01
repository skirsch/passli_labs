// The keys that the phone encrypts for an AI when the user approves something.
import { bytes, canonical, decode64, encode64, fields, parseWire, reject } from "./identity-protocol/encoding.mjs";
import { agentStores, deriveItemKey, validKeyNumber } from "./store-keys.mjs";
import { coversEverything } from "./agent-scope.mjs";
const idText = (value) => {
  if (typeof value !== "string" || !/^[-A-Za-z0-9_:.~]{1,300}$/.test(value)) reject();
  return value;
};
const agentKeyInfo = ({ account, grantId, agentId }) => bytes(canonical({ domain: "passli:agent-grant-keys:v1", account: idText(account), grantId: idText(grantId), agentId: idText(agentId) }));
const passedKeyInfo = ({ account, creator, agentId }) => bytes(canonical({ domain: "passli:agent-passed-key:v1", account: idText(account), creator: idText(creator), agentId: idText(agentId) }));
function agentKeyBundle(scope, storeKeys) {
  const stores = {}, items = {};
  for (const store of agentStores) {
    const whole = scope.tables.includes(store) || coversEverything(scope) && Object.hasOwn(storeKeys, store), ids = scope.entries[store] ?? [];
    if (!whole && !ids.length) continue;
    const keys = storeKeys[store];
    if (!Array.isArray(keys) || !keys.length || keys.some(({ key, raw }) => !validKeyNumber(key) || !(raw instanceof Uint8Array) || raw.length !== 32)) throw Error("The key for this store is missing.");
    if (whole) stores[store] = keys.map(({ key, raw }) => ({ key, value: encode64(raw) }));
    else items[store] = ids.map((id) => ({ id, keys: keys.map(({ key, raw }) => {
      const item = deriveItemKey(raw, key, id);
      try {
        return { key, value: encode64(item) };
      } finally {
        item.fill(0);
      }
    }) }));
  }
  return bytes(canonical({ version: 1, stores, items }));
}
function readAgentKeyBundle(plaintext) {
  const bundle = parseWire(new TextDecoder("utf-8", { fatal: true }).decode(plaintext));
  fields(bundle, ["version", "stores", "items"]);
  if (bundle.version !== 1) throw Error("Update this AI tool to open these keys.");
  return bundle;
}
function agentItemKey(bundle, store, id, key) {
  const whole = bundle.stores[store]?.find((entry) => entry.key === key);
  if (whole) {
    const raw = decode64(whole.value, 32);
    try {
      return deriveItemKey(raw, key, id);
    } finally {
      raw.fill(0);
    }
  }
  const own = bundle.items[store]?.find((entry) => entry.id === id)?.keys.find((entry) => entry.key === key);
  return own ? decode64(own.value, 32) : null;
}
const agentNewestKey = (bundle, store, id) => (bundle.stores[store] ?? bundle.items[store]?.find((entry) => entry.id === id)?.keys)?.at(-1)?.key ?? null;
export {
  agentItemKey,
  agentKeyBundle,
  agentKeyInfo,
  agentNewestKey,
  passedKeyInfo,
  readAgentKeyBundle
};
