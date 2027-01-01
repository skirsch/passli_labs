// Personal information, through the public API.
import { openHeldKeys } from "../agent-key-seal.mjs";
import { itemPath } from "./sealed-items.mjs";
import { openAgentRecord, recordFields, sealAgentRecord } from "../../scripts/dev/agent-pii-tool.mjs";
import { agentNewestKey } from "../agent-key-bundle.mjs";
import { fieldsNamed, fieldsOfRecords, wrongField } from "../../scripts/fedcm/pii-field-words.mjs";
import { matching } from "../../scripts/dev/agent-step-rules.mjs";
import { piiStores, unsortedStore } from "../store-keys.mjs";
const unsortedForAgentsHidden = true;
const refuse = (message) => {
  throw Object.assign(Error(message), { code: "item_refused" });
};
const checked = (work) => {
  try {
    return work();
  } catch (error) {
    return refuse(error.message);
  }
};
const renew = "Your authorization has no key for this. Adding needs an authorization for the whole table; otherwise ask the user to choose Renew on the Authorizations page.";
const isEmpty = (value) => value === void 0 || value === "" || value === null;
const closed = (error) => [403, 404, 409].includes(error.status) && !["pairing_ended", "logged_out", "authorization_disabled"].includes(error.code) || error.code === "invalid_signature";
function createPersonalItems({ call, accountId, agentId, encryptionPrivateKey, unsorted = !unsortedForAgentsHidden }) {
  const open = (key) => openHeldKeys(encryptionPrivateKey, key, { account: accountId, agentId });
  const list = (table) => call("GET", `/tables/${table}/items`);
  async function openRecord(table, id) {
    const reply = await call("GET", itemPath(table, id));
    let bundle = null;
    try {
      bundle = reply.key ? await open(reply.key) : null;
      return { reply, ...await openAgentRecord(bundle, { store: table, owner: reply.owner, item: reply, value: reply.value, profiles: reply.profiles, profilesLeftOut: reply.profilesLeftOut }) };
    } catch (error) {
      if (error instanceof DOMException) refuse("This record could not be opened. Ask the user to choose Renew on the Authorizations page.");
      throw error.code ? error : Object.assign(error, { code: "item_refused" });
    }
  }
  async function seal(table, keys, about, payload) {
    let best = null, number = 0;
    for (const sealed of keys) {
      const bundle = await open(sealed), newest = agentNewestKey(bundle, table, about.id);
      if (newest > number) {
        best = bundle;
        number = newest;
      }
    }
    if (!best) refuse(renew);
    return sealAgentRecord(best, number, { store: table, ...about }, payload);
  }
  const oneField = (fields, field) => {
    const found = fieldsNamed(fields, field);
    if (found.length !== 1) refuse(wrongField(fields, field));
    return found[0];
  };
  const pick = (fields, data, field) => {
    const id = oneField(fields, field);
    if (isEmpty(data[id])) refuse(`The field ${fields[id].label ?? id} of this record is empty.`);
    return { field: id, value: data[id] };
  };
  const current = async (table, id) => {
    const answer = await list(table), found = answer.items.find((item) => item.id === id);
    if (!found) refuse("No authorization covers this record.");
    return { ...answer, found };
  };
  async function settled(tables, { item, field, person }) {
    const every = !tables.includes(null), same = (value, wanted) => value.trim().toLowerCase() === wanted.trim().toLowerCase();
    let records = tables.filter(Boolean).flat().map((entry) => ({ ...entry, sites: [entry.typeName] })), whose;
    if (person === void 0) records = records.filter((entry) => entry.yours);
    else {
      const people = new Map(records.flatMap((entry) => entry.peopleIds.map((id, index) => [id, entry.people[index]]))), named = matching([...people].map(([id, name]) => ({ id, name, sites: [] })), person);
      if (named.length !== 1 || !every && !same(named[0].name, person)) return null;
      whose = named[0].name;
      records = records.filter((entry) => entry.peopleIds.includes(named[0].id));
    }
    const found = matching(records, item);
    if (!found.length || found.length > 5 || !every && !found.every((entry) => entry.id === item || same(entry.name, item))) return null;
    const opened = [];
    for (const { table, id, name } of found) {
      try {
        const { reply, data } = await openRecord(table, id);
        opened.push({ name, data, fields: reply.fields });
      } catch (error) {
        if (closed(error)) return null;
        throw error;
      }
    }
    const details = fieldsOfRecords(opened, field).map(({ record: { name, data }, field: key }) => ({ name, field: key, value: data[key], ...whose === void 0 ? {} : { person: whose } }));
    if (every && opened.length === 1 && details.length !== 1) refuse(wrongField(opened[0].fields, field));
    return details.length === 1 && !isEmpty(details[0].value) ? details[0] : null;
  }
  return {
    list,
    async read(table, id, field) {
      const { reply, data, profiles, profilesLeftOut } = await openRecord(table, id);
      return field === void 0 ? { data, ...profiles.length ? { profiles } : {}, ...profilesLeftOut ? { profilesLeftOut } : {} } : pick(reply.fields, data, field);
    },
    async detail({ item, field, person }) {
      let off = null;
      const tables = await Promise.all(piiStores.map((table) => list(table).then(({ items }) => items.map((entry) => ({ ...entry, table })), (error) => {
        if (error.code === "authorization_disabled") off = error;
        else if (!closed(error)) throw error;
        return null;
      })));
      if (unsorted) tables.push(await list(unsortedStore).then(({ items }) => items.map((entry) => ({ ...entry, table: unsortedStore })), (error) => {
        if (!closed(error) && error.code !== "authorization_disabled") throw error;
        return [];
      }));
      const answer = await settled(tables, { item, field, person });
      if (!answer && off) throw off;
      return answer;
    },
    async add(table, { name, type }, text) {
      const { types, keys, owner } = await list(table), kind = types.find((item) => item.id === type);
      if (!kind) refuse(`Choose one datatype with type: ${types.map((item) => item.id).join(", ")}.`);
      const id = crypto.randomUUID(), data = checked(() => recordFields({ name, type, fields: kind.fields, text })), sealed = await seal(table, keys, { owner, id, type, contentVersion: 1 }, { data });
      const made = await call("POST", `/tables/${table}/items`, { id, type, ...type === "Other" ? {} : { name }, sealed });
      return { id: made.id ?? id, name: made.name };
    },
    async replace(table, id, text, field) {
      const { found, keys } = await current(table, id), { reply, payload, data: saved } = await openRecord(table, id);
      if (reply.version !== found.version) refuse("This record just changed. Read it again.");
      const key = field === void 0 ? void 0 : oneField(reply.fields, field);
      const data = checked(() => recordFields({ name: found.name, type: found.type, fields: reply.fields, saved, field: key, text }));
      await call("PUT", itemPath(table, id, "/value"), { version: found.version, ...reply.value.data ? { data } : { sealed: await seal(table, keys, { owner: reply.owner, id, type: found.type, contentVersion: reply.value.contentVersion + 1 }, { ...payload, data }) } });
    },
    async remove(table, id) {
      const { found } = await current(table, id);
      await call("DELETE", itemPath(table, id) + "?version=" + found.version);
    }
  };
}
export {
  createPersonalItems
};
