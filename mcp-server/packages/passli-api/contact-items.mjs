// Contacts, through the public API.
import { openAgentItem, openHeldKeys, sealAgentItem } from "../agent-key-seal.mjs";
import { agentItemKey, agentNewestKey } from "../agent-key-bundle.mjs";
import { changedFields, cleanContact, contactFields, contactName, emailsOf, findContacts, packContact, phonesOf, readContact, samePerson, withLists } from "../contacts.mjs";
import { itemPath } from "./sealed-items.mjs";
const table = "contacts";
const atOnce = 200;
const mostChoices = 20;
const refuse = (message) => {
  throw Object.assign(Error(message), { code: "item_refused" });
};
const renew = "Your authorization has no key for Contacts. Ask the user to choose Renew on the Authorizations page.";
const listNames = ["emails", "phones"];
const fieldNames = [...contactFields.map(({ id }) => id), ...listNames];
const same = (a, b) => !!a && a.trim().toLowerCase() === b.trim().toLowerCase();
const about = ({ id, contact }) => [contactName(contact), ...(contact.company || contact.email ? [contact.company, contact.email] : [contact.cellPhone]).filter((value) => value && value !== contactName(contact)), "ID " + id].join(", ");
const checkedField = (field) => {
  const found = fieldNames.find((id) => same(id, field)) ?? contactFields.find(({ name }) => same(name, field))?.id;
  return found ?? refuse(`The fields of a contact are ${fieldNames.join(", ")}.`);
};
function fieldsFrom(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) refuse(`Give value as JSON with any of ${fieldNames.join(", ")}.`);
  const other = Object.keys(value).find((key) => !fieldNames.includes(key));
  if (other !== void 0) refuse(`A contact has no field ${other.slice(0, 60)}. Its fields are ${fieldNames.join(", ")}. Put anything else in notes.`);
  for (const [list, ...single] of [["emails", "email"], ["phones", "cellPhone", "workPhone"]]) if (value[list] !== void 0) {
    if (single.some((field) => value[field] !== void 0)) refuse(`Give either ${list} or ${single.join(" and ")}.`);
    if (!Array.isArray(value[list]) || value[list].some((item) => typeof item?.value !== "string" || item.kind !== void 0 && typeof item.kind !== "string")) refuse(`${list} is the whole list, as JSON: [{"kind":"${list === "emails" ? "Work" : "Home"}","value":"..."}].`);
  }
  return value;
}
const mainEmail = (contact, { email, ...fields }) => email && !same(contact.email, email) && emailsOf(contact).some(({ value }) => same(value, email)) ? { ...withLists(contact, { emails: emailsOf(contact).map((item) => ({ ...item, main: same(item.value, email) })) }), ...fields } : { ...contact, ...fields, ...email === void 0 ? {} : { email } };
const changedBy = (contact, { emails, phones, ...fields }) => withLists(mainEmail(contact, fields), { emails, phones });
function shown(contact) {
  const { more, emailKind, ...fields } = contact, type = (name) => more?.some((item) => item.type === name);
  return { ...fields, ...emailKind || type("email") ? { emails: listOf.emails(contact) } : {}, ...type("phone") ? { phones: listOf.phones(contact) } : {} };
}
const listOf = { emails: (contact) => emailsOf(contact).map(({ kind, value }, at) => ({ ...kind ? { kind } : {}, value, ...at ? {} : { main: true } })), phones: (contact) => phonesOf(contact).map(({ kind, value }) => ({ ...kind ? { kind } : {}, value })) };
function createContactItems({ call, accountId, agentId, encryptionPrivateKey, once = (_, work) => work() }) {
  const bundlesOf = (keys) => Promise.all(keys.map((key) => openHeldKeys(encryptionPrivateKey, key, { account: accountId, agentId })));
  async function openCard(bundles, { id, sealed, revision }) {
    for (const bundle of bundles) {
      const raw = agentItemKey(bundle, table, id, sealed.key);
      if (!raw) continue;
      try {
        return { id, revision, contact: readContact(await openAgentItem(raw, table, id, sealed)) };
      } catch {
      } finally {
        raw.fill(0);
      }
    }
    return null;
  }
  async function all() {
    const cards = [], contacts = [];
    let after, keys = [];
    do {
      const page = await call("GET", `/tables/${table}/items` + (after ? "?after=" + after : ""));
      cards.push(...page.items);
      ({ keys } = page);
      after = page.next;
    } while (after);
    const bundles = await bundlesOf(keys);
    for (let at = 0; at < cards.length; at += atOnce) contacts.push(...await Promise.all(cards.slice(at, at + atOnce).map((card) => openCard(bundles, card))));
    const opened = contacts.filter(Boolean);
    if (cards.length && !opened.length) refuse(renew);
    return { contacts: opened, keys, closed: cards.length - opened.length };
  }
  const named = ({ contacts }, text) => {
    const byId = contacts.find(({ id }) => id === text.trim());
    if (byId) return [byId];
    const people = new Map(contacts.map((entry) => [entry.contact, entry]));
    return findContacts([...people.keys()], text).map((contact) => people.get(contact));
  };
  const byName = (a, b) => contactName(a.contact).localeCompare(contactName(b.contact), "en", { sensitivity: "base" }) || (a.id < b.id ? -1 : 1);
  function one(book, text, { exactly = false } = {}) {
    const found = named(book, text).sort(byName), unread = book.closed ? ` ${book.closed} contacts could not be opened: ask the user to choose Renew on the Authorizations page.` : "";
    if (!found.length) refuse("Nobody in Contacts fits this." + unread);
    if (found.length > 1) refuse(`${found.length} contacts fit this. Ask the user which one, then send its ID: ${found.slice(0, mostChoices).map(about).join("; ")}${found.length > mostChoices ? "; and more" : ""}.`);
    const [{ id, contact }] = found;
    if (exactly && id !== text.trim() && ![contactName(contact), ...emailsOf(contact).map(({ value }) => value)].some((value) => same(value, text))) refuse(`This is not the whole name. If the user means ${about(found[0])}, send that ID.`);
    return found[0];
  }
  async function seal(keys, id, contact) {
    let best = null, number = 0;
    for (const bundle of await bundlesOf(keys)) {
      const newest = agentNewestKey(bundle, table, id);
      if (newest > number) {
        best = bundle;
        number = newest;
      }
    }
    const raw = best && agentItemKey(best, table, id, number);
    if (!raw) refuse(renew);
    try {
      return await sealAgentItem(raw, number, table, id, packContact(contact));
    } finally {
      raw.fill(0);
    }
  }
  return {
    async list(find = "") {
      const book = await all(), text = find.trim().toLowerCase(), inside = ({ contact }) => [contactName(contact), contact.company, ...emailsOf(contact).map(({ value }) => value)].some((value) => value?.toLowerCase().includes(text));
      const found = (text ? [.../* @__PURE__ */ new Set([...named(book, find), ...book.contacts.filter(inside)])] : book.contacts).sort(byName);
      return { items: found.map(({ id, contact }) => ({ id, name: contactName(contact), ...contact.company ? { company: contact.company } : {}, ...contact.email ? { email: contact.email } : {} })), closed: book.closed };
    },
    async read(item, field) {
      const wanted = field === void 0 ? null : checkedField(field), book = await all(), { id, contact } = one(book, item), name = contactName(contact), data = shown(contact), value = wanted && (listOf[wanted]?.(contact) ?? contact[wanted]);
      if (wanted && !value?.length) refuse(`${name} has no ${wanted}. It has: ${Object.keys(data).join(", ")}.`);
      return { id, name, ...wanted ? { field: wanted, value } : { data }, ...book.closed ? { notOpened: book.closed } : {} };
    },
    async add(text) {
      const contact = cleanContact(changedBy({}, fieldsFrom(text))), id = crypto.randomUUID();
      const { keys } = await once("find contact", async () => {
        const { contacts, keys: keys2 } = await all(), there = contacts.find((entry) => samePerson(entry.contact, contact));
        if (there) refuse(`This person is already here: ${about(there)}. Change that contact instead.`);
        return { keys: keys2 };
      });
      const made = await call("POST", `/tables/${table}/items`, { id, sealed: await seal(keys, id, contact) });
      return { id: made.id, name: contactName(contact) };
    },
    async replace(item, text, field) {
      const name = field === void 0 ? void 0 : checkedField(field), change = name === void 0 ? fieldsFrom(text) : listNames.includes(name) ? fieldsFrom(`{"${name}":${text}}`) : { [name]: text };
      const { found, keys } = await once("find contact", async () => {
        const book = await all();
        return { found: one(book, item, { exactly: true }), keys: book.keys };
      });
      const next = cleanContact(changedBy(found.contact, change)), fields = changedFields(found.contact, next), done = { id: found.id, name: contactName(next) };
      if (fields.length) await call("PUT", itemPath(table, found.id, "/value"), { revision: found.revision, sealed: await seal(keys, found.id, next) });
      return { ...done, changed: fields };
    },
    async remove(item) {
      const { found } = await once("find contact", async () => ({ found: one(await all(), item, { exactly: true }) }));
      await call("DELETE", itemPath(table, found.id) + "?revision=" + found.revision);
      return { id: found.id, name: contactName(found.contact) };
    }
  };
}
export {
  createContactItems
};
