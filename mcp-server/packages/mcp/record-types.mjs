// The types of personal records, as an AI gets them.
import { flatSchemas } from "../../scripts/fedcm/pii-flat-model.mjs";
import { piiOntology } from "../pii-ontology.mjs";
import { fieldRecordSchemas, formAnswerType, hasPiiTable, piiTableOf } from "../../scripts/fedcm/pii-tables.mjs";
import { piiStoreOf } from "../../scripts/fedcm/pii-stores.mjs";
import { isApplicability } from "../../scripts/fedcm/pii-field-words.mjs";
import { wifiTag, wifiText } from "../wifi-network.mjs";
const letters = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const caption = (id, label) => /^[^a-z]/.test(label ?? "") ? label : /^(vin|iban|mrz)$/.test(id) ? id.toUpperCase() : id.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
const wifiType = Object.freeze({ type: "WifiNetwork", name: wifiTag, table: "secrets", fields: Object.freeze({ name: "Network name", password: "Password", security: "Security", place: "Place" }), value: wifiText({ name: "…", password: "…", security: "WPA2", place: "…" }) });
const recordTypes = Object.freeze([...Object.values({ ...flatSchemas(piiOntology), ...fieldRecordSchemas }).filter(({ id }) => hasPiiTable(id)).map(({ id, name, fields }) => {
  const table = piiStoreOf(piiTableOf({ type: id }));
  return Object.freeze({ type: id, name, ...table ? { table } : {}, ...["Person", "Business", formAnswerType].includes(id) ? { canAdd: false } : {}, fields: Object.freeze(Object.fromEntries(Object.entries(fields).filter(([field]) => !isApplicability(field)).map(([field, { label }]) => [field, caption(field, label)]))) });
}), wifiType]);
const recordTypesNamed = (find = "") => {
  const text = letters(find);
  return find.trim() ? recordTypes.filter(({ type, name }) => text && [type, name].some((own) => letters(own).includes(text))) : recordTypes;
};
export {
  recordTypesNamed
};
