// A contact of the user's address book: its fields, and how it is read and saved.
const contactFields = Object.freeze([
  { id: "firstName", name: "First name", most: 200, example: "Claire" },
  { id: "lastName", name: "Last name", most: 200, example: "Smith" },
  { id: "company", name: "Company", most: 200, example: "Example Ltd" },
  { id: "email", name: "Email", most: 320, example: "claire@example.com" },
  { id: "cellPhone", name: "Cell phone", most: 80, example: "+1 555 0100" },
  { id: "workPhone", name: "Work phone", most: 80, example: "+1 555 0101" },
  { id: "userId", name: "Passli User ID", most: 128, example: "claire" },
  { id: "notes", name: "Notes", most: 1e4, example: "Met at the spring fair" }
].map(Object.freeze));
const notesMost = contactFields.find(({ id }) => id === "notes").most;
const contactBytes = 4e4;
const text = (value) => typeof value === "string" ? value : "";
const oneLine = (value) => text(value).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").replace(/ {2,}/g, " ").trim();
const lines = (value) => text(value).replace(/\r\n?|[\u2028\u2029]/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "").split("\n").map((line) => line.trimEnd()).join("\n").trim();
const problem = (message) => Object.assign(Error(message), { code: "CONTACT_INVALID" });
const emailKinds = Object.freeze(["Work", "Home", "Other"]);
const phoneKinds = Object.freeze(["Cell", "Work", "Home", "Main", "Work fax", "Home fax", "Fax", "Pager", "Other"]);
const importKinds = [...phoneKinds, "Car", "Radio", "Assistant’s", "TTY", "Callback", "ISDN", "Telex"];
const mostKind = 40;
const alsoCalled = { mobile: "Cell", business: "Work", "other fax": "Fax" };
const mostOf = { email: 320, phone: 80 };
function tidyKind(type, kind) {
  let word = firstPart(oneLine(text(kind).replace(/:/g, " ")), mostKind);
  if (type === "phone") word = word.replace(/(?:^|\s+)phone$/i, "");
  const low = word.toLowerCase(), known = (type === "email" ? emailKinds : importKinds).find((name) => name.toLowerCase() === low) ?? (type === "phone" ? alsoCalled[low] : void 0) ?? word;
  return known;
}
const phoneLabel = (kind) => !kind ? "Phone" : /phone|fax|pager/i.test(kind) ? kind : kind + " phone";
const emailsOf = (contact) => [...contact.email ? [{ kind: contact.emailKind ?? "", value: contact.email }] : [], ...(contact.more ?? []).filter(({ type }) => type === "email").map(({ kind, value }) => ({ kind, value }))];
const phonesOf = (contact) => [...contact.cellPhone ? [{ kind: "Cell", value: contact.cellPhone }] : [], ...contact.workPhone ? [{ kind: "Work", value: contact.workPhone }] : [], ...(contact.more ?? []).filter(({ type }) => type === "phone").map(({ kind, value }) => ({ kind, value }))];
function withLists(contact, { emails, phones: phones2 }) {
  const next = { ...contact }, rest = (type) => (next.more ?? []).filter((item) => item.type !== type), given = (type, items) => items.map((item) => ({ type, kind: tidyKind(type, item.kind), value: oneLine(item.value), main: item.main === true })).filter(({ value }) => value), plainItem = ({ type, kind, value }) => ({ type, kind, value });
  if (emails) {
    const items = given("email", emails), main = items.find((item) => item.main) ?? items[0];
    next.email = main?.value;
    next.emailKind = main?.kind;
    next.more = [...items.filter((item) => item !== main).map(plainItem), ...rest("email")];
  }
  if (phones2) {
    const items = given("phone", phones2), cell = items.find(({ kind }) => kind === "Cell"), work = items.find(({ kind }) => kind === "Work");
    next.cellPhone = cell?.value;
    next.workPhone = work?.value;
    next.more = [...rest("phone"), ...items.filter((item) => item !== cell && item !== work).map(plainItem)];
  }
  return settled(next);
}
function settled(contact) {
  const { more: given = [], emailKind, ...next } = contact;
  for (const [id, value] of Object.entries(next)) if (!value) delete next[id];
  let more = [...given.filter(({ type }) => type === "email"), ...given.filter(({ type }) => type === "phone")], kind = emailKind;
  const up = (id, fits2) => {
    if (next[id]) return;
    const first = more.find(fits2);
    if (!first) return;
    next[id] = first.value;
    more = more.filter((item) => item !== first);
    if (id === "email") kind = first.kind;
  };
  up("email", ({ type }) => type === "email");
  up("cellPhone", ({ type, kind: kind2 }) => type === "phone" && kind2 === "Cell");
  up("workPhone", ({ type, kind: kind2 }) => type === "phone" && kind2 === "Work");
  const seen = /* @__PURE__ */ new Set([next.email && "email " + next.email.toLowerCase(), next.cellPhone && "phone Cell " + next.cellPhone, next.workPhone && "phone Work " + next.workPhone]);
  const named = /* @__PURE__ */ new Set([next.cellPhone, next.workPhone, ...more.filter(({ type, kind: kind2 }) => type === "phone" && kind2).map(({ value }) => value)]);
  more = more.filter(({ type, kind: kind2, value }) => {
    if (type === "phone" && !kind2 && named.has(value)) return false;
    const key = type === "email" ? "email " + value.toLowerCase() : `phone ${kind2} ${value}`;
    return !seen.has(key) && seen.add(key);
  });
  return { ...next, ...next.email && kind ? { emailKind: kind } : {}, ...more.length ? { more } : {} };
}
function moreLines(contact) {
  const count2 = /* @__PURE__ */ new Map([["Cell phone", 1], ["Work phone", 1]]);
  let emails = 1;
  return [...contact.email && contact.emailKind ? [`Email 1 (${contact.emailKind}): ${contact.email}`] : [], ...(contact.more ?? []).map(({ type, kind, value }) => {
    if (type === "email") return `Email ${++emails}${kind ? ` (${kind})` : ""}: ${value}`;
    const label = phoneLabel(kind || "Other"), number = (count2.get(label) ?? 0) + 1;
    count2.set(label, number);
    return `${label}${number > 1 ? " " + number : ""}: ${value}`;
  })];
}
const isAddress = (value) => /^[^\s@]+@[^\s@]+$/.test(value) && value.length <= mostOf.email;
const canBeNumber = (value) => value.replace(/\D/g, "").length >= 3 && [...value].length <= mostOf.phone;
const isNumber = (value) => /^[+(\d][\d\s().+\-/,;*#]*(?:(?:ext|extension|x)\.?\s*\d+)?$/i.test(value) && canBeNumber(value);
const labelKinds = new Map(importKinds.map((kind) => [phoneLabel(kind), kind]));
function lineItem(line, anyKind = false) {
  if (line.length > 450 || !line.includes(": ")) return null;
  const email = /^Email (?:(\d{1,3})(?: \((.+)\))?|\(also\)): (\S+)$/.exec(line);
  if (email) return isAddress(email[3]) && (email[1] !== "1" || email[2]) && email[1] !== "0" ? { type: "email", kind: tidyKind("email", email[2]), value: email[3], first: email[1] === "1" } : null;
  const phone = /^([^:]+?)(?: (?:(\d{1,3})|(\(also\))))?: (.+)$/.exec(line);
  if (!phone || !isNumber(phone[4]) || phone[2] && +phone[2] < 2) return null;
  const [, label, number, also, value] = phone, kind = labelKinds.get(label) ?? (anyKind && /phone|fax|pager/i.test(label) ? tidyKind("phone", label) : void 0), boxed = kind === "Cell" || kind === "Work";
  return kind === void 0 || boxed && !number && !also || also && !boxed ? null : { type: "phone", kind, value };
}
function takeLines(contact, { anyKind = false } = {}) {
  const more = [...contact.more ?? []], left = [];
  let { emailKind } = contact, own = anyKind;
  for (const line of text(contact.notes).split("\n")) {
    const item = lineItem(line, own);
    if (!item || item.first && item.value !== contact.email) {
      own = false;
      left.push(line);
      continue;
    }
    if (item.first) emailKind ||= item.kind;
    else {
      const { type, kind, value } = item;
      if (!more.some((other) => other.type === type && (type === "email" ? sameValue(type, other.value, value) : other.value === value && other.kind === kind))) more.push({ type, kind, value });
    }
  }
  return more.length === (contact.more ?? []).length && emailKind === contact.emailKind ? contact : settled({ ...contact, emailKind, more, notes: lines(left.join("\n")) });
}
function cleanContact(value) {
  let contact = {};
  for (const { id, name, most } of contactFields) {
    if (value?.[id] !== void 0 && value[id] !== null && typeof value[id] !== "string") throw problem(name + " must be text.");
    const clean = id === "notes" ? lines(value?.[id]) : oneLine(value?.[id]);
    if ([...clean].length > most) throw problem(`${name} is too long: at most ${most.toLocaleString("en-US")} characters.`);
    if (clean) contact[id] = clean;
  }
  const more = (value?.more ?? []).map((item) => ({ type: item.type === "email" ? "email" : "phone", kind: tidyKind(item.type, item.kind), value: oneLine(item.value) })).filter(({ value: value2 }) => value2);
  for (const { type, value: value2 } of more) if ([...value2].length > mostOf[type]) throw problem(`${type === "email" ? "An email address" : "A phone number"} is too long: at most ${mostOf[type]} characters.`);
  contact = settled({ ...contact, emailKind: tidyKind("email", value?.emailKind), more });
  if (!Object.keys(contact).some((id) => id !== "notes")) throw problem("Enter a name, company, email address or phone number.");
  if ([...savedNotes(contact)].length > notesMost) throw problem(`The notes and the further emails and phone numbers are too long together: at most ${notesMost.toLocaleString("en-US")} characters.`);
  if (new TextEncoder().encode(JSON.stringify(packContact(contact))).length > contactBytes) throw problem("This contact is too long. Shorten the notes.");
  return contact;
}
const savedNotes = (contact) => withNotes("", [...moreLines(contact), text(contact.notes)]);
function packContact(contact) {
  const saved = { ...contact, notes: savedNotes(contact) };
  return JSON.stringify({ ...Object.fromEntries(contactFields.flatMap(({ id }) => saved[id] ? [[id, saved[id]]] : [])), ...contact.emailKind ? { emailKind: contact.emailKind } : {}, more: (contact.more ?? []).map((item) => item.type === "phone" && !item.kind ? { ...item, kind: "Other", unset: true } : item) });
}
function readContact(packed) {
  const value = JSON.parse(packed);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw problem("This contact has an unknown format.");
  const contact = Object.fromEntries(contactFields.flatMap(({ id }) => typeof value[id] === "string" && value[id] ? [[id, value[id]]] : []));
  if (!Array.isArray(value.more)) return takeLines(contact);
  const known = { ...contact, ...typeof value.emailKind === "string" && value.emailKind ? { emailKind: value.emailKind } : {}, more: value.more.filter((item) => ["email", "phone"].includes(item?.type) && typeof item.kind === "string" && typeof item.value === "string" && item.value).map(({ type, kind, value: value2, unset }) => ({ type, kind: type === "phone" && unset === true ? "" : kind, value: value2 })) };
  const twice = moreLines(known);
  if (!twice.length) return contact;
  const left = text(contact.notes).split("\n");
  for (const line of twice) {
    const at = left.indexOf(line);
    if (at >= 0) left.splice(at, 1);
  }
  return settled({ ...known, notes: lines(left.join("\n")) });
}
const fullName = (contact) => [contact.firstName, contact.lastName].filter(Boolean).join(" ");
const contactName = (contact) => fullName(contact) || contact.company || contact.email || contact.cellPhone || contact.workPhone || contact.more?.[0]?.value || contact.userId || "No name";
const plain = (value) => text(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}@.+_-]+/gu, " ").trim();
function findContacts(contacts, query) {
  const wanted = plain(query), words = wanted.split(" ").filter(Boolean), digits = digitsOf(query);
  if (!words.length) return [];
  const exact = contacts.filter((contact) => [fullName(contact), contact.company, ...emailsOf(contact).map(({ value }) => value), contact.userId].some((value) => value && plain(value) === wanted) || digits.length >= 7 && (phonesOf(contact).some(({ value }) => samePhone(value, query)) || inNotes(contact, "phone", query)));
  if (exact.length) return exact;
  const among = (contact, fits2) => {
    const parts = [fullName(contact), contact.company, ...emailsOf(contact).map(({ value }) => value)].flatMap((value) => plain(value).split(" ")).filter(Boolean);
    return words.every((word) => parts.some((part) => fits2(part, word)));
  };
  const whole = contacts.filter((contact) => among(contact, (part, word) => part === word));
  return whole.length ? whole : contacts.filter((contact) => among(contact, (part, word) => part.startsWith(word)));
}
const digitsOf = (value) => text(value).replace(/\D/g, "").replace(/^00/, "");
function samePhone(a, b) {
  const first = digitsOf(a), second = digitsOf(b);
  if (!first || !second) return plain(a) === plain(b);
  return first === second || Math.min(first.length, second.length) >= 9 && (first.endsWith(second.replace(/^0/, "")) || second.endsWith(first.replace(/^0/, "")));
}
const sameValue = (id, a, b) => id === "phone" || id === "cellPhone" || id === "workPhone" ? samePhone(a, b) : id === "email" ? plain(a) === plain(b) : a === b;
const noteLines = (contact) => lines(contact.notes).split("\n").filter((line) => line.trim());
const withNotes = (notes, more) => [lines(notes), ...more].filter(Boolean).join("\n");
const inNotes = (contact, id, value) => noteLines(contact).some((line) => {
  const at = line.indexOf(": ");
  return at > 0 && at < 60 && sameValue(id, line.slice(at + 2), value);
});
const has = (contact, type, value) => (type === "email" ? emailsOf(contact) : phonesOf(contact)).some((item) => sameValue(type, item.value, value)) || inNotes(contact, type, value);
const fits = (contact) => [...savedNotes(contact)].length <= notesMost && new TextEncoder().encode(JSON.stringify(packContact(contact))).length <= contactBytes;
const flag = (letter) => /^[\u{1f1e6}-\u{1f1ff}]$/u.test(letter);
function firstPart(value, most) {
  const letters = [...value];
  if (letters.length <= most) return value;
  const together = (end2) => {
    if (/^[\p{M}\u200d\u1160-\u11ff\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]$/u.test(letters[end2]) || letters[end2 - 1] === "‍") return true;
    if (!flag(letters[end2]) || !flag(letters[end2 - 1])) return false;
    let before = end2;
    while (before && flag(letters[before - 1])) before--;
    return (end2 - before) % 2 === 1;
  };
  let end = most;
  while (end && most - end < 50 && together(end)) end--;
  return letters.slice(0, end && most - end < 50 ? end : most).join("").trimEnd();
}
const count = (value) => value.toLocaleString("en-US");
const kinds = (contact, type) => JSON.stringify([type === "email" ? contact.emailKind ?? "" : "", ...(contact.more ?? []).filter((item) => item.type === type).map(({ kind, value }) => [kind, value])]);
const changedFields = (before, after) => [...contactFields.filter(({ id }) => (before[id] ?? "") !== (after[id] ?? "")).map(({ id }) => id), ...kinds(before, "email") === kinds(after, "email") ? [] : ["emails"], ...kinds(before, "phone") === kinds(after, "phone") ? [] : ["phones"]];
const nameKey = (contact) => plain(fullName(contact)) || fullName(contact).toLowerCase();
const who = (contact) => nameKey(contact) ? "n" + nameKey(contact) : plain(contact.company) ? "c" + plain(contact.company) : "";
const namesFit = (a, b) => {
  const one = who(a), two = who(b);
  return one === two || !one || !two;
};
const phones = (contact) => [contact.cellPhone, contact.workPhone].filter(Boolean);
const ownPhones = (contact) => phonesOf(contact).filter(({ kind }) => !/fax|main|assistant/i.test(kind)).map(({ value }) => value);
const allPhones = (contact) => phonesOf(contact).map(({ value }) => value);
const onlyNumber = (contact) => !who(contact) && !contact.email && !ownPhones(contact).length;
const sharePhone = (a, b, every) => {
  const of = !every ? phones : onlyNumber(b) ? allPhones : ownPhones;
  return of(a).some((one) => of(b).some((two) => samePhone(one, two)));
};
const emailKnown = (a, b) => !!b.email && has(a, "email", b.email);
const sharesEmail = (a, b) => emailKnown(a, b) || emailKnown(b, a);
const sharesAddress = (a, b, every) => sharesEmail(a, b) || (a.email && b.email ? !!a.cellPhone && !!b.cellPhone && samePhone(a.cellPhone, b.cellPhone) : sharePhone(a, b, every));
function samePerson(a, b, every = true) {
  if (!nameKey(a) && !nameKey(b) && (every ? !!a.email && sameValue("email", a.email, b.email) : sharesEmail(a, b))) return true;
  if (!namesFit(a, b)) return false;
  if (sharesAddress(a, b, every)) return true;
  const named = !!nameKey(a) && nameKey(a) === nameKey(b), company = plain(a.company), other = plain(b.company);
  if (!nameKey(a) && !nameKey(b)) return !!company && company === other && !(a.email && b.email) && !(phones(a).length && phones(b).length);
  if (!named || a.email && b.email) return false;
  if (company && company === other) return true;
  return !(company && other) && !(phones(a).length && phones(b).length);
}
export {
  changedFields,
  cleanContact,
  contactFields,
  contactName,
  emailsOf,
  findContacts,
  packContact,
  phonesOf,
  readContact,
  samePerson,
  withLists
};
