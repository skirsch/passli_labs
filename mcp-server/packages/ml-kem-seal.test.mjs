// Tests of ml-kem-seal.mjs.
import { test } from "node:test";
import { default as assert } from "node:assert/strict";
import { newSealKey, open, receiveSecret, seal, sealForm, sealInfo, sealPublicKey, sendSecret, validSealKey, validSealed } from "./ml-kem-seal.mjs";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
const { standard, passli } = JSON.parse(readFileSync(new URL("./ml-kem-seal.vectors.json", import.meta.url), "utf8"));
const raw = (text2) => new Uint8Array(Buffer.from(text2, "base64url"));
const text = (bytes2) => Buffer.from(bytes2).toString("base64url");
const random = (length) => new Uint8Array(randomBytes(length));
const bytes = (value) => new TextEncoder().encode(value);
test("it is the standard: the published values come out, both ways", () => {
  assert.equal(sealPublicKey(raw(standard.privateKey)), standard.publicKey);
  const facts = { info: raw(standard.info), aad: raw(standard.aad) };
  assert.deepEqual(seal({ ...facts, publicKey: standard.publicKey, plain: raw(standard.plain), randomBytes: () => raw(standard.coins) }), { form: "ml-kem-1024", enc: standard.enc, ciphertext: standard.ciphertext });
  assert.equal(text(open({ ...facts, privateKey: raw(standard.privateKey), sealed: { form: sealForm, enc: standard.enc, ciphertext: standard.ciphertext } })), standard.plain);
  assert.ok(standard.exports.length > 1);
  for (const { label, length, secret } of standard.exports) {
    assert.equal(length, 32);
    const sent = sendSecret({ publicKey: standard.publicKey, info: facts.info, label: raw(label), randomBytes: () => raw(standard.coins) });
    assert.deepEqual([sent.enc, text(sent.secret)], [standard.enc, secret]);
    assert.equal(text(receiveSecret({ privateKey: raw(standard.privateKey), info: facts.info, label: raw(label), enc: standard.enc })), secret);
  }
});
test("Passli’s own values, which the iPhone checks too, stay the same", () => {
  const facts = { info: raw(passli.info), aad: raw(passli.aad) };
  assert.equal(sealPublicKey(raw(passli.privateKey)), passli.publicKey);
  assert.equal(text(sealInfo(...passli.infoParts)), passli.info);
  assert.deepEqual(seal({ ...facts, publicKey: passli.publicKey, plain: raw(passli.plain), randomBytes: () => raw(passli.coins) }), passli.sealed);
  assert.equal(text(open({ ...facts, privateKey: raw(passli.privateKey), sealed: passli.sealed })), passli.plain);
  assert.equal(text(receiveSecret({ privateKey: raw(passli.privateKey), info: facts.info, enc: passli.sealed.enc })), passli.secret);
});
test("only the receiver opens it, for this one use, and never after a change", () => {
  const ben = newSealKey(random), eve = newSealKey(random), info = bytes("for Ben"), aad = bytes("1"), sealed = seal({ publicKey: ben.publicKey, info, aad, plain: bytes("hi"), randomBytes: random });
  const start = { privateKey: ben.privateKey, info, aad, sealed };
  assert.deepEqual(open(start), bytes("hi"));
  const other = (value) => (value[0] === "A" ? "B" : "A") + value.slice(1);
  for (const more of [{ privateKey: eve.privateKey }, { info: bytes("for Eve") }, { aad: bytes("2") }, { aad: void 0 }, { sealed: { ...sealed, enc: other(sealed.enc) } }, { sealed: { ...sealed, ciphertext: other(sealed.ciphertext) } }, { sealed: { ...sealed, form: "x-wing" } }, { sealed: { enc: sealed.enc, ciphertext: sealed.ciphertext } }, { sealed: { ...sealed, more: 1 } }, { sealed: null }, { privateKey: ben.privateKey.slice(32) }]) assert.throws(() => open({ ...start, ...more }), JSON.stringify(Object.keys(more)));
  assert.notDeepEqual(seal({ publicKey: ben.publicKey, info, aad, plain: bytes("hi"), randomBytes: random }), sealed);
  const sent = sendSecret({ publicKey: ben.publicKey, info, randomBytes: random });
  assert.deepEqual(receiveSecret({ privateKey: ben.privateKey, info, enc: sent.enc }), sent.secret);
  for (const more of [{ privateKey: eve.privateKey }, { info: aad }, { label: aad }]) assert.notDeepEqual(receiveSecret({ privateKey: ben.privateKey, info, enc: sent.enc, ...more }), sent.secret);
});
test("malformed keys and values are refused, and random bytes must be random", () => {
  const { privateKey, publicKey } = newSealKey(random);
  assert.ok(validSealKey(publicKey));
  assert.equal(privateKey.length, 64);
  const last = publicKey.slice(0, -1) + String.fromCharCode(publicKey.charCodeAt(publicKey.length - 1) + 1);
  for (const bad of [null, "", publicKey + "A", publicKey.slice(1), "!".repeat(publicKey.length), last]) assert.ok(!validSealKey(bad));
  assert.throws(() => seal({ publicKey: "_".repeat(publicKey.length - 1) + "w", info: bytes("x"), plain: bytes("x"), randomBytes: random }));
  const sealed = seal({ publicKey, info: bytes("x"), plain: new Uint8Array(10), randomBytes: random });
  assert.ok(validSealed(sealed));
  assert.ok(validSealed(sealed, 10));
  assert.ok(!validSealed(sealed, 9));
  assert.throws(() => seal({ publicKey, info: new Uint8Array(), plain: bytes("x"), randomBytes: random }));
  assert.throws(() => seal({ publicKey, plain: bytes("x"), randomBytes: random }));
  for (const random2 of [() => new Uint8Array(3), () => null, (size) => new Uint8Array(size)]) for (const use of [() => newSealKey(random2), () => seal({ publicKey, info: bytes("x"), plain: bytes("x"), randomBytes: random2 }), () => sendSecret({ publicKey, info: bytes("x"), randomBytes: random2 })]) assert.throws(use, /random/);
  for (const info of [void 0, new Uint8Array()]) for (const use of [() => open({ privateKey, info, sealed }), () => sendSecret({ publicKey, info, randomBytes: random }), () => receiveSecret({ privateKey, info, enc: sealed.enc })]) assert.throws(use);
  for (const bad of [Object.assign(Object.create(sealed), { a: 1, b: 1, c: 1 }), Object.assign([], sealed), { ...sealed, [/* @__PURE__ */ Symbol("x")]: 1 }]) assert.ok(!validSealed(bad));
});
test("what can be sealed can be opened, also when it is long", () => {
  const { privateKey, publicKey } = newSealKey(random), info = bytes("x");
  for (const size of [0, 1, 196592, 196593, 1000003]) {
    const plain = random(Math.max(1, size)).slice(0, size), sealed = seal({ publicKey, info, plain, randomBytes: random });
    assert.ok(validSealed(sealed, size));
    assert.deepEqual(Buffer.compare(open({ privateKey, info, sealed }), plain), 0);
  }
});
test("no two lists of parts give the same info", () => {
  assert.notDeepEqual(sealInfo("a", "1", "23"), sealInfo("a", "12", "3"));
  assert.notDeepEqual(sealInfo("a"), sealInfo("a", ""));
  assert.deepEqual(sealInfo("é"), new Uint8Array([0, 0, 0, 2, 195, 169]));
  for (const bad of [[], [1], [null], ["\uD800"]]) assert.throws(() => sealInfo(...bad));
});
