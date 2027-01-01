// Tests of the pairing and the calls.
import { default as test } from "node:test";
import { lockerNumber, openLocker, parseLockerLink, sealLocker } from "./pairing-locker.mjs";
import { default as assert } from "node:assert/strict";
import { createCipheriv, createDecipheriv, createHash, randomBytes, verify } from "node:crypto";
import { contentDigest, signRequest, signatureBase, signatureParams, unpairedKeyId } from "./request-signature.mjs";
const pair = () => crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const sha = (...parts) => createHash("sha256").update(Buffer.concat(parts.map((part) => Buffer.from(part)))).digest();
test("digests match the values in the spec", async () => {
  assert.equal(await contentDigest(""), "sha-256=:47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=:");
  assert.equal(await contentDigest('{"name":"Mail server","revision":7}'), "sha-256=:V3sfznV2OlWA8w1r6M0nm7uQrhuUfZumqcEUQsT9DlM=:");
});
test("a signed request verifies with an independent check, and nothing covered can change", async () => {
  const keys = await pair(), keyid = await unpairedKeyId(keys.publicKey), request = { method: "PATCH", url: "https://api.passli.app/v1/x?a=b", body: '{"é":1}' };
  const headers = await signRequest({ ...request, keyid, privateKey: keys.privateKey, created: 1798225200, nonce: "n-1" });
  assert.equal(headers["signature-input"], `passli=("@method" "@target-uri" "content-digest");created=1798225200;nonce="n-1";keyid="${keyid}";alg="ecdsa-p256-sha256";tag="passli-v1"`);
  assert.equal(headers["content-digest"], `sha-256=:${sha(request.body).toString("base64")}:`);
  const signature = Buffer.from(headers.signature.slice("passli=:".length, -1), "base64"), key = { key: await crypto.subtle.exportKey("jwk", keys.publicKey), format: "jwk", dsaEncoding: "ieee-p1363" };
  assert.equal(signature.length, 64);
  const parts = { method: "PATCH", url: request.url, digest: headers["content-digest"], params: headers["signature-input"].slice("passli=".length) };
  const ok = (changed) => verify("sha256", Buffer.from(signatureBase({ ...parts, ...changed })), key, signature);
  assert.equal(ok({}), true);
  for (const changed of [{ method: "GET" }, { url: "https://api.passli.app/v1/x?a=c" }, { digest: await contentDigest("") }, { params: parts.params.replace("n-1", "n-2") }]) assert.equal(ok(changed), false, JSON.stringify(changed));
});
test("a parameter cannot smuggle in another one", () => {
  for (const bad of [{ nonce: 'a";tag="x' }, { keyid: "a\nb" }, { keyid: "a\\" }, { nonce: "" }, { created: 1.5 }]) assert.throws(() => signatureParams({ created: 1, nonce: "n", keyid: "k", ...bad }));
});
const wanted = () => ({ type: "agent", agent: { deviceName: "Example Deploy", encryptionPublicKey: randomBytes(1216).toString("base64url") } });
test("a locker opens with its QR code, which stays 31 characters, and shows the server nothing", async () => {
  const value = wanted(), { number, sealed, link } = await sealLocker(value), opened = await openLocker(link, sealed);
  assert.equal(link.length, 31);
  assert.match(link, /^passli:l\/[A-Za-z0-9_-]{22}$/);
  assert.equal(opened.type, "agent");
  assert.deepEqual(opened.agent, value.agent);
  assert.equal(await lockerNumber(link), number);
  const digest = Buffer.from(parseLockerLink(link));
  assert.equal(sha("passli-locker-number-v1:", digest).toString("base64url"), number);
  const bytes = Buffer.from(sealed, "base64url"), cipher = createDecipheriv("aes-256-gcm", sha("passli-locker-key-v1:", digest), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(number));
  cipher.setAuthTag(bytes.subarray(-16));
  const contents = Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]);
  assert.deepEqual(sha("passli-locker-contents-v1:", contents).subarray(0, 16), digest);
  assert.equal(bytes.includes("Example Deploy"), false);
  assert.notEqual((await sealLocker(value)).link, link, "the same wish gives another code");
});
test("a changed locker is refused, also by somebody who saw the QR code", async () => {
  const { number, sealed, link } = await sealLocker(wanted()), digest = Buffer.from(parseLockerLink(link)), invalid = { code: "LOCKER_INVALID" };
  const flipped = Buffer.from(sealed, "base64url");
  flipped[40] ^= 1;
  await assert.rejects(openLocker(link, flipped.toString("base64url")), invalid);
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", sha("passli-locker-key-v1:", digest), iv);
  cipher.setAAD(Buffer.from(number));
  const swapped = Buffer.concat([iv, cipher.update(JSON.stringify({ version: 1, type: "agent", agent: { deviceName: "Swapped" }, random: "x" })), cipher.final(), cipher.getAuthTag()]);
  await assert.rejects(openLocker(link, swapped.toString("base64url")), invalid);
  await assert.rejects(openLocker((await sealLocker(wanted())).link, sealed), invalid);
  for (const bad of ["passli:p/" + link.slice(9), link + "A", "passli:l/", "", null]) await assert.rejects(openLocker(bad, sealed), invalid);
});
