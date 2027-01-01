// Tests of password-sites.mjs.
import { test } from "node:test";
import { normalOrigin, usernameAad } from "./password-sites.mjs";
import { default as assert } from "node:assert/strict";
test("origins serialize like the URL standard and keep the scheme", () => {
  assert.equal(normalOrigin("https://Example.COM:443/x?y"), "https://example.com");
  assert.equal(normalOrigin("http://server.localdomain/"), "http://server.localdomain");
  assert.equal(normalOrigin("https://bücher.de"), "https://xn--bcher-kva.de");
  assert.equal(normalOrigin("ftp://example.com"), null);
  assert.equal(normalOrigin("https://u:p@example.com"), null);
});
test("the username AAD sorts its lists and keeps origins apart from frame sites", () => {
  const a = usernameAad("id1", ["https://b.test", "https://a.test"], []), b = usernameAad("id1", ["https://a.test", "https://b.test"], []);
  assert.deepEqual(a, b);
  const moved = usernameAad("id1", ["https://a.test"], ["https://b.test"]);
  assert.notDeepEqual(a, moved);
  assert.notDeepEqual(usernameAad("id2", ["https://a.test", "https://b.test"], []), a);
  const label = new TextEncoder().encode("passli:saved-username:v2");
  assert.deepEqual(a.slice(0, label.length), label);
  assert.deepEqual([...a.slice(label.length, label.length + 4)], [0, 0, 0, 3]);
});
