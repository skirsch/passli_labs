// The five tables of personal information.
const piiTables = Object.freeze([{ id: "contact", name: "Contact" }, { id: "ids", name: "IDs" }, { id: "financial", name: "Financial" }, { id: "health", name: "Health" }, { id: "general", name: "General" }].map(Object.freeze));
const isPiiTable = (id) => piiTables.some((table) => table.id === id);
const typeTables = Object.freeze({
  Person: "contact",
  Email: "contact",
  Phone: "contact",
  Address: "contact",
  Passport: "ids",
  DriversLicense: "ids",
  GovernmentID: "ids",
  CreditCard: "financial",
  BankAccount: "financial",
  CryptoAddress: "financial",
  InsurancePolicy: "financial",
  Medication: "health",
  Allergy: "health",
  MedicareCard: "health",
  BlueCrossCard: "health",
  Insurance: "health",
  FamilyInsurance: "health",
  Business: "general",
  Car: "general",
  MembershipCard: "general",
  FamilyMembership: "general",
  Note: "general"
});
const elsewhere = /* @__PURE__ */ new Set(["Secret", "SSHKey"]);
const hasPiiTable = (type) => !elsewhere.has(type);
const formAnswerType = "FormAnswer";
const isFieldRecord = (type) => type === "Other" || type === formAnswerType;
const recordChoosesTable = (type) => isFieldRecord(type) || type === "Custom";
function piiTableOf(record, schemas = {}, nodes = {}) {
  if (!record || !hasPiiTable(record.type)) return null;
  const seen = /* @__PURE__ */ new Set();
  while (record.baseRecordId && Object.hasOwn(nodes, record.baseRecordId) && !seen.has(record.id)) {
    seen.add(record.id);
    record = nodes[record.baseRecordId];
  }
  const table = recordChoosesTable(record.type) ? record.table : Object.hasOwn(typeTables, record.type) ? typeTables[record.type] : schemas[record.type]?.table;
  return isPiiTable(table) ? table : null;
}
const sealedTableKey = "@table";
const tableIsChosen = (type) => hasPiiTable(type) && !Object.hasOwn(typeTables, type);
const maxSealedOtherBytes = 180 * 1024;
const maxOtherValueLength = maxSealedOtherBytes;
const otherValueKinds = Object.freeze(["text", "number", "date", "yes/no", "choice", "table"]);
const otherSchema = Object.freeze({ id: "Other", name: "Other", personPolicy: "multiple", privateOnly: true, suggestedTags: [], fields: {
  fieldName: { type: "text", label: "Field name", required: true, searchable: true, sensitive: false },
  description: { type: "text", label: "Description", required: false, searchable: true, sensitive: false },
  value: { type: "text", label: "Value", required: true, searchable: false, sensitive: false, maxLength: maxOtherValueLength },
  valueKind: { type: "choice", label: "Kind", choices: [...otherValueKinds], required: false, searchable: false, sensitive: false },
  knownField: { type: "text", label: "Known field", required: false, searchable: false, sensitive: false },
  givenAt: { type: "text", label: "Last changed", required: false, searchable: false, sensitive: false },
  changeCount: { type: "number", label: "Change count", required: false, searchable: false, sensitive: false },
  earlierValues: { type: "text", label: "Earlier values", required: false, searchable: false, sensitive: false, maxLength: maxOtherValueLength }
} });
const formAnswerSchema = Object.freeze({ ...otherSchema, id: formAnswerType, name: "Form answers" });
const fieldRecordSchemas = Object.freeze({ Other: otherSchema, [formAnswerType]: formAnswerSchema });
export {
  fieldRecordSchemas,
  formAnswerType,
  hasPiiTable,
  piiTableOf,
  sealedTableKey,
  tableIsChosen
};
