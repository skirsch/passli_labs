// Builds passli-device, which keeps the keys of this computer. Needs Go.
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {deviceFile} from "./packages/mcp/local-device.mjs";
const made = spawnSync("go", ["build", "-o", fileURLToPath(new URL("packages/mcp/" + deviceFile(), import.meta.url)), "./cmd/passli-device"], {
  cwd: fileURLToPath(new URL("apps/passli-device", import.meta.url)),
  stdio: "inherit"
});
process.exitCode = made.status ?? 1;
