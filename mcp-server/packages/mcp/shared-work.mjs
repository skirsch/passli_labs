// Lets another copy of the server go on when one stops.
import { hash, seal, unseal, wrapKey } from "./saved-chats.mjs";
const holdMs = 15e3;
const repeatMs = 36e4;
const fields = (row, version) => ["work", row.work_hash, row.kind, row.connection_id, Number(row.ends_at), Number(version)];
function createSharedWork({ db, now = Date.now, heldMs = holdMs }) {
  const write = (work) => db.transaction(work), writeAgain = (work) => db.transaction(work, { repeats: true });
  function place(kind, name, key, connectionId) {
    const id = hash("work", JSON.stringify([kind, connectionId, name]));
    const any = async (q) => (await q("SELECT work_hash,kind,connection_id,ends_at,version,holder,held_until,sealed FROM passli_connector_work WHERE work_hash=$1", [id])).rows[0], row = async (q) => {
      const found = await any(q);
      return found && Number(found.ends_at) > now() ? found : null;
    };
    function read(found) {
      if (!found) return null;
      try {
        return { value: JSON.parse(unseal(key, fields(found, found.version), found.sealed)), version: Number(found.version), endsAt: Number(found.ends_at), holder: Number(found.held_until) > now() ? found.holder : null };
      } catch {
        console.warn("Passli MCP found saved work that does not open.");
        return null;
      }
    }
    const sealed = (value, endsAt, version) => seal(key, fields({ work_hash: id, kind, connection_id: connectionId, ends_at: endsAt }, version), JSON.stringify(value));
    return {
      create: (value, endsAt, holder = null) => write(async (q) => {
        if (await row(q)) return false;
        await q("DELETE FROM passli_connector_work WHERE work_hash=$1", [id]);
        const heldFrom = now();
        await q("INSERT INTO passli_connector_work (work_hash,kind,connection_id,ends_at,version,holder,held_until,sealed) VALUES ($1,$2,$3,$4,1,$5,$6,$7)", [id, kind, connectionId, endsAt, holder, holder ? heldFrom + heldMs : 0, sealed(value, endsAt, 1)]);
        return { heldFrom };
      }),
      get: async () => read(await db.transaction(row, { repeats: true })),
      change: (entry, value, { endsAt = entry.endsAt, holder = null, release = false } = {}) => write(async (q) => {
        const found = await row(q);
        if (!found || Number(found.version) !== entry.version || holder !== null && found.holder !== holder) return null;
        const version = entry.version + 1, kept = holder !== null && !release, heldFrom = now();
        await q("UPDATE passli_connector_work SET ends_at=$1,version=$2,holder=$3,held_until=$4,sealed=$5 WHERE work_hash=$6", [endsAt, version, kept ? holder : null, kept ? heldFrom + heldMs : 0, sealed(value, endsAt, version), id]);
        return { value, version, endsAt, holder: kept ? holder : null, heldFrom };
      }),
      take: (holder) => writeAgain(async (q) => {
        const found = await row(q);
        if (!found || found.holder !== null && found.holder !== holder && Number(found.held_until) > now()) return null;
        const entry = read(found);
        if (!entry) return null;
        await q("UPDATE passli_connector_work SET holder=$1,held_until=$2 WHERE work_hash=$3", [holder, now() + heldMs, id]);
        return { ...entry, holder };
      }),
      keep: (holder) => writeAgain(async (q) => {
        const found = await row(q);
        if (!found || found.holder !== holder) return false;
        await q("UPDATE passli_connector_work SET held_until=$1 WHERE work_hash=$2", [now() + heldMs, id]);
        return Number(found.version);
      }),
      collect: () => write(async (q) => {
        const entry = read(await any(q));
        if (entry) await q("DELETE FROM passli_connector_work WHERE work_hash=$1", [id]);
        return entry;
      }),
      remove: () => write(async (q) => {
        await q("DELETE FROM passli_connector_work WHERE work_hash=$1", [id]);
      })
    };
  }
  return {
    bySecret: (kind, secret) => place(kind, hash("work-secret", secret), wrapKey(secret), null),
    of: ({ id, key }) => (kind, name) => place(kind, name, key, id),
    clear: () => write(async (q) => {
      await q("DELETE FROM passli_connector_work WHERE ends_at<=$1", [now()]);
    })
  };
}
export {
  createSharedWork,
  repeatMs
};
