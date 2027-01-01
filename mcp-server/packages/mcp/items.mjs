// Lists, reads and changes items once Passli allows it.
import { agentStores, piiKeyStores } from "../store-keys.mjs";
import { itemPath } from "../passli-api/sealed-items.mjs";
import { isSplitKey } from "../split-api-keys.mjs";
import { recordTypesNamed } from "./record-types.mjs";
import { isDisabled } from "../item-disabled.mjs";
import { linkWithKey, requestWithKey } from "./service-request.mjs";
import { accountCallOf } from "../account-calls.mjs";
import { walletChains } from "../../scripts/dev/agent-step-rules.mjs";
import { entryService, hostsOfService, serviceId } from "../service-keys.mjs";
const labelsOf = (fields) => Object.fromEntries(Object.entries(fields).map(([id, { label }]) => [id, label ?? id]));
const connectComputer = "To log in with a key: add its publicKey to authorized_keys on the server. On each computer that logs in, the user sets up the Passli SSH agent once: Passli shows how under Set up SSH, on the page with the SSH keys. The first login from there asks their phone which keys it may use.";
const maxListed = 200;
const maxAttempts = 20;
const filled = (value) => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== void 0 && item !== null && item !== "" && item !== false && !(Array.isArray(item) && !item.length)));
function createChatItems({ call, approved, sealed, personal, contacts, onPhone, send, outside, splitUse = null }) {
  const isPersonal = (table) => piiKeyStores.includes(table);
  const listOf = {
    devices: async () => (await call("GET", "/devices")).devices.map(({ id, name }) => ({ id, name })),
    keys: async () => (await call("GET", "/keys")).keys.filter((key) => key.id.startsWith("passkey:") || key.chain).map(({ id, name, site, account, level, disabled, chain }) => ({ id, name, site, account, level, disabled, ...chain ? { wallet: chain } : {} })),
    totp: async () => (await call("GET", "/tables/totp/items")).items.map(({ id, name, issuer, account, disabledAt, sharedBy }) => ({ id, name, issuer, account, disabledAt, sharedBy }))
  };
  const stored = async (table) => (await sealed.list(table)).map(({ id, name, username, sites, tags, level, phoneOnly, disabledAt, sharedBy }) => ({ id, name, username, sites, tags, level, onlyOnPhone: phoneOnly, disabledAt, sharedBy }));
  const keyPath = (id, part = "") => itemPath("keys", id, part).replace("/tables/keys/items/", "/keys/");
  const done = (item, name = item.name) => ({ done: true, id: item.id, name, ...item.person ? { person: item.person } : {} });
  async function ssh() {
    const { keys } = await call("GET", "/ssh/keys"), views = [];
    for (const profile of /* @__PURE__ */ new Set([0, ...keys.map((key) => key.profile)])) views.push(await call("GET", "/ssh/rules?profile=" + profile));
    const every = (name) => [...new Map(views.flatMap((view) => view[name]).map((item) => [item.id + (item.sourceId ?? ""), item])).values()];
    return { keys: keys.map(({ id, name, publicKey, status, profile }) => filled({ id, name, publicKey, status, profile })), computers: views[0].computers, attempts: every("attempts").sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, maxAttempts), next: connectComputer };
  }
  const entryOf = async ({ id, name }) => {
    const { keys: values, signer, of } = await sealed.keysToUse(id);
    if (values.some(isSplitKey) && signer && splitUse) return { name, values, split: { id, name, keys: values, signer, of } };
    if (values.some(isSplitKey)) throw Error("This key is split between the user and Passli, and this version of the connector cannot use it yet. Nothing was sent.");
    return { name, values };
  };
  return {
    async detail({ item, field, person }) {
      const own = await personal.detail({ item, field, person });
      if (own) return { detail: own, unapproved: true };
      const { name, field: shown, value, unapproved } = await onPhone("/details", { record: item, field, ...person === void 0 ? {} : { person } });
      return { detail: { name, field: shown, value }, unapproved: unapproved === true };
    },
    async sign({ content, file }) {
      const { id, signed } = await approved("POST", "/official-signatures", { content }).catch((error) => {
        throw ["authorization_required", "not_for_programs"].includes(error.code) ? Error("This AI may not ask for the user's personal signature. The user can give it Sign as me on the Authorizations page in Passli. Nothing was signed.") : error;
      });
      return { signed: true, id, ...file ? { file: signed } : { next: "The user finds the signed file in Passli, on the Logs page under Personal signatures." } };
    },
    async typedSecret({ name, level }) {
      const { secretId } = await onPhone("/tables/secrets/typed", { name, ...level === void 0 ? {} : { level } });
      return { done: true, id: secretId, name };
    },
    async list(table, find, count = false) {
      if (table === "record-types") {
        const types = recordTypesNamed(find);
        return count ? { total: Object.keys(types).length } : { types };
      }
      if (table === "ssh-computers") {
        const all2 = await ssh();
        return count ? { keys: all2.keys.length, computers: all2.computers.length } : all2;
      }
      if (table === "contacts") {
        const { items, closed } = await contacts.list(find);
        return { total: items.length, ...count ? {} : { items: items.slice(0, maxListed) }, ...closed ? { notOpened: closed } : {} };
      }
      const about = isPersonal(table) ? await personal.list(table) : null;
      const text = find.trim().toLowerCase(), all = (about ? about.items.map(({ id, name, type, typeName, people }) => ({ id, name, type, typeName, people })) : await (listOf[table]?.() ?? (table === "api-keys" ? sealed.keyNames() : stored(table)))).map(filled), found = all.filter((item) => Object.entries(item).some(([key, value]) => !["id", "type"].includes(key) && [value].flat().some((part) => typeof part === "string" && part.toLowerCase().includes(text))));
      const how = (test) => found.filter(test).length, off = (item) => item.disabled || isDisabled(item), shared = how((item) => item.sharedBy);
      const passkey = (item) => !item.wallet, numbers = table === "keys" ? { passkeys: how(passkey), disabledPasskeys: how((item) => passkey(item) && off(item)) } : { total: found.length, ...shared ? { sharedByOthers: shared } : {}, ...about || table === "devices" ? {} : { disabled: how(off) } };
      if (count) return numbers;
      return { total: found.length, ...numbers, items: found.slice(0, maxListed), ...about ? { note: about.note, types: Object.fromEntries(about.types.map(({ id, fields }) => [id, id.startsWith("custom:") ? labelsOf(fields) : Object.keys(fields)])), required: filled(Object.fromEntries(about.types.map(({ id, fields }) => [id, Object.keys(fields).filter((key) => fields[key].required)]))) } : {} };
    },
    async request(item, asked, before) {
      const entry = await entryOf(item);
      return { name: item.name, ...await outside("service request", ["GET", "HEAD"].includes(asked.method ?? "GET"), () => entry.split ? splitUse.request(entry.split, asked, before) : requestWithKey(entry, asked, { send, before })) };
    },
    async fileLink(item, asked, before) {
      const entry = await entryOf(item);
      return { name: item.name, ...await outside("file link", true, () => entry.split ? splitUse.link(entry.split, asked, before) : linkWithKey(entry, asked, { send, before })) };
    },
    async read({ table, id, name, person }, field) {
      if (table === "api-keys") throw Error("An API key stays in Passli. Use it with passli_request.");
      if (isPersonal(table)) return { name, ...person ? { person } : {}, ...await personal.read(table, id, field) };
      if (table !== "totp") return { name, ...await sealed.read(table, id, field) };
      const [now, next] = (await approved("GET", itemPath("totp", id, "/code"))).codes;
      if (!now) throw Error("This authenticator shows no code now.");
      return { name, code: now.code, validUntil: now.validUntil, ...next ? { next: next.code } : {} };
    },
    readContact: (item, field) => contacts.read(item, field),
    async changeContact({ action, item }, { value, field }) {
      return { done: true, ...await (action === "add" ? contacts.add(value) : action === "replace" ? contacts.replace(item, value, field) : contacts.remove(item)) };
    },
    async changeMany({ table, action, level }, { items, refused = [] }) {
      const exact = action === "set-level" || action === "delete" && table !== "keys", { done: done2 } = await approved("POST", table === "keys" ? "/keys/changes" : `/tables/${table}/changes`, { action, items: items.map(({ id, revision }) => ({ id, ...exact ? { revision } : {} })), ...level === void 0 ? {} : { level } });
      return { done: done2, items: items.map(({ name }) => name), ...refused.length ? { notChanged: refused.map(({ item, reason }) => ({ item, reason })) } : {} };
    },
    async account({ method, path, body, find }) {
      const page = (value) => Math.min(Number(value) || maxListed, maxListed);
      if (method === "GET" && path.split("?")[0] === "/changes") {
        const query = new URLSearchParams(path.split("?")[1]);
        query.set("limit", page(query.get("limit")));
        path = "/changes?" + query;
      } else if (path === "/changes/of-item") body = { ...body, limit: page(body?.limit) };
      const { hides = [] } = accountCallOf(method, path), answer = await approved(method, path, body), text = find?.trim().toLowerCase(), left = {};
      const shown = JSON.parse(JSON.stringify(answer ?? {}, (key, value) => hides.includes(key) ? void 0 : value));
      for (const [name, list] of Object.entries(shown)) if (Array.isArray(list)) {
        const found = text ? list.filter((entry) => JSON.stringify(entry).toLowerCase().includes(text)) : list;
        shown[name] = found.slice(0, maxListed);
        if (found.length > maxListed) left[name] = found.length - maxListed;
      }
      return { ...shown, ...Object.keys(left).length ? { notShown: left } : {} };
    },
    async change({ table, action, name, level, hours, wallet }, item, { value, field, url, username, type }) {
      if (action === "add") {
        if (isPersonal(table)) return { done: true, ...await personal.add(table, { name, type }, value) };
        if (wallet) {
          const { id: id2 } = await approved("POST", "/keys", { kind: wallet, name });
          return { done: true, id: id2, name, wallet: Object.keys(walletChains).find((name2) => walletChains[name2] === wallet) };
        }
        if (table === "keys") {
          const { id: id2, name: made, publicKey } = await approved("POST", "/ssh/keys", { name });
          return { done: true, id: id2, name: made, publicKey, next: connectComputer };
        }
        if (table === "api-keys" && url !== void 0 && hostsOfService(entryService(name)).length) throw Error("Passli knows the address of this service. Leave url out.");
        return { done: true, ...await sealed.add(table, name, value, { url, username }) };
      }
      if (table === "api-keys" && action === "replace" && field !== void 0 && ["url", "s3 endpoint"].includes(serviceId(field))) throw Error("Only the user can change where a key is sent, on the API keys page in Passli.");
      if (table === "api-keys" && action === "rename" && serviceId(entryService(item.name)) !== serviceId(entryService(name))) throw Error(`Only the user can change the service of a key. You can change what follows it, such as "${entryService(item.name)}: work".`);
      if (isPersonal(table)) {
        if (action === "replace") await personal.replace(table, item.id, value, field);
        else await personal.remove(table, item.id);
        return done(item);
      }
      if (table === "devices") {
        const { name: now } = await approved("PATCH", `/devices/${item.id}`, { name });
        return { ...done(item, now), previousName: item.name };
      }
      const { id, revision } = item, path = table === "keys" ? (part) => keyPath(id, part) : (part) => itemPath(table, id, part), store = agentStores.includes(table);
      if (action === "replace") return { ...done(item), ...await sealed.replace(table, id, value, field) };
      if (action === "rename") await approved("PATCH", path(""), { ...store ? { revision } : {}, name });
      if (action === "set-level") await approved("PUT", path("/level"), { ...store ? { revision } : {}, level });
      if (action === "disable") await approved("POST", path("/disable"), {});
      if (action === "enable" && !item.enabled) await approved("POST", path("/enable"), { ...table === "keys" ? {} : { revision }, hours: id.startsWith("signing:") ? null : hours });
      if (action === "delete") await approved("DELETE", path("") + (store ? "?revision=" + revision : ""));
      return { ...done(item, action === "rename" ? name : void 0), ...item.enabledUntil ? { enabledUntil: item.enabledUntil } : {} };
    }
  };
}
export {
  createChatItems
};
