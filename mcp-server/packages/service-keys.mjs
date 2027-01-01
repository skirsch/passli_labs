// The services that Passli knows by name, and where their keys may go.
const serviceHosts = Object.freeze({ anthropic: ["api.anthropic.com"], aws: ["*.amazonaws.com", "*.amazonaws.com.cn", "*.api.aws"], "app store connect api": ["api.appstoreconnect.apple.com"], "app store connect": ["api.appstoreconnect.apple.com"], cloudflare: ["api.cloudflare.com"], didit: ["verification.didit.me"], github: ["api.github.com", "uploads.github.com"], openai: ["api.openai.com"], openrouter: ["openrouter.ai"], stripe: ["api.stripe.com", "files.stripe.com"], twilio: ["*.twilio.com"] });
const hostsOfService = (service) => Object.hasOwn(serviceHosts, serviceId(service)) ? serviceHosts[serviceId(service)] : [];
const signsEachRequest = (name) => serviceId(entryService(name)) === "livekit";
const s3Hosts = Object.freeze({ cloudflare: ["*.r2.cloudflarestorage.com"] });
const serviceKeyLimits = Object.freeze({ name: 60, value: 4096, values: 20, description: 240 });
const serviceId = (name) => String(name).trim().toLowerCase();
const entryService = (name) => String(name).split(": ")[0].trim();
const shown = /* @__PURE__ */ new Set(["account id", "key id", "issuer id", "client id", "url", "model", "access key id", "s3 endpoint", "region"]);
const serviceValueShown = (name) => shown.has(serviceId(name));
export {
  entryService,
  hostsOfService,
  s3Hosts,
  serviceId,
  serviceKeyLimits,
  serviceValueShown,
  signsEachRequest
};
