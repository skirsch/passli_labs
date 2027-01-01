// The services that Passli knows by name, and where their keys may go.
const serviceKeyLimits = Object.freeze({ name: 60, value: 4096, values: 20, description: 240 });
const serviceId = (name) => String(name).trim().toLowerCase();
const entryService = (name) => String(name).split(": ")[0].trim();
const shown = /* @__PURE__ */ new Set(["account id", "key id", "issuer id", "client id", "url", "model", "access key id", "s3 endpoint", "region"]);
const serviceValueShown = (name) => shown.has(serviceId(name));
export {
  entryService,
  serviceId,
  serviceKeyLimits,
  serviceValueShown
};
