// Opens and seals one personal record on the AI's computer.
import { agentItemKey } from "../../packages/agent-key-bundle.mjs";
import { openPii, sealPii } from "../fedcm/pii-content.mjs";
import { sealedTableKey, tableIsChosen } from "../fedcm/pii-tables.mjs";
import { validatePiiData, withoutRecordLabel } from "../fedcm/pii-flat-model.mjs";
function recordFields({ name, type, fields, saved, field, text }) {
  let data;
  if (saved && field !== void 0) {
    const kind = Object.hasOwn(fields, field) ? fields[field].type : "text", number = Number(text);
    if (kind === "number" && (!text.trim() || !Number.isFinite(number)) || kind === "boolean" && !["true", "false"].includes(text)) throw Error(`${field} must be ${kind === "number" ? "a number" : "true or false"}.`);
    const { walletName, ...kept } = withoutRecordLabel(saved);
    data = { ...kept, ...type !== "CryptoAddress" && walletName !== void 0 ? { walletName } : {}, [field]: kind === "number" ? number : kind === "boolean" ? text === "true" : text };
  } else {
    try {
      data = JSON.parse(text);
    } catch {
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error('Give the fields as JSON, such as {"phoneNumber":"+1 202 555 0100"}.');
  }
  if (["Other", "FormAnswer"].includes(type)) data = { fieldName: saved?.fieldName ?? name, ...data };
  validatePiiData(data, { fields });
  return data;
}
async function withKey(bundle, store, id, number, work) {
  const raw = agentItemKey(bundle, store, id, number);
  if (!raw) throw Error("Your authorization has no key for this record. Ask the user to choose Renew on the Authorizations page.");
  try {
    return await work(await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]));
  } finally {
    raw.fill(0);
  }
}
const withoutTable = ({ [sealedTableKey]: table, ...data }) => data;
async function openPart(bundle, store, owner, originalId, part) {
  if (part.data) return { data: part.data };
  return withKey(bundle, store, originalId, part.sealed.key, (key) => openPii(key, owner, { id: part.id, type: part.type, contentVersion: part.contentVersion, encrypted: part.sealed }));
}
async function openAgentRecord(bundle, { store, owner, item, value, profiles, profilesLeftOut }) {
  const payload = await openPart(bundle, store, owner, item.id, value), data = withoutTable(payload.data), versions = [];
  for (const part of profiles) try {
    versions.push({ profileId: part.profileId, data: { ...data, ...withoutTable((await openPart(bundle, store, owner, item.id, part)).data) } });
  } catch {
    profilesLeftOut++;
  }
  return { payload, data, profiles: versions, profilesLeftOut };
}
async function sealAgentRecord(bundle, number, { store, owner, id, type, contentVersion }, payload) {
  const data = { ...withoutTable(payload.data), ...tableIsChosen(type) ? { [sealedTableKey]: store.slice(4) } : {} };
  const { algorithm, iv, ciphertext } = await withKey(bundle, store, id, number, (key) => sealPii(key, owner, { id, type, contentVersion }, { ...payload, data }));
  return { format: 2, store, key: number, algorithm, iv, ciphertext };
}
export {
  openAgentRecord,
  recordFields,
  sealAgentRecord
};
