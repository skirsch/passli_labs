// Tests of service-request.mjs.
import { default as test } from "node:test";
import { default as assert } from "node:assert/strict";
import { isPublicAddress, prepareRequest, requestWithKey, sendHttps, withoutKeys } from "./service-request.mjs";
import { generateKeyPairSync, verify } from "node:crypto";
const key = "sk-made-up-1234567890";
const entry = (name, values) => ({ name, values: Object.entries(values).map(([name2, value]) => ({ name: name2, value })) });
const cloudflare = entry("Cloudflare: setup", { "Account ID": "acc 1", "API token": key });
const twilio = entry("Twilio", { "Account ID": "AC1", "API token": key });
const answer = (body, headers = {}, status = 200) => {
  const seen = [];
  return { seen, send: async (request) => {
    seen.push(request);
    return { status, headers: { "content-type": "application/json", ...headers }, body: Buffer.from(body) };
  } };
};
const no = (entry2, asked, message) => assert.throws(() => prepareRequest(entry2, asked), (error) => {
  assert.equal(error.code, "item_refused");
  assert.ok(!error.message.includes(key));
  assert.match(error.message, message);
  return true;
});
test("the key goes as a bearer token, and identifiers can stand in the address and the body", () => {
  const { request } = prepareRequest(cloudflare, { url: "https://api.cloudflare.com/client/v4/accounts/{{Account ID}}/x?a=1#z", method: "POST", body: '{"account":"{{account id}}"}' });
  assert.equal(request.url.href, "https://api.cloudflare.com/client/v4/accounts/acc%201/x?a=1");
  assert.equal(request.headers.authorization, "Bearer " + key);
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(String(request.body), '{"account":"acc 1"}');
  assert.equal(prepareRequest(entry("Anthropic", { "API key": key }), { url: "https://api.anthropic.com/v1/models", headers: { "x-api-key": "{{API key}}", "anthropic-version": "2023-06-01" } }).request.headers.authorization, void 0);
  const basic = prepareRequest(twilio, { url: "https://api.twilio.com/x", headers: { Authorization: "Basic {{Account ID}}:{{API token}}" } });
  assert.equal(Buffer.from(basic.request.headers.authorization.slice(6), "base64").toString(), "AC1:" + key);
});
test("a key goes only to its own service", () => {
  for (const url of ["https://evil.example/", "https://api.cloudflare.com.evil.example/", "https://evil.example/#api.cloudflare.com", "https://api.cloudflare.com@evil.example/", "https://evilapi.cloudflare.com/", "https://user:x@api.cloudflare.com/", "https://api.cloudflare.com:8443/", "http://api.cloudflare.com/", "https://api.cloudflare.com./", "https://1.2.3.4/", "https://[::1]/"]) no(cloudflare, { url }, /goes only to https:\/\/api\.cloudflare\.com/);
  no(entry("Twilio", { "API token": key }), { url: "https://twilio.com.evil.example/" }, /goes only/);
  no(entry("Twilio", { "API token": key }), { url: "https://eviltwilio.com/" }, /goes only/);
  no(entry("Rare service", { "API key": key }), { url: "https://api.rare.example/" }, /Ask the user to edit this entry/);
  const own = entry("GitHub: work", { URL: "https://github.work.example/api/v3", "API token": key });
  assert.ok(prepareRequest(own, { url: "https://github.work.example/api/v3/user" }));
  no(own, { url: "https://api.github.com/user" }, /goes only to https:\/\/github\.work\.example/);
  assert.ok(prepareRequest(entry("Rare", { URL: "api.rare.example", "API key": key }), { url: "https://api.rare.example/" }));
});
test("a key cannot stand where a service would keep it, and a range cannot cut it out of an answer", () => {
  const url = "https://api.cloudflare.com/";
  no(cloudflare, { url: url + "?k={{API token}}" }, /only in a header/);
  no(cloudflare, { url, method: "POST", body: "{{API token}}" }, /only in a header/);
  for (const header of ["User-Agent", "X-Note", "x-amz-meta-key", "X-Object-Meta-Token", "Idempotency-Key", "X-Author"]) no(cloudflare, { url, headers: { [header]: "{{API token}}" } }, /only in a header/);
  for (const header of ["Host", "Range", "Accept-Encoding", "Content-Length", "Transfer-Encoding", "Proxy-Authorization", "a b"]) no(cloudflare, { url, headers: { [header]: "x" } }, /cannot be set/);
  no(cloudflare, { url, headers: { "X-Token": "a\r\nb" } }, /characters/);
  no(cloudflare, { url, headers: { "X-Token": "{{Nothing}}" } }, /It has: Account ID, API token/);
  no(cloudflare, { url, headers: { Authorization: "Bearer mine" } }, /Leave Authorization out/);
  no(cloudflare, { url, body: "x" }, /no body/);
  no(entry("Rare", { URL: "rare.example", "API key": key, "API secret": "x" }), { url: "https://rare.example/" }, /Say which key/);
  for (const name of ["LiveKit", "LiveKit: work"]) no(entry(name, { URL: "https://x.example", "API secret": key }), { url: "https://x.example/" }, /signed in its own way/);
  no(entry("constructor", { "API key": key }), { url: "https://x.example/" }, /Ask the user to edit/);
});
test("listed services get their key the way they want it, and templates in a body stay", () => {
  const sent = (...asked) => prepareRequest(...asked).request.headers, anthropic = entry("Anthropic", { "API key": key });
  assert.deepEqual([sent(anthropic, { url: "https://api.anthropic.com/" })].map((h) => [h["x-api-key"], h.authorization]), [[key, void 0]]);
  assert.equal(Buffer.from(sent(twilio, { url: "https://api.twilio.com/" }).authorization.slice(6), "base64").toString(), "AC1:" + key);
  no(anthropic, { url: "https://api.anthropic.com/", headers: { "X-Api-Key": "mine" } }, /Leave the header/);
  assert.equal(sent(anthropic, { url: "https://api.anthropic.com/", headers: { Authorization: "Bearer {{api key}}" } })["x-api-key"], void 0);
  assert.equal(prepareRequest(twilio, { url: "https://api.twilio.com/", method: "POST", body: "{{Account ID}}=1" }).request.headers["content-type"], "application/x-www-form-urlencoded");
  const body = '{"text":"Hi {{1}}","id":"{{Account ID}}"}', odd = entry("GitHub", { "Account ID": 'a"b', "API token": key });
  assert.equal(String(prepareRequest(odd, { url: "https://api.github.com/", method: "POST", body }).request.body), '{"text":"Hi {{1}}","id":"a\\"b"}');
});
test("App Store Connect gets a signed token that ends, not the key", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" }), pem = privateKey.export({ type: "pkcs8", format: "pem" }), now = 18e11;
  const { request, hidden } = prepareRequest(entry("App Store Connect API", { "Issuer ID": "iss", "Key ID": "KID", "Private key": pem }), { url: "https://api.appstoreconnect.apple.com/v1/apps" }, now), token = request.headers.authorization.slice(7), [head, claims, signature] = token.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(head, "base64url")), { alg: "ES256", kid: "KID", typ: "JWT" });
  assert.deepEqual(JSON.parse(Buffer.from(claims, "base64url")), { iss: "iss", iat: 18e8, exp: 18e8 + 600, aud: "appstoreconnect-v1" });
  assert.ok(verify("sha256", Buffer.from(head + "." + claims), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url")));
  assert.ok(hidden.includes(token));
});
test("the answer never shows the key, in any of the forms a service repeats", async () => {
  const basic = Buffer.from("AC1:" + key).toString("base64"), f = answer(JSON.stringify({ raw: key, all: "Bearer " + key, basic, coded: Buffer.from(key).toString("base64") }), { location: "https://x.example/?k=" + key, "x-ratelimit-left": "5", "set-cookie": "a=" + key });
  const result = await requestWithKey(twilio, { url: "https://api.twilio.com/", headers: { authorization: "Basic {{Account ID}}:{{API token}}" } }, { send: f.send }), said = JSON.stringify(result);
  for (const text of [key, basic, Buffer.from(key).toString("base64")]) assert.ok(!said.includes(text));
  assert.match(result.body, /key kept in Passli/);
  assert.deepEqual(Object.keys(result.headers).sort(), ["content-type", "location", "x-ratelimit-left"]);
  const pem = "-----BEGIN-----\nabc/+=\n-----END-----";
  for (const text of [JSON.stringify({ pem }), JSON.stringify({ pem }).replaceAll("/", "\\/"), encodeURIComponent(pem), encodeURIComponent(pem).toLowerCase().replace("begin", "BEGIN").replace("end", "END")]) assert.ok(!withoutKeys(text, [pem]).includes("abc"), text);
});
test("long, unreadable and missing answers are told as they are", async () => {
  const url = "https://api.cloudflare.com/", ask = (options) => requestWithKey(cloudflare, { url }, options);
  const long = await ask(answer("x".repeat(99995) + key));
  assert.ok(!long.body.includes("sk-"));
  assert.match(long.note, /first 100000/);
  assert.match((await ask({ send: async () => ({ status: 200, headers: {}, body: Buffer.from([255, 254, 0]) }) })).note, /not text/);
  assert.match((await ask(answer("x", { "content-encoding": "gzip" }))).note, /not text/);
  assert.deepEqual(await ask(answer("", {}, 204)), { status: 204, headers: { "content-type": "application/json" } });
  for (const [code, said] of [["ENOTFOUND", /Nothing was sent/], ["ECONNRESET", /may or may not/], ["TOO_LONG", /was carried out/], ["NOT_PUBLIC", /public internet/]]) await assert.rejects(ask({ send: async () => {
    throw Object.assign(Error("secret detail"), { code });
  } }), (error) => error.code === "item_refused" && said.test(error.message));
  let sent = 0;
  await assert.rejects(ask({ send: async () => {
    sent++;
  }, before: () => {
    throw Error("cancelled");
  } }), /cancelled/);
  assert.equal(sent, 0);
});
test("only public addresses are reached", async () => {
  for (const address of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "168.63.129.16", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "x"]) assert.equal(isPublicAddress(address), false, address);
  for (const address of ["8.8.8.8", "104.16.1.1", "2606:4700::1111"]) assert.equal(isPublicAddress(address), true, address);
  for (const number of ["0x7f.1", "127.0.0.1", "[::1]", "0xa9.254.169.254"]) await assert.rejects(sendHttps({ url: new URL("https://" + number + "/"), method: "GET", headers: {} }), { code: "NOT_PUBLIC" }, number);
  await assert.rejects(sendHttps({ url: new URL("https://localhost/"), method: "GET", headers: {} }), { code: "NOT_PUBLIC" });
});
