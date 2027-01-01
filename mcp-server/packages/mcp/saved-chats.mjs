// The chats of one connection, encrypted with its key.
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
const newSecret = () => randomBytes(32).toString("base64url");
const hash = (label, value) => createHash("sha256").update(`passli-mcp-${label}-v1:`).update(value).digest("base64url");
const wrapKey = (token) => Buffer.from(hkdfSync("sha256", token, "", "passli-mcp-wrap-v1", 32));
const bound = (...fields) => Buffer.from(JSON.stringify(fields));
function seal(key, fields, value) {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(bound(...fields));
  return Buffer.concat([iv, cipher.update(value), cipher.final(), cipher.getAuthTag()]);
}
function unseal(key, fields, sealed) {
  const bytes = Buffer.from(sealed), open = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), { authTagLength: 16 });
  open.setAAD(bound(...fields));
  open.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([open.update(bytes.subarray(12, -16)), open.final()]);
}
const opened = (read) => {
  try {
    return read();
  } catch {
    console.warn("Passli MCP found a saved row that does not open.");
    return null;
  }
};
const number = (value) => value === null ? null : Number(value);
const chatFields = (id, connectionId, endsAt) => ["chat", id, connectionId, endsAt];
const chatRow = (sessionId) => hash("chat", sessionId);
function savedChats({ db, connection: { id: connectionId, key, endsAt } }) {
  const write = (work) => db.transaction(work), read = (work) => db.transaction(work, { repeats: true }), writeAgain = read;
  const openRow = (row) => opened(() => JSON.parse(unseal(key, chatFields(row.session_hash, connectionId, number(row.ends_at)), row.sealed)));
  return {
    save: (sessionId, secrets) => {
      const id = hash("chat", sessionId);
      return write((q) => q("INSERT INTO passli_connector_chats (session_hash,connection_id,ends_at,sealed) VALUES ($1,$2,$3,$4)", [id, connectionId, endsAt, seal(key, chatFields(id, connectionId, endsAt), JSON.stringify(secrets))]));
    },
    find: async (sessionId) => {
      const row = (await read((q) => q("SELECT session_hash,ends_at,sealed FROM passli_connector_chats WHERE session_hash=$1 AND connection_id=$2", [hash("chat", sessionId), connectionId]))).rows[0];
      return row ? openRow(row) : null;
    },
    all: async () => (await read((q) => q("SELECT session_hash,ends_at,sealed FROM passli_connector_chats WHERE connection_id=$1", [connectionId]))).rows.map((row) => ({ row: row.session_hash, ...openRow(row) })),
    remove: (sessionId) => write((q) => q("DELETE FROM passli_connector_chats WHERE session_hash=$1 AND connection_id=$2", [hash("chat", sessionId), connectionId])),
    removeRow: (row) => writeAgain((q) => q("DELETE FROM passli_connector_chats WHERE session_hash=$1 AND connection_id=$2", [row, connectionId]))
  };
}
export {
  chatRow,
  hash,
  newSecret,
  savedChats,
  seal,
  unseal,
  wrapKey
};
