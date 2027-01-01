// Passwords, secrets and API keys, through the public API.
import { createSignerCheck } from "../signer-list.mjs";
import { openAgentItem, openAgentPassword, openAgentUsername, openHeldKeys, sealAgentItem, sealAgentPassword, sealAgentUsername } from "../agent-key-seal.mjs";
import { agentItemKey, agentNewestKey } from "../agent-key-bundle.mjs";
import { openSharedForAgent } from "../shared-items-open.mjs";
import { saveSplitKeys } from "../split-key-save.mjs";
import { hpkeSeal } from "../hpke-seal.mjs";
import { sharedItemId } from "../shared-items.mjs";
import { apiKeysOf, isSplitKey, splitNotShown, wholeKeysOf } from "../split-api-keys.mjs";
import { normalOrigin } from "../password-sites.mjs";
const builtIn = createSignerCheck();
const refuse = (message) => {
  throw Object.assign(Error(message), { code: "item_refused" });
};
const renew = "Your authorization has no key for this item. Ask the user to choose Renew on the Authorizations page.";
const itemPath = (table, id, part = "") => {
  if (!/^[A-Za-z0-9_:-]{1,160}$/.test(id)) refuse("This is not the ID of an item.");
  return `/tables/${table}/items/${id}${part}`;
};
function createSealedItems({ call, approved, accountId, agentId, encryptionPrivateKey, wholeKeys = true, signers = builtIn, now = Date.now }) {
  const open = (key) => openHeldKeys(encryptionPrivateKey, key, { account: accountId, agentId });
  const valueOf = async (table, id) => openedOf(table, id, await approved("GET", itemPath(table, id)));
  async function openedOf(table, id, reply) {
    if (!wholeKeys && table === "api-keys" && !reply.signer) refuse("This API key isn't split yet. Ask the user to open Passli on their phone, then try again.");
    const key = agentItemKey(await open(reply.key), table, id, reply.sealed.key);
    if (!key) refuse(renew);
    try {
      return table === "passwords" ? await openAgentPassword(key, id, reply.sealed) : await openAgentItem(key, table, id, reply.sealed);
    } catch (error) {
      if (error instanceof DOMException) refuse("This value could not be opened. Ask the user to choose Renew on the Authorizations page.");
      throw error;
    } finally {
      key.fill(0);
    }
  }
  const sharedOf = async (table, id) => openedShared(table, id, await approved("GET", itemPath(table, id)));
  async function openedShared(table, id, reply) {
    const key = agentItemKey(await open(reply.key), table, id, reply.sealed.key);
    if (!key) refuse(renew);
    try {
      return await openSharedForAgent(key, reply);
    } catch (error) {
      if (error instanceof DOMException) refuse("This shared item could not be opened. Ask the user to open its page in Passli once.");
      throw error;
    } finally {
      key.fill(0);
    }
  }
  async function usernameOf(login, keys) {
    if (login.sealedUsername?.format !== 2) return null;
    for (const sealed of keys) {
      const key = agentItemKey(await open(sealed), "passwords", login.id, login.sealedUsername.key);
      if (key) try {
        return await openAgentUsername(key, { id: login.id, origins: login.sites, frameSites: login.frameSites ?? [], sealedUsername: login.sealedUsername });
      } catch {
      } finally {
        key.fill(0);
      }
    }
    return null;
  }
  const chosen = (values, field) => {
    const found = field === void 0 ? values : values.filter((entry) => entry.name === field);
    if (found.length !== 1) refuse(`Choose one key with field. It has: ${values.map((entry) => entry.name).join(", ")}.`);
    return found[0];
  };
  async function withNewestKey(keys, table, id, missing, seal) {
    let best = null, number = 0;
    try {
      for (const sealed of keys) {
        const bundle = await open(sealed), newest = agentNewestKey(bundle, table, id), raw = newest > number ? agentItemKey(bundle, table, id, newest) : null;
        if (raw) {
          best?.fill(0);
          best = raw;
          number = newest;
        }
      }
      if (!best) refuse(missing);
      return await seal(best, number);
    } finally {
      best?.fill(0);
    }
  }
  const listed = (table) => call("GET", `/tables/${table}/items`);
  const saveKeys = (id, name, keys, before, splits, save) => saveSplitKeys({ accountId, entryId: id, name, keys, before, splits, signer: async () => (await call("GET", "/tables/api-keys/signer")).signer, send: (next, fields) => save(JSON.stringify(next), fields) }, { signers, seal: hpkeSeal, now });
  return {
    async list(table) {
      const { items, keys } = await listed(table);
      if (table !== "passwords") return items;
      const logins = [];
      for (const { sealedUsername, ...login } of items) logins.push({ ...login, username: await usernameOf({ ...login, sealedUsername }, keys) });
      return logins;
    },
    async keyNames() {
      return (await call("GET", "/tables/api-keys/names")).items;
    },
    async read(table, id, field) {
      if (sharedItemId(id)) {
        if (table === "api-keys") {
          const keys2 = (await this.keysToUse(id)).keys;
          throw splitNotShown((field === void 0 ? keys2.find(isSplitKey) : chosen(keys2, field)).name);
        }
        if (field !== void 0 && (table !== "passwords" || field !== "username")) refuse(table === "passwords" ? "The only field of a password item is username." : "An item in this table has no fields.");
        const { value: value2, username } = await sharedOf(table, id);
        if (field === "username") return { value: username };
        return table === "passwords" ? { ...username ? { username } : {}, value: value2.password } : { value: value2 };
      }
      if (table === "passwords") {
        const login = async () => (await this.list("passwords")).find((item) => item.id === id)?.username ?? null;
        if (field === "username") {
          const username2 = await login();
          if (username2 === null) refuse("The username of this login could not be opened.");
          return { value: username2 };
        }
        if (field !== void 0) refuse("The only field of a password item is username.");
        const { password } = await valueOf(table, id), username = await login();
        return { ...username ? { username } : {}, value: password };
      }
      if (table !== "api-keys" && field !== void 0) refuse("An item in this table has no fields.");
      const value = await valueOf(table, id);
      if (table !== "api-keys") return { value };
      const keys = apiKeysOf(value), one = field === void 0 && keys.length > 1 ? null : chosen(keys, field);
      if (!one) return { values: wholeKeysOf(value) };
      if (isSplitKey(one)) throw splitNotShown(one.name);
      return { value: one.value };
    },
    async keysOf(id) {
      return (await this.keysToUse(id)).keys;
    },
    async keysToUse(id, { quiet = false } = {}) {
      const reply = await (quiet ? call : approved)("GET", itemPath("api-keys", id) + (quiet ? "?quiet=true" : "")), shareId = sharedItemId(id);
      if (shareId) {
        const { value } = await openedShared("api-keys", id, reply);
        return { keys: apiKeysOf(value), signer: reply.signer, of: { accountId: reply.shared.account, entryId: String(reply.shared.item).slice("api-key/".length), share: { person: accountId, shareId } } };
      }
      return { keys: apiKeysOf(await openedOf("api-keys", id, reply)), signer: reply.signer };
    },
    async add(table, name, value, { url, username, id = crypto.randomUUID(), level, tags } = {}) {
      const { items, keys, splits } = await listed(table);
      if (items.some((item) => item.name === name || item.id === name)) refuse(`"${name}" is already here. Choose another name, or replace that one if the user wants it.`);
      const login = table === "passwords" ? { id, origins: [normalOrigin(url)], frameSites: [] } : null;
      if (login && (!login.origins[0] || username === void 0)) refuse("A new password needs the address of its site and a username.");
      const missing = `Adding an item needs an authorization for all of ${table}.`;
      if (table === "api-keys") {
        const { reply, whole } = await saveKeys(id, name, [{ name, value }, ...url === void 0 ? [] : [{ name: "URL", value: url }]], null, splits, async (text, fields) => approved("POST", `/tables/${table}/items`, { id, name, sealed: await withNewestKey(keys, table, id, missing, (key, number) => sealAgentItem(key, number, table, id, text)), ...fields }));
        return { id: reply?.id ?? id, name, ...whole ? { note: whole } : {} };
      }
      const sealed = await withNewestKey(keys, table, id, missing, async (key, number) => login ? { sealed: await sealAgentPassword(key, number, id, { password: value }), sealedUsername: await sealAgentUsername(key, number, login, username), sites: login.origins, frameSites: login.frameSites } : { sealed: await sealAgentItem(key, number, table, id, value) });
      const made = await approved("POST", `/tables/${table}/items`, { id, name, ...level === void 0 ? {} : { level }, ...tags ? { tags } : {}, ...sealed });
      return { id: made?.id ?? id, name };
    },
    async replace(table, id, value, field, { revision } = {}) {
      const { items, keys, splits } = await listed(table), found = items.find((item) => item.id === id);
      if (!found) refuse("No authorization covers this item.");
      if (field !== void 0 && table !== "api-keys") refuse("Only an API keys entry has fields that can be replaced.");
      const before = table === "secrets" ? null : await valueOf(table, id);
      if (table === "api-keys") {
        const values = apiKeysOf(before), old = chosen(values, field), { whole } = await saveKeys(id, found.name, values.map((item) => item === old ? { name: old.name, value } : item), { name: found.name, keys: values }, splits, async (text, fields) => approved("PUT", itemPath(table, id, "/value"), { revision: found.revision, sealed: await withNewestKey(keys, table, id, renew, (key, number) => sealAgentItem(key, number, table, id, text)), ...fields }));
        return whole ? { note: whole } : {};
      }
      const sealed = await withNewestKey(keys, table, id, renew, (key, number) => table === "passwords" ? sealAgentPassword(key, number, id, { password: value, notes: before.notes }) : sealAgentItem(key, number, table, id, value));
      await approved("PUT", itemPath(table, id, "/value"), { revision: revision ?? found.revision, sealed });
      return {};
    }
  };
}
export {
  createSealedItems
};
