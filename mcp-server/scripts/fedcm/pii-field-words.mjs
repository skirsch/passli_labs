// The words that mean a field of a personal record.
const plain = (value) => typeof value !== "string" ? "" : value.normalize("NFKC").toLowerCase().replace(/#\s*$|(?<!yes\s*\/\s*)\b(?:no|nr|num)\.?\s*$/u, "number").replace(/[^\p{L}\p{M}\p{N}]+/gu, "").replaceAll("licence", "license").replaceAll("colour", "color").replaceAll("organisation", "organization");
const meanings = [
  "expiration, expiration date, expiry, expiry date, exp date, valid until, valid thru, valid through, good thru | expires, expires on, exp, document expiration",
  "birth date, date of birth, birthday, dob | born",
  "birth place, place of birth | born in",
  "issue date, date of issue, date issued | issued on, issued",
  "start date, date started | started on, medication start date",
  "end date, date ended, stop date | ended on, medication end date",
  "card number, credit card number, debit card number | cc number, pan",
  "security code, card security code, card verification code, cvv, cvv2, cvc, cvc2, csc, cid | verification code",
  "cardholder, cardholder name, card holder, card holder name, name on card, name on the card | name, holder",
  "card type, type of card, card brand | brand, card network",
  "issuing bank, card issuer | issuer, bank, bank name, name of bank",
  "bank, bank name, name of bank |",
  "account holder, account holder name, account owner | name on account, name on the account, account name",
  "account number, bank account number, acct number |",
  "routing number, bank routing number, routing transit number, aba number, aba routing number | aba, rtn",
  "iban, iban number, international bank account number |",
  "phone number, telephone number | phone, telephone, tel",
  "member services phone, member services phone number | member services number, member services, customer service phone, customer service number",
  "email, email address, e-mail address |",
  "website, web site, web address, website url | homepage, home page, url",
  "street, street address, address line 1, street and number | address",
  "city, town |",
  "region, state, province, state or province, state / province |",
  "postal code, zip, zip code, post code |",
  "country | country name",
  "full name | legal name",
  "legal name, company name, business name | company, name, organization",
  "holder name, name of holder | full name, name",
  "member name, name of member | full name",
  "organization name, name of organization | organization, company, club",
  "passport number, passport id | passport, document number, id number",
  "license number, driver license number, drivers license number, driving license number, dl number | document number, id number",
  "id number, identification number | id, document number",
  "issuing country, country of issue | country, issued by",
  "issuing region, issuing state, issuing province, issuing state / province, state of issue | state, province, issued by",
  "issuer, issuing authority | issued by",
  "nationality, citizenship |",
  "gender, sex |",
  "mrz, machine readable zone |",
  "registration number, company registration number, business registration number | company number, business registration",
  "member number, member id, membership number, membership id, subscriber id, subscriber number |",
  "medicare number, medicare id, medicare card number, mbi, medicare beneficiary identifier |",
  "group number, group id, policy group number |",
  "policy number, insurance policy number, policy no | contract number",
  "policy end date | expiration date, expiry, expiry date, expires, valid until, renewal date, renews on, end date",
  "policy start date | effective date, start date",
  "policy kind, kind of insurance, type of insurance, insurance type, policy type | kind, type",
  "company | insurance company, insurer, insurance provider, insurance carrier, provider, carrier",
  "claims phone, phone for claims, claims phone number, claims number | phone, phone number",
  "insured, who is insured, who or what is insured, name of insured, insured person | name",
  "plan issuer, insurer, insurance company, insurance provider, insurance carrier | provider, carrier",
  "provider | insurer, insurance company, insurance provider, insurance carrier, carrier",
  "plan name, name of plan | plan",
  "rxbin, rx bin number | bin, bin number",
  "rxpcn, rx pcn number | pcn, pcn number",
  "rx group, rx group number, rxgrp |",
  "part a start date, part a coverage start date | part a",
  "part b start date, part b coverage start date | part b",
  "medication name, drug name, name of medication | medication, medicine, drug, name",
  "dose, dosage |",
  "prescriber, prescribing doctor | prescribed by, doctor, physician",
  "substance, allergen | allergy",
  "reaction | allergic reaction",
  "make | manufacturer, brand",
  "vin, vin number, vehicle identification number, chassis number |",
  "license plate, license plate number, plate number, number plate, registration plate | plate, vehicle registration",
  "address, wallet address, crypto address, public address |",
  "network, blockchain | chain",
  "asset | coin, token",
  "memo or tag, destination tag, destination memo | memo, tag",
  "known traveler number, known traveller number, ktn, tsa number, tsa precheck number |",
  "notes, note, comments, remarks | comment"
].map((line) => {
  const [names, words] = line.split("|").map((part) => part.split(",").map(plain).filter(Boolean));
  return { names: new Set(names), asked: /* @__PURE__ */ new Set([...names, ...words]) };
});
const namesOf = (id, { label, apiName, apiAliases = [], autocomplete } = {}) => [id, label, apiName, ...apiAliases, autocomplete].map(plain).filter(Boolean);
const wordsOf = (value) => " " + value.normalize("NFKC").replace(new RegExp("([\\p{Ll}\\p{N}])(\\p{Lu})", "gu"), "$1 $2").toLowerCase().replace(/#\s*$|(?<!yes\s*\/\s*)\b(?:no|nr|num)\.?\s*$/u, " number").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() + " ";
const isApplicability = (id) => id.endsWith("Applicability");
function fieldsNamed(fields, wanted) {
  if (Object.hasOwn(fields, wanted)) return [wanted];
  const text = plain(wanted);
  if (!text) return [];
  const all = Object.entries(fields).map(([id, field]) => ({ id, label: typeof field?.label === "string" ? field.label : "", names: namesOf(id, field) })), own = all.filter(({ id }) => !isApplicability(id)), part = wordsOf(wanted), exact = wanted.trim();
  const same = meanings.filter(({ asked }) => asked.has(text));
  for (const [list, fits] of [[own, ({ label }) => label === exact], [own, ({ names }) => names.includes(text)], [own, ({ id, label }) => same.some(({ names }) => [id, label].some((name) => names.has(plain(name))))], [all, ({ names }) => names.includes(text)], [own, ({ id, label }) => [id, label].some((name) => wordsOf(name).includes(part))]]) {
    const found = list.filter(fits);
    if (found.length) return found.map(({ id }) => id);
  }
  return [];
}
const fieldsOfRecords = (records, wanted) => records.flatMap((record) => fieldsNamed(record.fields, wanted).map((field) => ({ record, field })));
function wrongField(fields, wanted) {
  const labels = Object.values(fields).map((field) => plain(field?.label));
  const names = Object.entries(fields).filter(([id]) => !isApplicability(id)).map(([id, field]) => /^\w{1,60}$/.test(id) || !plain(field?.label) ? id : field.label.trim() + (labels.filter((label) => label === plain(field.label)).length > 1 ? ` (ID ${id})` : ""));
  return `Passli found this record, but ${fieldsNamed(fields, wanted).length > 1 ? "more than one of its fields fits" : "it has no such field"}. Its fields: ${names.join(", ") || "none"}.`;
}
export {
  fieldsNamed,
  fieldsOfRecords,
  isApplicability,
  wrongField
};
