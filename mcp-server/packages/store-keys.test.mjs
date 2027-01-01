// Tests of store-keys.mjs.
import { test } from "node:test";
import { default as assert } from "node:assert/strict";
import { deriveItemKey } from "./store-keys.mjs";
import { hkdfSync } from "node:crypto";
const key = new Uint8Array(32).map((_, i) => i);
test("an item key is HKDF-SHA256 of the store key, its number and the item ID", () => {
  assert.deepEqual(Buffer.from(deriveItemKey(key, 1, "item-1")), Buffer.from(hkdfSync("sha256", key, "passli:item-key:v1", "1:item-1", 32)));
  for (const [number, id] of [[1, "item-2"], [2, "item-1"]]) assert.notDeepEqual(deriveItemKey(key, 1, "item-1"), deriveItemKey(key, number, id));
  for (const [storeKey, number, id] of [[key.slice(1), 1, "a"], ["x".repeat(32), 1, "a"], [key, 1, ""], [key, 1, "a/b"], [key, 1, void 0], [key, 0, "a"], [key, "1", "a"], [key, void 0, "a"]]) assert.throws(() => deriveItemKey(storeKey, number, id));
});
