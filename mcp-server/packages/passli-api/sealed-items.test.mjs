// Tests of sealed-items.mjs.
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { deriveItemKey } from "../store-keys.mjs";
import { generateAgentEncryptionKey, openAgentPassword, sealAgentKeys, sealAgentPassword } from "../agent-key-seal.mjs";
import { agentKeyBundle } from "../agent-key-bundle.mjs";
import { createSealedItems } from "./sealed-items.mjs";
import { default as assert } from "node:assert/strict";
test("a new password for a login keeps its notes, and sends nothing else that would change", async () => {
  const raw = new Uint8Array(randomBytes(32)), id = "login", itemKey = () => deriveItemKey(raw, 1, id), encryption = await generateAgentEncryptionKey(), scope = { access: "read-write", tables: ["passwords"], entries: {} };
  const key = { keyId: "k", ...await sealAgentKeys(encryption.publicKey, agentKeyBundle(scope, { passwords: [{ key: 1, raw }] }), { account: "alice", grantId: "g", agentId: "agent" }) }, login = { id, name: "Example", sites: ["https://one.example.com", "https://two.example.com"], revision: 4 }, sent = [];
  const items = createSealedItems({
    accountId: "alice",
    agentId: "agent",
    encryptionPrivateKey: encryption.privateKey,
    async call() {
      return { items: [login], keys: [{ ...key, grantId: "g" }] };
    },
    async approved(method2, path2, body) {
      if (method2 === "GET") return { sealed: await sealAgentPassword(itemKey(), 1, id, { password: "old one", notes: "PIN pad" }), key: { ...key, grantId: "g" } };
      sent.push([method2, path2, body]);
      return {};
    }
  });
  await items.replace("passwords", id, "brand new");
  const [[method, path, { sealed, ...rest }]] = sent;
  assert.equal(sent.length, 1);
  assert.deepEqual([method, path, rest], ["PUT", "/tables/passwords/items/login/value", { revision: 4 }]);
  assert.deepEqual(await openAgentPassword(itemKey(), id, sealed), { password: "brand new", notes: "PIN pad" });
});
