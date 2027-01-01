// Tests of personal-items.mjs.
import { test } from "node:test";
import { default as assert } from "node:assert/strict";
import { createPersonalItems } from "./personal-items.mjs";
const fields = { site: { label: "Site" }, notes: { label: "Notes" }, recoveryCode: { label: "Recovery code" }, pin: { label: "PIN", type: "password" } };
const item = { id: "a", type: "Club", typeName: "Club", name: "Club", yours: true, people: [], peopleIds: [], version: "v".repeat(22) };
const shared = (data) => {
  const sent = [];
  return { sent, items: createPersonalItems({ accountId: "acct", agentId: "agent", encryptionPrivateKey: null, call: async (method, path, body) => {
    if (method === "PUT") {
      sent.push(body);
      return {};
    }
    return path.endsWith("/items") ? { items: path.includes("pii-general") ? [item] : [], types: [], keys: [], owner: "acct" } : { ...item, owner: "acct", fields, value: { id: "a", type: "Club", contentVersion: 1, data }, profiles: [], profilesLeftOut: 0 };
  } }) };
};
const saved = { site: "example.com", recoveryCode: "made-up", pin: "0000" };
test("an AI with the table gets every field, passwords and recovery codes too, and can change them", async () => {
  const { items, sent } = shared(saved);
  assert.deepEqual(await items.read("pii-general", "a"), { data: saved });
  assert.deepEqual(await items.read("pii-general", "a", "pin"), { field: "pin", value: "0000" });
  assert.deepEqual(await items.detail({ item: "Club", field: "recovery code" }), { name: "Club", field: "recoveryCode", value: "made-up" });
  assert.equal(await items.detail({ item: "Club", field: "notes" }), null, "an empty field is left to the phone");
  await items.replace("pii-general", "a", "1234", "pin");
  assert.deepEqual(sent[0].data, { ...saved, pin: "1234" });
});
