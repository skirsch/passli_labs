// What an authorization covers.
import { agentPermissionNames, coversEverything, hasLevel } from "../../packages/agent-scope.mjs";
const lastSiteName = "The last site where you used Passli";
const lastSiteTable = "connected-sites";
const allAccessNames = Object.freeze({ "all-read": "All access, read only", all: "All access, no restrictions" });
const isAllAccess = coversEverything;
const agentTablesNotReady = Object.freeze([]);
const agentTableNames = Object.freeze({ secrets: "Secrets", "api-keys": "API keys", passwords: "Passwords", totp: "TOTP codes", "pii-contact": "Contact", "pii-ids": "IDs", "pii-financial": "Financial", "pii-health": "Health", "pii-general": "General", "pii-unsorted": "No category", contacts: "Contacts (address book)", keys: "Keys", devices: "Devices", "connected-sites": "Connected sites", "sign-in-apps": "Sign-in apps", "reverse-proxies": "Reverse proxies", "ssh-computers": "SSH computers", profiles: "Profiles", preferences: "Preferences", "trusted-users": "Trusted users", crypto: "Crypto", logs: "Logs", "technical-records": "Technical records" });
const agentFunctionNames = Object.freeze({ "sign-in": "Sign in to sites", sign: "Sign", "send-crypto": "Send crypto", "swap-crypto": "Swap crypto", dapps: "Use dApps", call: "Call", message: "Message", "verify-identity": "Verify identity", lock: "Lock and log out", "security-settings": "Change security settings", "delete-account": "Delete the account", system: "System administration" });
function describeGrant(scope) {
  const ends = scope.expiresAt >= Date.UTC(2200, 0, 1) ? "Never expires" : `Expires: ${new Date(scope.expiresAt).toISOString().slice(0, 16).replace("T", " ")} UTC`;
  if (hasLevel(scope)) {
    const items = scope.everything ? ["Everything, and tables that Passli adds later"] : [...scope.tables.map((table) => agentTableNames[table]), ...Object.entries(scope.entries).map(([table, ids]) => table === lastSiteTable ? lastSiteName : `${ids.length} chosen in ${agentTableNames[table]}`)];
    return [`Level ${scope.level}: ${scope.level === 3 ? "it does not ask you again" : "your phone asks for anything above it"}`, `It may: ${scope.may.map((name) => agentPermissionNames[name]).join(", ")}`, ...items.length ? [`With: ${items.join(", ")}`] : [], ends].join(". ");
  }
  if (isAllAccess(scope)) return `${allAccessNames[scope.access]}, including what is added later. ${ends}`;
  const data = [...scope.tables.map((table) => agentTableNames[table]), ...Object.entries(scope.entries).map(([table, ids]) => `${ids.length} chosen in ${agentTableNames[table]}`)];
  return [
    ...data.length ? [`${scope.access === "read" ? "May read" : "May read and change"}: ${data.join(", ")}`] : [],
    ...scope.functions.length ? [`May also: ${scope.functions.map((name) => agentFunctionNames[name]).join(", ")}`] : [],
    ...scope.spending ? [`May spend: ${scope.spending.amountMicros / 1e6} ${scope.spending.currency} in total`] : [],
    ends
  ].join(". ");
}
export {
  agentTablesNotReady,
  describeGrant
};
