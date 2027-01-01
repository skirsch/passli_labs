// Signs one request to AWS or to S3 storage (AWS Signature Version 4).
import { createHash, createHmac } from "node:crypto";
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const hmac = (key, text) => createHmac("sha256", key).update(text).digest();
const encode = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase());
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const region = /^[a-z]{2,4}(-[a-z]{2,5})?-[a-z]+-\d{1,3}$/;
const signingNames = { email: "ses", "bedrock-runtime": "bedrock", "bedrock-agent": "bedrock", "bedrock-agent-runtime": "bedrock", "s3-control": "s3", "s3-accesspoint": "s3", "s3-accelerate": "s3", pinpoint: "mobiletargeting", marketplace: "aws-marketplace" };
const isStorage = (service) => ["s3", "s3express", "s3-outposts", "s3-object-lambda"].includes(service);
const domain = /\.(amazonaws\.com(\.cn)?|api\.aws)$/;
const needsVersion4A = (host) => /\.(s3-global|endpoint\.events)\.amazonaws\.com$|\.cloudfront-kvs\.global\.api\.aws$/.test(host);
function signingScope(host, saved) {
  if (host.endsWith(".r2.cloudflarestorage.com")) return { region: "auto", service: "s3" };
  const own = host.replace(domain, ""), labels = own.split(".");
  if (own === host) return { region: saved ?? labels.find((label, index) => labels[index - 1] === "s3" && region.test(label)) ?? "us-east-1", service: "s3" };
  const older = /^s3-(.+)$/.exec(labels.at(-1));
  if (older && region.test(older[1])) labels.splice(-1, 1, "s3", older[1]);
  let where;
  if (labels.length > 1 && region.test(labels.at(-1))) where = labels.pop();
  else if (labels.length > 1 && labels.at(-1) !== "s3" && region.test(labels.at(-2))) where = labels.splice(-2, 1)[0];
  else if (labels.length > 1 && labels.at(-1) === "us-gov") {
    labels.pop();
    where = "us-gov-west-1";
  } else if (labels.length > 1 && labels.at(-1) === "global") labels.pop();
  if (labels.length > 1 && labels.at(-1) === "dualstack") labels.pop();
  const name = labels.at(-1).replace(/-fips$/, "").replace(/^s3express-.*/, "s3express"), service = Object.hasOwn(signingNames, name) ? signingNames[name] : name;
  return { region: where ?? (service === "s3" && own !== "s3" ? saved : void 0) ?? (host.endsWith(".cn") ? "cn-northwest-1" : "us-east-1"), service };
}
function signedAddress(url, service) {
  const target = new URL(url), part = (text) => encode(decodeURIComponent(text));
  const path = target.pathname.split("/").map((text) => isStorage(service) ? part(text).replaceAll("%2F", "/") : part(text)).join("/");
  if (path.split("/").some((text) => text === "." || text === "..")) throw Error("Not one address.");
  target.pathname = path;
  target.search = [...target.searchParams].map(([name, value]) => [encode(name), encode(value)]).sort((a, b) => order(a[0], b[0]) || order(a[1], b[1])).map((pair) => pair.join("=")).join("&");
  return target;
}
const dayAndTime = (now) => new Date(now).toISOString().replace(/[-:]|\.\d{3}/g, "");
const listed = (headers) => Object.entries(headers).map(([name, value]) => [name, value.trim().replace(/ +/g, " ")]).sort((a, b) => order(a[0], b[0]));
function signatureOf(request, { secretAccessKey }, { region: region2, service }, at) {
  const parts = [at.slice(0, 8), region2, service, "aws4_request"];
  return hmac(parts.reduce(hmac, "AWS4" + secretAccessKey), ["AWS4-HMAC-SHA256", at, parts.join("/"), sha256(request)].join("\n")).toString("hex");
}
function signRequest({ url, method, headers, body = Buffer.alloc(0), bodyHash = sha256(body) }, keys, { region: region2, service }, now) {
  const { accessKeyId, sessionToken } = keys, at = dayAndTime(now), s3 = isStorage(service), hash = bodyHash;
  const sent = { ...headers, "x-amz-date": at, ...s3 || service === "aoss" ? { "x-amz-content-sha256": hash } : {}, ...sessionToken ? { "x-amz-security-token": sessionToken } : {} };
  const signed = listed({ ...sent, host: url.host }).filter(([name]) => /^(host|date|range|content-type|content-md5|x-amz-.*)$/.test(name)), names = signed.map(([name]) => name).join(";");
  const path = s3 ? url.pathname : url.pathname.replace(/\/{2,}/g, "/").split("/").map(encode).join("/");
  const request = [method, path, url.search.slice(1), ...signed.map((pair) => pair.join(":")), "", names, hash].join("\n");
  return { ...sent, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${[at.slice(0, 8), region2, service, "aws4_request"].join("/")}, SignedHeaders=${names}, Signature=${signatureOf(request, keys, { region: region2, service }, at)}` };
}
function presignedAddress({ url, method, headers = {}, seconds }, keys, { region: region2, service }, now) {
  const at = dayAndTime(now), signed = listed({ ...headers, host: url.host }), names = signed.map(([name]) => name).join(";"), target = new URL(url);
  for (const [name, value] of Object.entries({ Algorithm: "AWS4-HMAC-SHA256", Credential: [keys.accessKeyId, at.slice(0, 8), region2, service, "aws4_request"].join("/"), Date: at, Expires: String(seconds), SignedHeaders: names })) target.searchParams.append("X-Amz-" + name, value);
  const address = signedAddress(target, service);
  address.search += "&X-Amz-Signature=" + signatureOf([method, address.pathname, address.search.slice(1), ...signed.map((pair) => pair.join(":")), "", names, "UNSIGNED-PAYLOAD"].join("\n"), keys, { region: region2, service }, at);
  return address;
}
const secretOfToken = (token) => sha256(token);
function tokenIdAddresses(token, host) {
  const account = /(?:^|\.)([0-9a-f]{32})\.(?:[a-z]+\.)?r2\.cloudflarestorage\.com$/.exec(host)?.[1], api = "https://api.cloudflare.com/client/v4/";
  const user = api + "user/tokens/verify", own = account && api + `accounts/${account}/tokens/verify`;
  return token.startsWith("cfut_") ? [user] : token.startsWith("cfat_") ? [own].filter(Boolean) : [user, own].filter(Boolean);
}
export {
  encode,
  isStorage,
  needsVersion4A,
  presignedAddress,
  secretOfToken,
  signRequest,
  signedAddress,
  signingScope,
  tokenIdAddresses
};
