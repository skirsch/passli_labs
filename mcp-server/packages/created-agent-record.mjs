// The signed record of an AI that another one made.
function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().filter((k) => value[k] !== void 0).map((k) => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  return JSON.stringify(value);
}
const createdRecordMessage = (record) => canonical({ domain: "passli:created-agent:v1", record });
export {
  createdRecordMessage
};
