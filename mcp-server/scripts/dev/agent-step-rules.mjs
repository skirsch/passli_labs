// The steps that a chat can ask for, and how a name finds an item.
import { agentStores, unsortedStore } from "../../packages/store-keys.mjs";
import { agentTablesNotReady } from "./agent-grants.mjs";
const unsortedForAgentsHidden = true;
const itemStepTables = Object.freeze([...agentStores.filter((store) => !agentTablesNotReady.includes(store) && !(store === unsortedStore && unsortedForAgentsHidden)), "keys", "totp"]);
const stepTables = Object.freeze([...itemStepTables, "devices", "ssh-computers"]);
const text = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max && !/[\x00-\x1f\x7f]/.test(value);
function matching(list, wanted) {
  const low = (value) => typeof value === "string" ? value.toLowerCase() : "", text2 = wanted.trim().toLowerCase();
  for (const matches of [(entry) => entry.id === wanted, (entry) => entry.name === wanted, (entry) => low(entry.name) === text2, (entry) => [entry.name, ...entry.sites].some((value) => low(value).includes(text2))]) {
    const found = list.filter(matches);
    if (found.length) return found;
  }
  return [];
}
const maxStepParts = 20;
const maxPartItems = 20;
const manyActions = Object.freeze(["set-level", "disable", "delete"]);
const manyTables = Object.freeze(["passwords", "secrets", "api-keys", "keys"]);
const mostManyItems = 50;
const walletChains = Object.freeze({ ethereum: "evm", bitcoin: "bitcoin", solana: "solana" });
export {
  itemStepTables,
  manyActions,
  manyTables,
  matching,
  maxPartItems,
  maxStepParts,
  mostManyItems,
  stepTables,
  walletChains
};
