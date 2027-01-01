// The rules for personal records.
const tagDisplayName = (value) => String(value).normalize("NFC").trim().replace(/\s+/gu, " ");
function withoutRecordLabel(data) {
  const { label, ...fields } = data || {};
  return fields;
}
const privateTypes = /* @__PURE__ */ new Set(["Person", "CreditCard", "BankAccount", "Passport", "DriversLicense", "GovernmentID", "Medication", "Allergy", "MedicareCard", "BlueCrossCard", "Insurance", "FamilyInsurance", "InsurancePolicy"]);
const multipleTypes = /* @__PURE__ */ new Set(["Email", "Phone", "Address", "BankAccount", "FamilyInsurance", "InsurancePolicy", "FamilyMembership", "Business", "Car", "CryptoAddress", "SSHKey", "Custom"]);
const optionalSystemFields = { CreditCard: ["securityCode"], Person: ["birthDate", "birthPlace", "hairColor", "eyeColor", "knownTravelerNumber", "passliId", "passliIdApplicability"], Business: ["website"], Medication: ["reason", "notes"], Allergy: ["notes"], MembershipCard: ["notes"], FamilyMembership: ["notes"], MedicareCard: ["notes"], BlueCrossCard: ["notes"], InsurancePolicy: ["policyKind", "policyNumber", "insured", "claimsPhone", "startDate", "endDate", "notes"], CryptoAddress: ["notes"], Note: ["title"], Passport: ["mrz", "birthDateMrz", "expirationDateMrz"] };
function systemRequirements(schema) {
  if (!["SSHKey", "Person", "Email", "Phone", "Business", "Car", "Medication", "Allergy", "MembershipCard", "FamilyMembership", "MedicareCard", "BlueCrossCard", "Insurance", "FamilyInsurance", "InsurancePolicy", "Address", "CreditCard", "CryptoAddress", "BankAccount", "DriversLicense", "Passport", "Custom", "GovernmentID", "Note"].includes(schema.id)) return;
  for (const [key, field] of Object.entries(schema.fields)) field.required = !(optionalSystemFields[schema.id] || []).includes(key);
  const conditional = (key, label, exception) => {
    if (!schema.fields[key]) return;
    const control = key + "Applicability";
    schema.fields[control] = { type: "choice", label, choices: ["Provided / applicable", exception], defaultValue: "Provided / applicable", searchable: false, required: false };
    schema.fields[key] = { ...schema.fields[key], required: true, optionalWhen: { field: control, equals: exception } };
  };
  if (schema.id === "Person") {
    delete schema.fields.passliId.optionalWhen;
    schema.fields.passliIdApplicability = { type: "choice", label: "Passli account (legacy)", choices: ["Provided / applicable", "No Passli account"], searchable: false, required: false };
  }
  if (schema.id === "Business") conditional("registrationNumber", "Business registration", "Not registered");
  if (schema.id === "Car") conditional("licensePlate", "Vehicle registration", "Not registered");
  if (schema.id === "CryptoAddress") conditional("memoOrTag", "Destination memo / tag requirement", "Not required by destination");
  if (schema.id === "Medication") {
    conditional("prescriber", "Prescription status", "Nonprescription");
    conditional("startDate", "Medication start date", "Unknown");
    conditional("endDate", "Medication end date", "Ongoing");
  }
  if (schema.id === "Allergy") conditional("reaction", "Allergic reaction", "Unknown");
  if (["MembershipCard", "FamilyMembership"].includes(schema.id)) for (const key of ["membershipType", "issueDate", "expirationDate"]) conditional(key, schema.fields[key].label + " availability", "Not provided by issuer");
  if (schema.id === "MedicareCard") for (const key of ["partAStartDate", "partBStartDate"]) conditional(key, schema.fields[key].label + " applicability", "Not covered");
  if (schema.id === "BlueCrossCard") for (const key of ["groupNumber", "rxBin", "rxPcn", "rxGroup"]) conditional(key, schema.fields[key].label + " applicability", "Not provided by plan");
  if (["Insurance", "FamilyInsurance"].includes(schema.id)) conditional("groupNumber", "Policy type", "Individual policy");
  if (["DriversLicense", "GovernmentID"].includes(schema.id)) conditional("expirationDate", "Document expiration", "Non-expiring");
  if (schema.id === "BankAccount") {
    schema.fields.bankingSystem = { type: "choice", label: "Bank account format", choices: ["Domestic account", "IBAN account"], required: true, searchable: true };
    for (const key of ["accountNumber", "routingNumber", "iban"]) schema.fields[key] = { ...schema.fields[key], required: false, requiredWhen: { field: "bankingSystem", equals: key === "iban" ? "IBAN account" : "Domestic account" } };
  }
}
function piiFieldsForData(schema, data = {}) {
  return { ...schema, fields: Object.fromEntries(Object.entries(schema.fields).map(([key, field]) => [key, { ...field, required: field.optionalWhen ? data[field.optionalWhen.field] !== field.optionalWhen.equals : field.requiredWhen ? data[field.requiredWhen.field] === field.requiredWhen.equals : !!field.required }])) };
}
const hidden = /password|passphrase|pin$|secret|recovery|cardnumber|securitycode|accountnumber|routingnumber|iban|memberid|membernumber|groupnumber|medicarenumber|passportnumber|licensenumber|governmentid|idnumber|knowntravelernumber|tsanumber|mrz|registrationnumber|vin|ssn|cvv/i;
const hiddenField = (key, field) => [key, field?.apiName, field?.label].filter(Boolean).some((name) => hidden.test(String(name).replace(/[\s_-]+/g, "")));
function flatSchemas(definitions) {
  const result = {};
  for (const [type, definition] of Object.entries(definitions)) {
    const fields = {};
    for (const [key, raw] of Object.entries(definition.fields || {})) {
      if (type === "CryptoAddress" && key === "walletName" || ["associatedWith", "recordType", "label"].includes(key) || type === "Person" && ["email", "homePhone", "officePhone", "cellPhone", "address"].includes(key)) continue;
      const f = typeof raw === "string" ? { type: raw } : raw;
      const { apiAliases, ...field } = f;
      fields[key] = { ...field, label: field.label || key.replace(/([a-z])([A-Z])/g, "$1 $2"), sensitive: f.sensitive === true || hiddenField(key, field), searchable: f.searchable !== false && !hiddenField(key, field) && f.sensitive !== true && f.type !== "password" };
    }
    result[type] = { id: type, name: definition.name || { Insurance: "Health insurance", InsurancePolicy: "Insurance policy", Business: "Business record", Car: "Vehicle record" }[type] || type.replace(/([a-z])([A-Z])/g, "$1 $2"), fields, personPolicy: definition.personPolicy || (multipleTypes.has(type) ? "multiple" : "single"), privateOnly: privateTypes.has(type) || definition.privateOnly === true || Object.values(fields).some((f) => f.sensitive && type.startsWith("custom:")), ...definition.table ? { table: definition.table } : {}, suggestedTags: definition.suggestedTags || ({ Email: ["Work", "Personal"], Phone: ["Home", "Mobile"], MedicareCard: ["Insurance", "Health", "Medicare"], BlueCrossCard: ["Insurance", "Health"], Medication: ["Health"], Allergy: ["Health"] }[type] || []) };
  }
  if (result.Person) Object.assign(result.Person.fields, { hairColor: { type: "text", label: "Hair color", searchable: true }, eyeColor: { type: "text", label: "Eye color", searchable: true }, passliId: { type: "text", label: "Passli ID", searchable: true }, knownTravelerNumber: { type: "text", label: "TSA / Known Traveler Number", sensitive: true, searchable: false } });
  result.GovernmentID ||= { id: "GovernmentID", name: "Government ID", personPolicy: "single", privateOnly: true, suggestedTags: [], fields: { holderName: { type: "text", label: "Holder name", searchable: true }, idNumber: { type: "text", label: "ID number", sensitive: true, searchable: false }, issuer: { type: "text", label: "Issuer", searchable: true }, expirationDate: { type: "date", label: "Expiration date", searchable: true } } };
  result.Note ||= { id: "Note", name: "Note", personPolicy: "multiple", privateOnly: false, suggestedTags: [], fields: { title: { type: "text", label: "Title", searchable: true }, text: { type: "text", label: "Text", searchable: true } } };
  if (result.Passport) Object.assign(result.Passport.fields, { dateOfBirth: { type: "date", label: "Birth date", searchable: true }, issueDate: { type: "date", label: "Issue date", searchable: true } });
  for (const [id, from, name] of [["FamilyInsurance", "Insurance", "Household / family insurance"], ["FamilyMembership", "MembershipCard", "Family membership"]]) if (result[from]) result[id] = { ...result[from], id, name, personPolicy: "multiple", fields: { ...result[from].fields } };
  for (const schema of Object.values(result)) {
    schema.suggestedTags = schema.suggestedTags.map(tagDisplayName);
    systemRequirements(schema);
  }
  return result;
}
const payloadAad = (owner, record) => JSON.stringify(["passli:pii-content:v2", owner, record.id, record.type, record.contentVersion]);
function validatePiiData(data, schema, { partial = false } = {}) {
  if (!data || typeof data !== "object" || Array.isArray(data) || !schema?.fields) throw Error("Invalid record contents.");
  schema = piiFieldsForData(schema, data);
  for (const [key, value] of Object.entries(data)) {
    const f = schema.fields[key];
    if (!Object.hasOwn(schema.fields, key) || !f || ["__proto__", "constructor", "prototype"].includes(key)) throw Error("Unknown record field: " + key);
    if (!["string", "number", "boolean"].includes(typeof value) || typeof value === "string" && value.length > (f.maxLength || 65536) || f.type === "number" && (typeof value !== "number" || !Number.isFinite(value)) || f.type === "boolean" && typeof value !== "boolean" || !["number", "boolean"].includes(f.type) && typeof value !== "string") throw Error("Invalid " + (f.label || key) + ".");
    if (value === "") continue;
    if (f.type === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) throw Error("Enter " + (f.label || key) + " as YYYY-MM-DD.");
    if (f.type === "month" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw Error("Enter " + (f.label || key) + " as YYYY-MM.");
    if (f.type === "choice" && !f.allowOther && !f.choices?.includes(value)) throw Error("Choose a declared " + (f.label || key) + ".");
  }
  if (!partial) {
    for (const [key, f] of Object.entries(schema.fields)) if (f.required && (data[key] === void 0 || typeof data[key] === "string" && !data[key].trim())) throw Error("Enter " + (f.label || key) + ".");
  }
}
export {
  flatSchemas,
  payloadAad,
  validatePiiData,
  withoutRecordLabel
};
