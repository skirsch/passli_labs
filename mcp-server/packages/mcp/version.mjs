// The version of this server.
import { readFileSync } from "node:fs";
const mcpVersion = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
export {
  mcpVersion
};
