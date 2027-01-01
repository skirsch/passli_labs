// Sends one request to an outside service, and keeps the key out of the answer.
import { BlockList, isIP } from "node:net";
import { prepareRequest, refuse, requestMethods } from "./key-request.mjs";
import { request as httpsRequest } from "node:https";
import { lookup as systemLookup } from "node:dns";
const maxRead = 5e6;
const maxShown = 1e5;
const timeoutMs = 6e4;
const closed = new BlockList();
const open6 = new BlockList();
for (const [address, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["168.63.129.16", 32], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]]) closed.addSubnet(address, bits, "ipv4");
for (const [address, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) closed.addSubnet(address, bits, "ipv6");
open6.addSubnet("2000::", 3, "ipv6");
const isPublicAddress = (address) => {
  const family = isIP(address);
  return family === 4 ? !closed.check(address, "ipv4") : family === 6 && open6.check(address, "ipv6") && !closed.check(address, "ipv6");
};
const publicLookup = (host, options, done) => systemLookup(host, { ...options, all: true }, (error, found) => {
  if (!error && (!found.length || found.some(({ address }) => !isPublicAddress(address)))) error = Object.assign(Error("Not a public address."), { code: "NOT_PUBLIC" });
  if (error) return done(error);
  return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
});
function sendHttps({ url, method, headers, body, maxBytes = maxRead, signal = AbortSignal.timeout(timeoutMs) }) {
  const number = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(number) && !isPublicAddress(number)) return Promise.reject(Object.assign(Error("Not a public address."), { code: "NOT_PUBLIC" }));
  return new Promise((resolve, reject) => {
    const request = httpsRequest(url, { method, headers, agent: false, lookup: publicLookup, signal }, (response) => {
      const parts = [];
      let size = 0;
      response.on("data", (part) => {
        size += part.length;
        if (size > maxBytes) {
          reject(Object.assign(Error("Too long."), { code: "TOO_LONG" }));
          request.destroy();
        } else parts.push(part);
      });
      response.on("error", reject);
      response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(parts) }));
    });
    request.on("error", reject);
    request.on("close", () => reject(Error("Closed.")));
    request.end(body);
  });
}
const shownHeaders = /^(content-type|location|link|etag|last-modified|retry-after|(x-)?ratelimit.*|x-request-id|content-length|content-range|x-amz-bucket-region|x-amz-version-id)$/;
function idOfToken({ status, body }) {
  try {
    const id = status === 200 && JSON.parse(String(body)).result?.id;
    return /^[0-9a-f]{32}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
const noTokenId = () => refuse("Cloudflare did not confirm this API token, so Passli could not work out its S3 keys. Nothing was sent to the storage. If it goes on, ask the user to check the token at Cloudflare, or to add its Access Key ID and Secret Access Key on the API keys page in Passli.");
async function tokenId({ tokenIds, token }, send) {
  for (const address of tokenIds) try {
    const id = idOfToken(await send({ url: new URL(address), method: "GET", headers: { authorization: "Bearer " + token, accept: "application/json", "accept-encoding": "identity", "user-agent": "passli-connector" } }));
    if (id) return id;
  } catch {
  }
  noTokenId();
}
const withoutKeys = (text, hidden) => masked(text, hidden).text;
function masked(text, hidden, most = Infinity) {
  const forms = hidden.flatMap((value) => [value, JSON.stringify(value).slice(1, -1), JSON.stringify(value).slice(1, -1).replaceAll("/", "\\/"), value.replaceAll("&", "&amp;"), encodeURIComponent(value), encodeURIComponent(value).replace(/%../g, (code) => code.toLowerCase()), Buffer.from(value).toString("base64"), Buffer.from(value).toString("base64url")]).filter((value) => value.length > 3);
  const found = new Uint8Array(text.length), note = "[key kept in Passli]";
  let any = false;
  for (const form of new Set(forms)) if (form) for (let at = text.indexOf(form); at >= 0; at = text.indexOf(form, at + form.length)) {
    found.fill(1, at, at + form.length);
    any = true;
  }
  if (!any) return { text: text.length > most ? text.slice(0, most) : text, length: text.length };
  const parts = [];
  let length = 0;
  for (let at = 0; at < text.length; ) {
    const key = found[at], next = found.indexOf(key ? 0 : 1, at), end = next < 0 ? text.length : next, size = key ? note.length : end - at;
    if (length < most) parts.push(key ? note : text.slice(at, Math.min(end, at + most - length)));
    length += size;
    at = end;
  }
  const made = parts.join("");
  return { text: made.length > most ? made.slice(0, most) : made, length };
}
async function prepared(entry, asked, send, now) {
  const first = prepareRequest(entry, asked, now());
  return first.tokenIds ? prepareRequest({ ...entry, tokenId: await tokenId(first, send) }, asked, now()) : first;
}
async function linkWithKey(entry, { url, sign, ...link }, { send = sendHttps, before = () => {
}, now = Date.now } = {}) {
  const { file } = await prepared(entry, { url, sign, link }, send, now);
  before();
  return file;
}
async function requestWithKey(entry, asked, { send = sendHttps, before = () => {
}, now = Date.now } = {}) {
  const { request, hidden } = await prepared(entry, asked, send, now);
  before();
  return answerWithoutKeys(request, hidden, send);
}
async function answerWithoutKeys(request, hidden, send = sendHttps) {
  let answer;
  try {
    answer = await send(request);
  } catch (error) {
    const host = request.url.hostname;
    if (error.code === "NOT_PUBLIC") refuse(`${host} is not on the public internet, so the connector cannot reach it.`);
    if (["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"].includes(error.code)) refuse(`${host} could not be reached. Nothing was sent.`);
    if (error.code === "TOO_LONG") refuse(`The answer of ${host} is longer than 5 MB. The request was carried out. Ask for less at a time.`);
    refuse(`${host} gave no complete answer. The request may or may not have been carried out: check before you repeat it.`);
  }
  const shown = Object.fromEntries(Object.entries(answer.headers).filter(([name]) => shownHeaders.test(name)).map(([name, value]) => [name, withoutKeys(String(value), hidden)])), result = { status: answer.status, headers: shown };
  if (!answer.body.length) return result;
  let text = null;
  if (!answer.headers["content-encoding"] || answer.headers["content-encoding"] === "identity") try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(answer.body);
  } catch {
  }
  if (text?.includes("\0")) text = null;
  if (text === null) return { ...result, note: `The answer is not text (${answer.body.length} bytes), so it is not shown. A file in S3 or R2 storage can be fetched with passli_file_link.` };
  const shownText = masked(text, hidden, maxShown);
  return shownText.length > maxShown ? { ...result, body: shownText.text, note: `Only the first ${maxShown} of ${shownText.length} characters. Ask for less at a time.` } : { ...result, body: shownText.text };
}
export {
  isPublicAddress,
  linkWithKey,
  noTokenId,
  prepareRequest,
  requestMethods,
  requestWithKey,
  sendHttps,
  withoutKeys
};
