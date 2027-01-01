// What one request with an API key looks like, and whether it may be made.
import { entryService, hostsOfService, s3Hosts, serviceId, serviceValueShown, signsEachRequest } from "../service-keys.mjs";
import { isStorage, needsVersion4A, secretOfToken, signRequest, signedAddress, signingScope, tokenIdAddresses } from "./sign-request.mjs";
import { isIP } from "node:net";
import { createHash, createPrivateKey, sign } from "node:crypto";
import { fileLink } from "./file-link.mjs";
const requestMethods = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"];
const refuse = (message) => {
  throw Object.assign(Error(message), { code: "item_refused" });
};
const withScheme = (value) => /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : "https://" + value;
const urlsIn = (values, name) => values.filter((entry) => serviceId(entry.name) === name).flatMap(({ value }) => {
  try {
    return [new URL(withScheme(value.trim()))];
  } catch {
    return [];
  }
});
const addressesIn = (values, name) => urlsIn(values, name).map((url) => url.hostname);
const storageOf = (values) => urlsIn(values, values.some((item) => serviceId(item.name) === "s3 endpoint") ? "s3 endpoint" : "url");
function hostsOf(name, values) {
  const own = addressesIn(values, "url");
  return own.length ? own : hostsOfService(entryService(name));
}
const signingNames = (service) => service === "aws" ? { id: ["access key id", "key id"], secret: ["secret access key", "api secret"], token: ["session token"] } : { id: ["access key id"], secret: ["secret access key"], token: ["session token"] };
function signingOf(name, values, tokenId) {
  const service = serviceId(entryService(name)), names = signingNames(service), value = (of) => of.map((asked) => values.find((item) => serviceId(item.name) === asked)?.value).find(Boolean), secret = value(names.secret);
  const only = (item) => names.secret.includes(serviceId(item.name)) || secret && names.token.includes(serviceId(item.name)), others = values.filter((item) => !serviceValueShown(item.name) && !only(item) && serviceId(item.name) !== "webhook secret");
  const id = value(names.id), token = service === "cloudflare" && !(id && secret) ? value(["api token"]) ?? (!id && !secret && others.length === 1 ? others[0].value : void 0) : void 0;
  const hosts = [...addressesIn(values, "s3 endpoint").flatMap((host) => [host, "*." + host]), ...Object.hasOwn(s3Hosts, service) ? s3Hosts[service] : [], ...service === "aws" || secret && !others.length ? hostsOf(name, values) : []];
  return { only, hosts, token, keys: token ? { accessKeyId: tokenId, secretAccessKey: secretOfToken(token) } : { accessKeyId: id, secretAccessKey: secret, sessionToken: secret && value(names.token) } };
}
const allowed = (hosts, host) => hosts.some((item) => item.startsWith("*.") ? host.endsWith(item.slice(1)) : host === item);
function appleToken(values, now, seconds) {
  const value = (name) => values.find((entry) => serviceId(entry.name) === name)?.value, [issuer, keyId, pem] = ["issuer id", "key id", "private key"].map(value);
  if (!issuer || !keyId || !pem) refuse("This entry needs Issuer ID, Key ID and Private key.");
  const part = (item) => Buffer.from(JSON.stringify(item)).toString("base64url"), at = Math.floor(now / 1e3), text = part({ alg: "ES256", kid: keyId, typ: "JWT" }) + "." + part({ iss: issuer, iat: at, exp: at + seconds, aud: "appstoreconnect-v1" });
  try {
    return text + "." + sign("sha256", Buffer.from(text), { key: createPrivateKey(pem), dsaEncoding: "ieee-p1363" }).toString("base64url");
  } catch {
    refuse("The private key of this entry could not be used.");
  }
}
const isJson = (text) => {
  try {
    return typeof JSON.parse(text) === "object";
  } catch {
    return false;
  }
};
const placeholder = /\{\{([^{}]{1,60})\}\}/g;
const keyHeaders = /* @__PURE__ */ new Set(["authorization", "api-key", "apikey", "x-api-key", "x-apikey", "x-api-token", "x-api-secret", "x-auth-key", "x-auth-token", "x-access-token", "x-goog-api-key", "private-token", "dd-api-key", "dd-application-key", "xi-api-key", "x-figma-token", "x-shopify-access-token", "x-postmark-server-token", "x-subscription-token", "ocp-apim-subscription-key"]);
const forKey = (name) => keyHeaders.has(name.toLowerCase());
const usual = { anthropic: { "x-api-key": "{{API key}}" }, didit: { "x-api-key": "{{API key}}" }, twilio: { Authorization: "Basic {{Account ID}}:{{API token}}" } };
const notTheirs = /^(host|connection|content-length|transfer-encoding|te|trailer|upgrade|expect|range|if-range|accept-encoding|proxy-.*|:.*)$/i;
function prepareRequest(entry, { url, method = "GET", headers = {}, body, sign: asSigned, link, bodyOnly = false }, now = Date.now(), { appleSeconds = 600 } = {}) {
  const { name, values, tokenId } = entry, service = serviceId(entryService(name)), names = values.map((item) => item.name).join(", "), secrets = values.filter((item) => !serviceValueShown(item.name)), signing = signingOf(name, values, tokenId), has = (asked) => values.some((item) => serviceId(item.name) === serviceId(asked));
  const valueOf = (asked) => values.find((item) => item.name === asked) ?? values.find((item) => serviceId(item.name) === serviceId(asked)) ?? refuse(`This entry has no "${asked}". It has: ${names}.`);
  const plain = (text, encode, known = () => true) => text.replace(placeholder, (whole, asked) => {
    if (!known(asked)) return whole;
    const item = valueOf(asked);
    if (!serviceValueShown(item.name)) refuse(`"${item.name}" is a key, so it can stand only in a header that is made for one, such as Authorization.`);
    return encode(item.value);
  });
  if (signsEachRequest(name)) refuse(`${entryService(name)} wants each request signed in its own way, which Passli cannot do yet. An AI cannot use this key.`);
  const start = (asked) => {
    const saved = withScheme(valueOf(asked).value.trim());
    return (service === "cloudflare" && serviceId(asked) === "s3 endpoint" && URL.canParse(saved) ? "https://" + new URL(saved).hostname : saved).replace(/\/+$/, "");
  };
  let target;
  try {
    target = new URL(plain(url.replace(/^\{\{(url|s3 endpoint)\}\}/i, (_, asked) => start(asked)), encodeURIComponent));
  } catch (error) {
    if (error.code === "item_refused") throw error;
    refuse("This is not a web address.");
  }
  const hosts = [.../* @__PURE__ */ new Set([...hostsOf(name, values), ...signing.hosts])];
  if (!hosts.length) refuse(`Passli does not know where the key of "${name}" may be sent. Ask the user to edit this entry on the API keys page in Passli and add the service's address under the name URL, or that of its storage under S3 endpoint. You cannot do that for them.`);
  if (target.protocol !== "https:" || target.port || target.username || target.password || isIP(target.hostname.replace(/^\[|\]$/g, "")) || !allowed(hosts, target.hostname)) refuse(`This key goes only to https://${hosts.join(" or https://")}, on the usual port.`);
  target.hash = "";
  const sent = {}, hidden = new Set(secrets.map((item) => item.value)), carried = /* @__PURE__ */ new Set();
  let used = false;
  const contentOf = (file) => {
    if (body === void 0) return;
    if (["GET", "HEAD"].includes(method)) refuse(method + " takes no body.");
    if (typeof body !== "string") return body;
    const json = file ? isJson(body) : /^\s*(\[|\{(?!\{))/.test(body), bytes = Buffer.from(file ? body : plain(body, (value) => json ? JSON.stringify(value).slice(1, -1) : value, has));
    return { bytes, length: bytes.length, type: json ? "application/json" : file ? "text/plain; charset=utf-8" : "application/x-www-form-urlencoded", sha256: createHash("sha256").update(bytes).digest("hex"), md5: createHash("md5").update(bytes).digest("base64") };
  };
  const describe = (content2) => {
    if (content2) {
      sent["content-type"] ??= content2.type;
      sent["content-length"] = String(content2.length);
    } else if (method !== "GET" && method !== "HEAD") sent["content-length"] = "0";
  };
  if (link && entry.permission) refuse("This key is limited to certain calls, so Passli makes no link with it.");
  if (allowed(signing.hosts, target.hostname) && !(service === "cloudflare" && allowed(hostsOfService(service), target.hostname))) return signedRequest();
  if (bodyOnly) return contentOf(false);
  if (link) refuse(`Links are only for files in S3 storage. ${target.hostname} is not storage of this entry.`);
  if (asSigned !== void 0) refuse("Only requests to AWS and S3 storage are signed. Leave sign out.");
  const pairOf = (id, value) => Buffer.from(id + ":" + value).toString("base64"), carry = (value) => {
    carried.add(value);
    for (const item of values) if (serviceValueShown(item.name)) carried.add(pairOf(item.value, value));
  };
  for (const item of values) if (serviceValueShown(item.name)) for (const { value } of secrets) hidden.add(pairOf(item.value, value));
  const own = Object.hasOwn(usual, service) ? usual[service] : null, namesKey = (text) => [...text.matchAll(placeholder)].some(([, asked]) => has(asked) && !serviceValueShown(asked));
  if (own && !Object.values(headers).some(namesKey) && Object.values(own).every((text) => [...text.matchAll(placeholder)].every(([, asked]) => has(asked)))) {
    if (Object.keys(headers).some((header) => Object.keys(own).some((key) => key.toLowerCase() === header.toLowerCase()))) refuse("Leave the header for the key out: Passli adds it.");
    headers = { ...headers, ...own };
  }
  for (const [header, given] of Object.entries(headers)) {
    if (!/^[A-Za-z0-9-]{1,100}$/.test(header) || notTheirs.test(header)) refuse(`The header "${header}" cannot be set here.`);
    let text = given.replace(placeholder, (_, asked) => {
      const item = valueOf(asked);
      if (serviceValueShown(item.name)) return item.value;
      if (signing.only(item)) refuse(`"${item.name}" is never sent: it only signs requests to ${signing.hosts.join(" or ") || "the S3 endpoint, which this entry does not have"}.`);
      if (!forKey(header)) refuse(`"${item.name}" is a key, so it can stand only in a header that is made for one, such as Authorization.`);
      used = true;
      carry(item.value);
      return item.value;
    });
    if (/^authorization$/i.test(header) && text !== given && /^basic /i.test(text)) {
      const pair = Buffer.from(text.slice(6).trim()).toString("base64");
      hidden.add(pair);
      carried.add(pair);
      text = "Basic " + pair;
    }
    if (/[^\t\x20-\x7e]/.test(text)) refuse(`The header "${header}" has characters that cannot be sent.`);
    sent[header.toLowerCase()] = text;
  }
  if (!used) {
    if (sent.authorization !== void 0) refuse(`Leave Authorization out, or name the key in it, such as "Bearer {{API token}}". This entry has: ${names}.`);
    let token;
    if (["app store connect api", "app store connect"].includes(service)) token = appleToken(values, now, appleSeconds);
    else {
      const keys = secrets.filter((item) => serviceId(item.name) !== "webhook secret" && !signing.only(item));
      if (keys.length !== 1) refuse(`Say which key goes where with headers, such as {"Authorization":"Bearer {{API token}}"}. This entry has: ${names}.`);
      token = keys[0].value;
    }
    if (/[^\x21-\x7e]/.test(token)) refuse("This key cannot be sent as a bearer token.");
    hidden.add(token);
    carry(token);
    sent.authorization = "Bearer " + token;
  }
  const content = contentOf(false);
  describe(content);
  sent["accept-encoding"] = "identity";
  sent["user-agent"] ??= "passli-connector";
  sent.accept ??= "application/json, */*;q=0.5";
  return { request: { url: target, method, headers: sent, body: content?.bytes }, hidden: [...hidden], carried: [...carried] };
  function signedRequest() {
    if (asSigned !== void 0 && !/^[a-z0-9-]{1,40}\/[a-z0-9-]{1,40}$/.test(asSigned)) refuse("Write sign as region/service, such as eu-west-1/s3.");
    if (needsVersion4A(target.hostname)) refuse(`${target.hostname} wants Signature Version 4A, which Passli cannot do yet. Use an address with one region.`);
    const asked = asSigned?.split("/"), scope = asked ? { region: asked[0], service: asked[1] } : signingScope(target.hostname, values.find((item) => serviceId(item.name) === "region")?.value.trim().toLowerCase()), s3 = isStorage(scope.service), { keys, token } = signing;
    if (bodyOnly) return contentOf(s3);
    if (!keys.secretAccessKey || !keys.accessKeyId && !token) refuse(`Passli signs requests to ${target.hostname}. For that the entry needs Access Key ID and Secret Access Key. It has: ${names}. Only the user can add them, on the API keys page in Passli.`);
    hidden.add(keys.secretAccessKey);
    if (!keys.accessKeyId) return { tokenIds: tokenIdAddresses(token, target.hostname), token, hidden: [...hidden] };
    if (/[^\x21-\x7e]/.test(keys.accessKeyId + keys.secretAccessKey + (keys.sessionToken ?? ""))) refuse("These keys have characters that cannot be used.");
    if (link) return { file: fileLink({ target, saved: storageOf(values), asked: { ...link, url }, keys, scope, now }, refuse) };
    for (const [header, given] of Object.entries(headers)) {
      const small = header.toLowerCase();
      if (["authorization", "x-amz-date", "x-amz-content-sha256", "x-amz-security-token"].includes(small)) refuse(`Leave ${header} out: Passli signs this request.`);
      if (!/^[A-Za-z0-9-]{1,100}$/.test(header) || notTheirs.test(header) && small !== "range") refuse(`The header "${header}" cannot be set here.`);
      sent[small] = plain(given, (value) => value, has);
      if (/[^\t\x20-\x7e]/.test(sent[small])) refuse(`The header "${header}" has characters that cannot be sent.`);
    }
    const content2 = contentOf(s3);
    describe(content2);
    if (content2 && s3 && !Object.keys(sent).some((header) => header === "content-md5" || header.startsWith("x-amz-checksum-"))) sent["content-md5"] = content2.md5;
    sent["accept-encoding"] = "identity";
    sent["user-agent"] ??= "passli-connector";
    sent.accept ??= "*/*";
    let address;
    try {
      address = signedAddress(target, scope.service);
    } catch {
      refuse("This address cannot be signed: a % stands wrong (write it as %25), or a name has . or .. as a part.");
    }
    return { request: { url: address, method, headers: signRequest({ url: address, method, headers: sent, bodyHash: content2?.sha256 }, keys, scope, now), body: content2?.bytes }, hidden: [...hidden], carried: keys.sessionToken ? [keys.sessionToken] : [], signed: true };
  }
}
const bodyOf = (entry, asked) => prepareRequest(entry, { ...asked, bodyOnly: true });
export {
  bodyOf,
  prepareRequest,
  refuse,
  requestMethods
};
