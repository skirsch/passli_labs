// What an AI may do, as Passli, the website and the phone read it.
const agentPermissionNames = Object.freeze({ read: "Read", create: "Create", modify: "Modify", delete: "Delete", sign: "Sign", "sign-as-me": "Sign as me", pay: "Pay", trade: "Swap and trade", "create-agents": "Create agents", "change-access": "Change who has access", message: "Send messages", "verify-identity": "Start an identity check", "log-out": "Log out devices", "security-settings": "Change security settings", "delete-account": "Delete the account", system: "System administration" });
const itemPermissions = Object.freeze(["read", "create", "modify", "delete"]);
const hasLevel = (scope) => scope?.format === 2;
const coversEverything = (scope) => hasLevel(scope) ? scope.everything === true : ["all-read", "all"].includes(scope.access);
export {
  agentPermissionNames,
  coversEverything,
  hasLevel,
  itemPermissions
};
