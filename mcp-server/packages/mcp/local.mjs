#!/usr/bin/env node
// Passli's MCP server on the user's own computer: setup, remove, and what the AI app starts.
import { existsSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createPassliClient, isEnded } from "./passli-client.mjs";
import { deviceProgram, openDevice } from "./local-device.mjs";
import { openLocalStore } from "./local-store.mjs";
import { join } from "node:path";
import { homedir, hostname } from "node:os";
import { createDoorSender } from "./local-sender.mjs";
import { spawnSync } from "node:child_process";
import { createPassliMcp } from "./tools.mjs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
const usage = "Usage: passli-mcp [setup | remove] [--as NAME]";
const usualName = "mcp";
const isLocal = (origin) => new URL(origin).protocol === "http:";
const fileOf = (device) => join(homedir(), ".passli", `mcp-${device.keys.slice(0, 16)}.db`);
const forget = (as, program, keys) => spawnSync(program, ["forget", "--as", as, ...keys ? ["--keys", keys] : []], { windowsHide: true }).status === 0;
async function openLocalConnection({ as = usualName, program = deviceProgram(), sender, clientOptions = {}, chatOptions = {} } = {}) {
  const device = await openDevice({ as, program });
  let store, ending;
  try {
    store = await openLocalStore({ path: fileOf(device), device });
    const passli = createPassliClient({ apiOrigin: device.origin, testOnlyLoopback: isLocal(device.origin), ...clientOptions, chatOptions: { keySender: sender ?? createDoorSender(), wholeKeys: false, ...chatOptions } });
    const keyId = await passli.keyOf(device), { saved, work } = store, client = await passli.open({ ...device, keyId, unusedDays: null }, { saved, work });
    const close = () => {
      client.chats.close();
      store.close();
      device.close();
    };
    return {
      client,
      close,
      clear: store.clear,
      end: () => ending ??= (async () => {
        const confirmed = await client.end().then(() => true, (error) => isEnded(error) && !error.onlyHere);
        await store.empty();
        close();
        forget(as, program, device.keys);
        return confirmed;
      })()
    };
  } catch (error) {
    store?.close();
    device.close();
    throw error;
  }
}
async function serve(as) {
  console.log = console.info = console.debug = console.warn = console.error;
  let opening = null;
  const told = (text) => Object.assign(Error(text), { code: "NOT_CONNECTED" }), pairAgain = `Passli is not connected on this computer. The user runs this once in a terminal: passli-mcp setup${as === usualName ? "" : " --as " + as}`;
  const notReady = (error) => isEnded(error) || /isn't paired/.test(error.message) ? told(pairAgain) : error.status || error.unknown || error.code === "unavailable" ? error : told("Passli did not start on this computer: " + error.message);
  const drop = (mine) => {
    if (opening === mine) opening = null;
  };
  const connection = async () => {
    const mine = opening ??= openLocalConnection({ as }).then((made) => {
      void made.clear().catch(() => {
      });
      void made.client.tidy().catch(() => {
      });
      return Object.assign(made, { drop: () => drop(mine) });
    });
    try {
      return await mine;
    } catch (error) {
      drop(mine);
      throw notReady(error);
    }
  };
  const chats = new Proxy({}, { get: (_, name) => async (...args) => {
    const made = await connection();
    try {
      return await made.client.chats[name](...args);
    } catch (error) {
      if (error?.code === "DEVICE_STOPPED") made.drop();
      throw error;
    }
  } });
  const verify = async () => {
    const made = await connection();
    try {
      await made.client.verify();
    } catch (error) {
      if (!isEnded(error)) throw error;
      made.drop();
      await made.end();
      await connection();
    }
  };
  const endAccess = async (gone) => {
    if (gone) return false;
    const made = await connection();
    made.drop();
    return made.end();
  };
  const server = createPassliMcp({ client: { chats, verify }, endAccess });
  const stop = () => {
    void Promise.resolve(opening).then((made) => made?.close(), () => {
    }).finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 2e3).unref();
  };
  process.stdin.on("end", stop);
  process.stdin.on("close", stop);
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, stop);
  await server.connect(new StdioServerTransport());
}
const quoted = (text) => /^[\w./:-]+$/.test(text) ? text : `"${text}"`;
const partsOf = (as, ...more) => [process.execPath, fileURLToPath(import.meta.url), ...more, ...as === usualName ? [] : ["--as", as]];
const commandOf = (as, ...more) => partsOf(as, ...more).map(quoted).join(" ");
async function setup(as, more) {
  const program = deviceProgram(), name = `Passli MCP${as === usualName ? "" : ` (${as})`} on ${hostname()}`.slice(0, 100);
  const { status, error } = spawnSync(program, ["pair", "--as", as, "--name", name, ...more], { stdio: "inherit" });
  if (error) throw Error("Passli's program passli-device did not start: " + error.message);
  if (status !== 0) return status ?? 1;
  const [command, ...args] = partsOf(as), entry = as === usualName ? "passli" : "passli-" + as;
  console.log(`
Now add Passli to your AI app.

Claude Code:
  claude mcp add --scope user ${entry} -- ${commandOf(as)}

Codex:
  codex mcp add ${entry} -- ${commandOf(as)}

Cursor, Claude Desktop and others, in their file of MCP servers:
${JSON.stringify({ mcpServers: { [entry]: { command, args } } }, null, 2)}`);
  return 0;
}
async function remove(as) {
  let connection, unknown;
  try {
    connection = await openLocalConnection({ as });
  } catch (error) {
    if (!isEnded(error)) throw error;
    unknown = error.onlyHere;
  }
  const confirmed = connection ? await connection.end() : forget(as, deviceProgram()) && !unknown;
  console.log(confirmed ? "Passli is disconnected from this computer." : "The keys on this computer are gone. Remove the device in Passli too, under Paired devices.");
  return 0;
}
async function main(given) {
  const at = given.indexOf("--as"), as = at < 0 ? usualName : given[at + 1], rest = at < 0 ? [...given] : given.toSpliced(at, 2), [what] = rest;
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(as ?? "")) throw Error("A name has up to 40 small letters, digits and hyphens.");
  if (what === void 0) {
    await serve(as);
    return null;
  }
  if (what === "setup") return setup(as, rest.slice(1));
  if (what === "remove" && rest.length === 1) return remove(as);
  throw Error(usage);
}
if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main(process.argv.slice(2)).then((code) => {
  if (code !== null) process.exitCode = code;
}, (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
export {
  main,
  openLocalConnection
};
