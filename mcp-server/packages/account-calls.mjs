// The calls of Passli's public API that an AI can make about the account, and what each takes.
const levels = "1, 2 or 3";
const revision = "revision from the list";
const later = "If it answers with a request, the phone decides: see it with GET /access-requests/{request}.";
const c = (call, phone, about, hides) => Object.freeze({ call, phone, about, ...hides ? { hides } : {} });
const proxy = ["controlToken", "enrollment"];
const accountTopics = Object.freeze({
  changes: { about: "What changed in the account, who did it, and undoing it", calls: [
    c("GET /changes", "see what changed in your account", "The newest changes first. ?limit= up to 200, ?by= (an ID of /changes/by), ?agents=true adds the agents it made, ?cursor= from the last answer."),
    c("GET /changes/by", "see who changed your account", "Every device and AI agent that changed something."),
    c("POST /changes/of-item", "see the changes of an item", "{item, limit?, cursor?}: all changes of one item; item is the text from the list."),
    c("POST /changes/details", "see the details of a change", "{change}: before, after and now. Values of passwords and secrets are never shown."),
    c("POST /changes/preview", "see what undoing changes would do", "{changes:[…]} from the list, or {by or item, until: the time of the newest change you were shown}. Also keepAdded:true, and earlier:true to put back items that changed again since. Says what an undo would do. Always do this first, and tell the user."),
    c("POST /changes/undo", "undo changes", "The same body as the preview.")
  ] },
  preferences: { about: "Currency, approval levels, payment limit, history, contact, public description", calls: [
    c("GET /preferences", "see your preferences", "Display currency, history, new sites."),
    c("PATCH /preferences", "change your preferences", "{displayCurrency}, such as EUR."),
    c("GET /security-settings", "see your security settings", "approvals: the approval level of each kind of action, the daily payment limit and times. Also time zone and limits for new devices."),
    c("PATCH /security-settings", "change your security settings", "{approvals: the whole table as GET gave it, with your changes}, spendTimeZone, remoteSessionMinutes, remoteDailyLimitUsd or remoteLoginLimit."),
    c("GET /preferences/history", "see how long history is kept", ""),
    c("PUT /preferences/history", "change how long history is kept", "{paymentsDays?, loginDays?}. A shorter time erases older history for good: ask the user first."),
    c("GET /preferences/contact", "see how Passli can reach you", ""),
    c("PUT /preferences/contact", "change how Passli can reach you", "{email, phone}"),
    c("GET /account/description", "see your public description", ""),
    c("PUT /account/description", "change your public description", "{description}"),
    c("PUT /preferences/new-site-profile", "choose the profile for new sites", "{profile: its number}")
  ] },
  authorizations: { about: "What AI apps and chats may do; ending or changing that", calls: [
    c("GET /access/agents", "see what your AI apps may do", "Every AI app and agent, and its authorizations. An endsAt in the year 2200 is no end of its own."),
    c("GET /access/ended-agents", "see AI agents that ended", ""),
    c("POST /access/authorizations/revoke", "end authorizations", "{ids}. For good."),
    c("POST /access/authorizations/disable", "disable authorizations", "{ids}. Can be enabled again."),
    c("POST /access/authorizations/{id}/enable", "enable an authorization", "{version, hours: 1, 24 or null}. " + later),
    c("PUT /access/authorizations/{id}", "change an authorization", "Not for chosen items: end that one and ask anew. {version, grant: the whole authorization with your changes: format 2, level, may, everything, tables, entries, maxAgents, spending, expiresAt}. " + later),
    c("POST /access/authorizations", "give an AI agent an authorization", "{agent, grant}. " + later),
    c("PUT /access/authorizations/{id}/lasting", "change whether an authorization is permanent", "{version, permanent}: true is for all connected AIs until the user ends it; only if canBe in the list says so, and the user chose it. " + later),
    c("PUT /access/agents/{id}/shared", "change whether an AI app gets what is permanent for all", "{shared}. " + later),
    c("PUT /access/agents/{id}/end", "change when an AI agent ends", "{unusedDays, endsAt}. Only sooner."),
    c("PUT /access/agents/{id}/waiting-requests", "change how many requests an AI agent may leave waiting", "{most}. Only fewer."),
    c("POST /access/agents/{id}/end", "end an AI agent", "One that another agent made, such as a chat."),
    c("DELETE /access/agents/{id}", "remove an AI app", "One that the user connected. It loses all access."),
    c("GET /access-requests/{id}", "see a request", "The state of a request that one of these calls answered with.")
  ] },
  devices: { about: "Paired browsers, phones and computers: log out, disable, remove, limits", calls: [
    c("GET /devices", "see your devices", "Browsers have session, which logging one out needs, and whether they are logged in."),
    c("POST /devices/{id}/log-out", "log out a device", "A browser. {session} from the list."),
    c("POST /devices/{id}/log-in", "let a device log in again", "{session}. The phone always asks."),
    c("POST /devices/{id}/disable", "disable a device", "For a lost or stolen one: it can do nothing until it is enabled."),
    c("POST /devices/{id}/enable", "enable a device", "The phone always asks."),
    c("DELETE /devices/{id}", "remove a device", "It must be paired again."),
    c("PUT /devices/{id}/settings", "change the settings of a device", "{name, allowedDomains?, loginLimit?, sessionMinutes?}. Always with name; what you leave out stays. The last two are for temporary browsers.")
  ] },
  logs: { about: "The last site used, activity, logins, phone requests, failed approvals, system status, storage, backups", calls: [
    c("POST /logs/search", "see your activity", "{types?, device?, outcome?, since?, cursor?}. {} gives the newest."),
    c("GET /logs/last-site", "see the last site where you used Passli", "site, at and how. Say it in the words of how, and tell the user the notes."),
    c("GET /logs/logins", "see your logins", "?device= limits it to one."),
    c("GET /logs/phone-requests", "see what your phone was asked", ""),
    c("GET /logs/failed-approvals", "see approvals that failed", ""),
    c("POST /logs/failed-approvals/read", "mark failed approvals as read", "{ids}"),
    c("GET /system-status", "see Passli's status message", ""),
    c("POST /system-status/read", "dismiss Passli's status message", "{revision}"),
    c("GET /technical-records/storage", "see how much storage your account uses", ""),
    c("GET /backups", "see the names and dates of your backups", "Never what is in them.")
  ] },
  sites: { about: "Sites the user signs in to with Passli: level, profile, stop sharing with one", calls: [
    c("GET /sites", "see the sites you use", ""),
    c("PUT /sites/{id}/level", "change the level of a site", `{level: ${levels}, revision}`),
    c("PUT /sites/{id}/profile", "change the profile of a site", "{profile: its number}"),
    c("DELETE /sites/{id}/personal-information", "stop sharing with a site", "Takes back what the site may get."),
    c("DELETE /sites/{id}", "forget a site", "")
  ] },
  profiles: { about: "Profiles, such as Personal and Work", calls: [
    c("GET /profiles", "see your profiles", ""),
    c("POST /profiles", "add a profile", "{name, description?, copyFrom?: a number}"),
    c("PUT /profiles/{id}", "change a profile", "{name, description}"),
    c("DELETE /profiles/{id}", "archive a profile", "It can be restored."),
    c("POST /profiles/{id}/restore", "restore a profile", "")
  ] },
  "login-keys": { about: "Passkeys and security keys that log in to Passli itself", calls: [
    c("GET /login-passkeys", "see your login passkeys", ""),
    c("PATCH /login-passkeys/{id}", "rename a login passkey", "{name}"),
    c("PUT /login-passkeys/{id}/level", "change the level of a login passkey", `{level: ${levels}}`),
    c("POST /login-passkeys/{id}/disable", "disable a login passkey", "Check first that the user has another way to log in."),
    c("POST /login-passkeys/{id}/enable", "enable a login passkey", ""),
    c("DELETE /login-passkeys/{id}", "delete a login passkey", "Check first that the user has another way to log in."),
    c("GET /security-keys", "see your security keys", ""),
    c("PATCH /security-keys/{id}", "rename a security key", "{name, description}"),
    c("DELETE /security-keys/{id}", "remove a security key", "Check first that the user has another way to log in.")
  ] },
  ssh: { about: "SSH keys and the computers that use them", calls: [
    c("GET /ssh/keys", "see your SSH keys", ""),
    c("PUT /ssh/keys/{id}", "change an SSH key", "{name?, description?, hostnames?, allowForwarding?}"),
    c("POST /ssh/keys/{id}/disable", "disable an SSH key", ""),
    c("POST /ssh/keys/{id}/enable", "enable an SSH key", ""),
    c("POST /ssh/keys/{id}/replace", "replace an SSH key with a new one", "{name}. Gives the new public key."),
    c("DELETE /ssh/keys/{id}", "delete an SSH key", "For good."),
    c("DELETE /ssh/keys/{id}/computers/{computer}", "stop a computer from using an SSH key", "")
  ] },
  "sign-in-apps": { about: "The user's own apps that sign in with Passli (OIDC), and reverse proxies. The user adds an app, or makes a new secret, on the page", calls: [
    c("GET /sign-in-apps", "see your sign-in apps", ""),
    c("PUT /sign-in-apps/{id}/redirect-uris", "change the addresses of a sign-in app", `{${revision}, redirectUris: all of them}`),
    c("DELETE /sign-in-apps/{id}", "delete a sign-in app", "?revision="),
    c("GET /reverse-proxies", "see your reverse proxies", "", proxy),
    c("PUT /reverse-proxies/{id}", "change a reverse proxy", `{${revision}, and what changes of name, origin, hostnames, level, sessionMinutes, enabled, allowedAccounts}`, proxy),
    c("POST /reverse-proxies/{id}/disable", "disable a reverse proxy", "{revision}", proxy),
    c("POST /reverse-proxies/{id}/enable", "enable a reverse proxy", "{revision}", proxy),
    c("POST /reverse-proxies/{id}/expire-sessions", "log everyone out of a reverse proxy", "{revision}", proxy),
    c("POST /reverse-proxies/{id}/reset-denied-pages", "reset the denied pages of a reverse proxy", "{revision}", proxy),
    c("DELETE /reverse-proxies/{id}", "delete a reverse proxy", "?revision="),
    c("POST /logs/reverse-proxies", "see who used your reverse proxies", "{limit?, cursor?}")
  ] },
  crypto: { about: "Crypto addresses and history. To see balances, send or swap, use passli_crypto", calls: [
    c("GET /crypto/limits", "see whether it may pay", "Whether the user turned crypto on for this AI, its limits in dollars and what is left."),
    c("GET /crypto/balances", "see your crypto balances", "?profile= a number"),
    c("GET /crypto/addresses", "see your crypto addresses", "?profile="),
    c("GET /crypto/swap-options", "see what can be swapped", "?profile="),
    c("POST /crypto/recipients/search", "look up a crypto recipient", "{to: a Passli name or an address, profile?}"),
    c("GET /crypto/transactions", "see your payments and swaps", ""),
    c("POST /crypto/history", "see your crypto history", "{assets?, profile?}")
  ] },
  senders: { about: "The user’s friends, who may message and call the user and share with them, and the blocklist. Messages themselves are on the page", calls: [
    c("GET /people", "see your friends and blocklist", "approved, waiting for the user's answer, asked and blocked."),
    c("POST /people", "send someone a friend request", "{to: their account name}"),
    c("POST /people/{person}/withdraw", "take back a friend request", ""),
    c("POST /people/{person}/accept", "accept a friend request", ""),
    c("POST /people/{person}/refuse", "decline a friend request, which blocks them", ""),
    c("POST /people/{person}/spam", "block someone", ""),
    c("POST /people/{person}/allow", "unblock someone", ""),
    c("DELETE /people/{person}", "remove a friend", "")
  ] }
});
for (const topic of Object.values(accountTopics)) Object.freeze(Object.freeze(topic).calls);
const accountTopicIds = Object.freeze(Object.keys(accountTopics));
const all = Object.values(accountTopics).flatMap(({ calls }) => calls).map((entry) => {
  const [method, path] = entry.call.split(" ");
  return { ...entry, method, match: new RegExp("^" + path.replace(/\{\w+\}/g, "[A-Za-z0-9_:@-]+") + "$") };
});
const accountCallOf = (method, path) => typeof path === "string" ? all.find((entry) => entry.method === method && entry.match.test(path.split("?")[0])) : void 0;
const accountHelp = (topic) => topic === void 0 ? { topics: Object.fromEntries(accountTopicIds.map((id) => [id, accountTopics[id].about])), next: "Send topic for its calls." } : { calls: Object.fromEntries(accountTopics[topic].calls.map(({ call, about }) => [call, about])), next: "Send one as call, with real values in place of {…}, and its body. IDs and revisions come from the lists." };
export {
  accountCallOf,
  accountHelp,
  accountTopicIds
};
