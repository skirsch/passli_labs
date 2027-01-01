// Reads and saves the keys of encrypted files in Passli, with the approvals it takes.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hostname, tmpdir } from "node:os";
import { agentPairingNeverExpires } from "../agent-scope.mjs";
import { spawnSync } from "node:child_process";
import { deviceProgram, openDevice } from "../mcp/local-device.mjs";
import { keyName, plain } from "./project.mjs";
import { createPassliApi, createPhoneRequests } from "../passli-api/client.mjs";
import { createSealedItems } from "../passli-api/sealed-items.mjs";
import { sharedItemId } from "../shared-items.mjs";
import { keyText, keysIn } from "./env-file.mjs";
import { isEnded } from "../mcp/passli-client.mjs";
const as = "command";
const table = "secrets";
const computer = plain(hostname());
const fail = (message, code = "PASSLI") => {
  throw Object.assign(Error(message), { code });
};
const grant = { format: 2, level: 1, may: ["read", "create", "modify"], everything: false, tables: [table], entries: {}, maxAgents: null, spending: null, expiresAt: agentPairingNeverExpires };
function pairComputer(more = []) {
  const folder = mkdtempSync(join(tmpdir(), "passli-"));
  try {
    const file = join(folder, "needs.json");
    writeFileSync(file, JSON.stringify([grant]));
    const { status, error } = spawnSync(deviceProgram(), ["pair", "--as", as, "--name", ("passli on " + computer).slice(0, 100), "--needs", file, "--label", "Passli command", ...more], { stdio: "inherit" });
    if (error) throw Error("passli-device did not start: " + error.message);
    return status ?? 1;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
const forgetComputer = (keys) => spawnSync(deviceProgram(), ["forget", "--as", as, ...keys ? ["--keys", keys] : []], { windowsHide: true }).status === 0;
async function openKeys({ tell, options = {} }) {
  const device = await openDevice({ as }).catch((error) => {
    throw /isn't paired/.test(error.message) ? Error("This computer isn't connected to Passli yet. Type: passli setup") : error;
  });
  const { accountId, agentId, origin, openingSecret } = device, call = createPassliApi({ origin, slowWaits: 1, retryMs: 1e4, ...options }).paired({ accountId, agentId, privateKey: device.signer, openingSecret });
  let stopping = false;
  const look = () => tell("Look at your phone."), cancelled = () => stopping;
  const send = (...request) => call(...request).catch((error) => {
    if (error.code === "approval_required") look();
    throw error;
  });
  const phone = createPhoneRequests({ call, send, cancelled }), items = createSealedItems({ call, approved: phone.approved, accountId, agentId, encryptionPrivateKey: { above: agentId, unseal: device.unseal }, wholeKeys: false });
  const listed = async () => (await call("GET", `/tables/${table}/items`)).items;
  async function entryOf(id) {
    const all = await listed(), own = all.find((item) => item.id === id);
    if (own) return own;
    const shared = all.filter((item) => sharedItemId(item.id) && item.name.endsWith(", key " + id.slice(0, 8)));
    if (shared.length) return shared[0];
    return fail(`The key ${id.slice(0, 8)} of this file isn't in your Passli account. Whoever has it can share it with you.`, "NO_KEY");
  }
  const grants = async () => (await call("GET", "/me")).access.filter((one) => !one.forAll);
  return {
    async save({ id, key }, { path, level }) {
      const name = keyName(path, computer, id);
      await items.add(table, name, keyText({ id, key }), { id, level, tags: ["File key"] });
      if (!(await this.read(id)).equals(key)) fail("Passli gave back another key. Nothing was changed.");
      return name;
    },
    async read(id) {
      return keysIn((await items.read(table, (await entryOf(id)).id)).value).get(id) ?? fail("Passli has another key under this name.");
    },
    entry: entryOf,
    async setLevel(id, level) {
      const { id: item, revision } = await entryOf(id);
      if (sharedItemId(item)) fail("Somebody shares this key with you, and only they can change its level.");
      await phone.approved("PUT", `/tables/${table}/items/${item}/level`, { revision, level });
    },
    async lock() {
      const ids = (await grants()).filter((one) => !one.disabledAt).map(({ id }) => id);
      if (ids.length) await call("POST", "/me/authorizations/disable", { ids });
    },
    async unlock() {
      const before = (await grants()).filter((one) => one.disabledAt).map(({ id }) => id);
      if (!before.length) return false;
      const asked = await call("POST", "/access-requests", { grant });
      if (asked.state === "waiting") {
        look();
        await phone.granted(asked);
      }
      await call("POST", "/me/authorizations/revoke", { ids: before });
      return true;
    },
    async stop() {
      stopping = true;
    },
    close() {
      device.close();
    },
    async remove() {
      const confirmed = await call("DELETE", "/me").then(() => true, (error) => isEnded(error) && !error.onlyHere);
      device.close();
      forgetComputer(device.keys);
      return confirmed;
    }
  };
}
export {
  computer,
  forgetComputer,
  openKeys,
  pairComputer
};
