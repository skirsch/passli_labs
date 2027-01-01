// What is kept on this computer: one SQLite file, encrypted.
import { DatabaseSync } from "node:sqlite";
import { chmodSync, readFileSync } from "node:fs";
import { sealBytes } from "../hpke-seal.mjs";
import { randomBytes } from "node:crypto";
import { createSharedWork } from "./shared-work.mjs";
import { savedChats } from "./saved-chats.mjs";
const sqliteTables = (names = "chats|work") => ["connections", "work"].flatMap((name) => readFileSync(new URL(`../../scripts/deploy/connector-${name}.sql`, import.meta.url), "utf8").split("\n")).filter((line) => RegExp(`^CREATE TABLE IF NOT EXISTS passli_connector_(${names}) `).test(line)).map((line) => line.replace(/,INDEX \w+ \(\w+\)/g, ""));
const runIn = (db) => (sql, args = []) => {
  const statement = db.prepare(sql), given = Object.fromEntries(args.map((value, i) => ["$" + (i + 1), value]));
  if (/^SELECT/.test(sql)) return { rows: statement.all(given) };
  statement.run(given);
  return { rows: [] };
};
function openDatabase(path) {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: false, timeout: 1e4 }), run = runIn(db);
  let queue = Promise.resolve();
  if (process.platform !== "win32") chmodSync(path, 384);
  db.exec("BEGIN IMMEDIATE;" + [...sqliteTables(), "CREATE TABLE IF NOT EXISTS local_key (id INTEGER PRIMARY KEY CHECK(id=1),sealed TEXT NOT NULL)"].map((sql) => sql.replace(/;?\s*$/, ";")).join("") + "COMMIT");
  return {
    transaction: (work) => queue = queue.catch(() => {
    }).then(async () => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = await work(async (sql, args) => run(sql, args));
        db.exec("COMMIT");
        return result;
      } catch (error) {
        if (db.isTransaction) db.exec("ROLLBACK");
        throw error;
      }
    }),
    close: () => db.close()
  };
}
async function openLocalStore({ path, device, now = Date.now }) {
  const db = openDatabase(path), info = new TextEncoder().encode(JSON.stringify(["passli:local-connector:v1", device.accountId, device.agentId]));
  try {
    const savedKey = () => db.transaction(async (q) => (await q("SELECT sealed FROM local_key WHERE id=1")).rows[0]?.sealed);
    if (!await savedKey()) {
      const sealed = JSON.stringify(await sealBytes(device.encryptionPublicKey, info, info, randomBytes(32)));
      await db.transaction((q) => q("INSERT OR IGNORE INTO local_key (id,sealed) VALUES (1,$1)", [sealed]));
    }
    const connection = { id: "local", key: Buffer.from(await device.unseal(JSON.parse(await savedKey()), info)), endsAt: null }, work = createSharedWork({ db, now });
    return { saved: savedChats({ db, connection }), work: work.of(connection), clear: work.clear, empty: () => db.transaction(async (q) => {
      for (const table of ["local_key", ...sqliteTables().map((sql) => sql.match(/^CREATE TABLE (?:IF NOT EXISTS )?(\w+)/)[1])]) await q("DELETE FROM " + table);
    }), close: db.close };
  } catch (error) {
    db.close();
    throw error;
  }
}
export {
  openLocalStore
};
