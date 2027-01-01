// Tests of split-api-keys.mjs.
import { test } from "node:test";
import { apiKeysOf, splitValue, wholeKeysOf } from "./split-api-keys.mjs";
import { encode64 } from "./identity-protocol/encoding.mjs";
import { default as assert } from "node:assert/strict";
test("an entry holds whole and split keys, and a split one never reads as a value", () => {
  const { split, user } = splitValue("made-up"), half = encode64(user), text = JSON.stringify([{ name: "Account ID", value: "acc1" }, { name: "API token", split, half }]);
  assert.deepEqual(apiKeysOf(text), [{ name: "Account ID", value: "acc1" }, { name: "API token", split, half }]);
  assert.throws(() => wholeKeysOf(text), (error) => error.code === "SPLIT_KEY_NOT_SHOWN" && !error.message.includes(half));
  assert.deepEqual(wholeKeysOf('[{"name":"API key","value":"v","old":1}]'), [{ name: "API key", value: "v" }]);
  for (const wrong of ["x", "{}", "[]", '[{"name":"A"}]', JSON.stringify([{ name: "A", split, half, value: "v" }]), JSON.stringify([{ name: "A", split }]), JSON.stringify([{ name: "A", split, half: "AAAA" }]), JSON.stringify([{ name: "URL", split, half }])]) assert.throws(() => apiKeysOf(wrong), /unknown format/, wrong);
});
