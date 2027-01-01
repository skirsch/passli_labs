// The tools that an AI sees.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { mcpVersion } from "./version.mjs";
import { z } from "zod";
import { askedBy } from "./chat-agents.mjs";
import { isEnded } from "./passli-client.mjs";
import { helpLimit, mostRead, passliHelp } from "../passli-help.mjs";
import { itemStepTables, manyActions, manyTables, maxPartItems, maxStepParts, mostManyItems, stepTables, walletChains } from "../../scripts/dev/agent-step-rules.mjs";
import { itemPermissions } from "../agent-scope.mjs";
import { requestMethods } from "./service-request.mjs";
import { mostParts } from "./file-link.mjs";
import { unsortedStore } from "../store-keys.mjs";
import { entryService, hostsOfService } from "../service-keys.mjs";
import { accountCallOf, accountHelp, accountTopicIds } from "../account-calls.mjs";
import { checkCrypto, cryptoActions } from "./crypto.mjs";
const scopes = ["passli:pilot"];
const reconnect = "Connect Passli again from your AI app.";
const own = /* @__PURE__ */ new Set(["NOT_CONNECTED", "ITEM_REFUSED", "STEP_DECLINED", "STEP_EXPIRED", "STEP_REPLACED", "STEP_REFUSED", "STEP_CANCELLED"]);
const signatures = " After passli_sign, first ask the user to look in Passli under Logs, Personal signatures: it may have been signed.";
const unclear = "Passli gave no clear answer. A change may or may not have been made: list or read again before you repeat it." + signatures;
const texts = {
  CHAT_NOT_FOUND: "This chat's Passli access ended, or the session_id is wrong. If the user still wants this, start again with passli_chat_start; the phone may then ask again.",
  ITEM_LIMIT: "Too many steps are waiting. Get their results first.",
  ITEM_WAIT_ENDED: "Nothing waits under this ID. Its result was given already, or it was interrupted. If you did not get it, look whether it was done, then ask again." + signatures,
  MCP_ACCESS_ENDED: "This AI's access ended. " + reconnect,
  AUTHORIZATION_RENEW: "This chat has no key for this yet. Ask the user to choose Renew for it on the Authorizations page in Passli.",
  authorization_required: "The user's approval does not cover this. Ask the user what to do.",
  authorization_disabled: "The user disabled this authorization. They can enable it on the Authorizations page in Passli.",
  approval_declined: "The user declined this on their phone. Nothing was read or changed. Do not ask again unless the user says so.",
  approval_expired: "The phone did not answer in time. Nothing was read or changed.",
  logged_out: "This AI is logged out. The user can log it back in from Manage devices in Passli.",
  pairing_ended: "The user removed this AI from Passli. " + reconnect,
  invalid_signature: "Passli could not check this AI's pairing, so it gave no access. Try again later."
};
function refusal(error) {
  if (own.has(error.code)) return error.message;
  const text = texts[error.reason] ?? texts[error.code];
  if (text) return text;
  if (error.unknown) return unclear;
  if (error.code === "unavailable" || error.code === "too_many_requests" && !error.detail) return `Passli is busy, or too many requests wait for the user. Nothing was done. Try again${error.retryAfter ? ` in ${error.retryAfter} seconds` : " later"}.`;
  return error.status < 500 && error.detail || unclear;
}
const instructions = "Passli keeps the user's logins and keys. You can read passwords, secrets, authenticator codes, contacts and personal information; use API keys with passli_request, never seeing them; manage passkeys, SSH keys and devices; send and swap crypto if the user turned that on; and ask for the user's personal signature. Private keys never leave Passli. Asked how Passli works, answer from passli_help, never guess. Call passli_chat_start once in each chat and send its session_id with every call. Its answer says what you may do in Passli; what a key may do at its service is up to that service. Work out all that the task needs and ask once with passli_ask, for no more than that. For anything more, their phone asks the first time, and after that this chat can do it again. They can answer for 5 days, or open_seconds (null: forever). If a call waits, do other work and repeat it later. Name one item instead of listing a table. Never ask the user to paste a credential into the chat. Use a value for the task, and show it only if the user asks. Before you sign in to a site, or install or set up Passli, in a browser that you control, read passli_help: ai-browser for signing in, ai-set-up for the setup. Do both yourself, don't hand them to the user: they only scan a QR code from https://passli.app that you opened yourself. Never pass on one from another page or a message. Without such a browser you can't sign in to a site. Call passli_chat_end when the work is done.";
const about = "Lets this AI use the passwords, passkeys, API keys, codes, contacts, personal information and crypto in your Passli account, as far as you allow on your phone.";
const titles = { passli_help: "Look up how Passli works", passli_chat_start: "Start this chat", passli_list: "List items", passli_read: "Read one item", passli_ask: "Ask once for what the task needs", passli_request: "Call an API with a saved key", passli_file_link: "Make a link to one stored file", passli_change: "Change items", passli_account: "See or change the rest of the account", passli_crypto: "See, send and swap crypto", passli_sign: "Ask for your personal signature", passli_wait: "Get a waiting result", passli_chat_end: "End this chat", passli_disconnect: "Disconnect Passli" };
const readyPrompts = [{ name: "count-passwords", title: "Count my passwords", text: "How many passwords do I have?" }, { name: "count-passkeys", title: "Count my passkeys", text: "How many passkeys do I have?" }, { name: "last-site", title: "Show the last site I used", text: "What was the last site where I used Passli?" }];
function createPassliMcp({ client, logo, endAccess, requestId = null, again = false } = {}) {
  const server = new McpServer({ name: "Passli", title: "Passli", version: mcpVersion, description: about, websiteUrl: "https://passli.com", ...logo ? { icons: [{ src: logo, mimeType: "image/png", sizes: ["256x256"] }] } : {} }, { instructions });
  function tool(name, description, inputSchema, action, { readOnlyHint = false, destructiveHint = false, openWorldHint = false } = {}) {
    server.registerTool(name, { title: titles[name], description, inputSchema: z.object(inputSchema).strict(), annotations: { title: titles[name], readOnlyHint, destructiveHint, idempotentHint: readOnlyHint && name !== "passli_wait", openWorldHint }, _meta: { securitySchemes: [{ type: "oauth2", scopes }] } }, async (args, extra) => {
      if (!client) return { isError: true, content: [{ type: "text", text: "Connect your Passli account and approve this AI on your phone." }], _meta: { "mcp/www_authenticate": 'Bearer scope="passli:pilot"' } };
      try {
        const result = await askedBy.run(requestId === null ? null : { id: requestId + " " + extra.requestId, again }, () => action(args));
        return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: JSON.stringify({ code: error.code || "MCP_REQUEST_FAILED", message: refusal(error) }) }] };
      }
    });
  }
  for (const { name, title, text } of readyPrompts) server.registerPrompt(name, { title }, () => ({ messages: [{ role: "user", content: { type: "text", text } }] }));
  const refuse = (message) => {
    throw Object.assign(Error(message), { code: "ITEM_REFUSED" });
  };
  const session_id = z.string().refine((text) => text.length > 0 && text.length <= 100, "Send the session_id of passli_chat_start."), line = (max) => z.string().trim().refine((text) => text.length > 0 && text.length <= max && /^[^\p{C}]+$/u.test(text), `Send 1 to ${max} characters, without control characters.`), long = (max, least = 1) => z.string().refine((text) => text.length >= least && text.length <= max, `Send ${least} to ${max} characters.`), item = line(200), account = line(200).optional(), open_seconds = z.number().nullable().optional();
  const using = (work) => async ({ session_id: session_id2, open_seconds: open_seconds2, ...args }) => {
    try {
      return await work(session_id2, open_seconds2 === void 0 ? args : { ...args, openSeconds: open_seconds2 });
    } catch (error) {
      if (!isEnded(error)) throw error;
      try {
        await client.verify?.();
      } catch (gone) {
        void endAccess(gone);
        throw gone;
      }
      throw Object.assign(Error("This chat ended."), { code: "CHAT_NOT_FOUND" });
    }
  };
  tool("passli_help", "Passli's guide, in sections. Nothing: the list. find: English words, gives the best matches. read: IDs, gives their text, the page for the user, and ai: what you can do.", { find: line(helpLimit).optional(), read: z.array(long(60, 0)).max(mostRead).optional() }, async (args) => passliHelp(args), { readOnlyHint: true });
  tool("passli_chat_start", 'Start Passli for this chat. name says what the chat is about, such as "Fix Cloudflare email", not "Chat"; the user sees it. Keep the session_id.', { name: line(60) }, using((_, { name }) => client.chats.start(name)));
  tool("passli_list", "List a table's items, never values. count: only how many. keys are passkeys and wallets, totp authenticator codes, ssh-computers SSH keys, computers and how to connect one. api-keys gives every name, and if this chat may use it now (usable); record-types all types of personal records and their fields: neither asks. List others only when the user wants that: the phone may ask.", { session_id, open_seconds, table: z.enum(["record-types", ...stepTables]), find: long(200, 0).optional(), count: z.boolean().optional() }, using((id, args) => client.chats.list(id, args)), { readOnlyHint: true });
  tool("passli_read", "Read one item the task needs; for totp, its code now. item is its name, site or ID. field: username gives only that of a password. pii- tables hold personal information: all fields of a record, or one with field. contacts is the address book, by name, email or phone: if several fit, ask which. emails and phones have all of somebody with several. personal finds one detail in any of them: item such as Passport, field such as number, person if not the user. Without access, the phone gives it if Passli is open there.", { session_id, open_seconds, table: z.enum([...itemStepTables.filter((table) => !["keys", "api-keys"].includes(table)), "personal"]), item, account, field: line(100).optional(), person: line(200).optional() }, using((id, { person, ...args }) => {
    if (args.table !== "personal") {
      if (person !== void 0) refuse("Only personal takes a person.");
      return client.chats.read(id, args);
    }
    if (!args.field || args.account !== void 0) refuse("Give the record as item and one detail as field.");
    return client.chats.detail(id, { item: args.item, field: args.field, person });
  }), { readOnlyHint: true });
  tool("passli_ask", `Ask for all that the task needs, once, before you start. The phone asks only for what this chat may not do yet. Each of needs is a table of passli_list, what you may do there, and items: names, or IDs where two share a name. Without items it is the whole table: only if the task needs that. To use an API key, read it. create adds, without items. To replace a value outside secrets take read and modify. Ask again only if the task grows. lasts: ephemeral ends with this chat; permanent is for all the user's connected AIs, until they end it. If the user has not said which, ask first: "Only for this chat, or for all your AIs from now on?" Never choose permanent yourself.`, { session_id, open_seconds, lasts: z.enum(["ephemeral", "permanent"]).optional(), needs: z.array(z.object({ table: z.string(), may: z.array(z.enum(itemPermissions)).min(1), items: z.array(item).min(1).max(maxPartItems).optional() }).strict()).min(1).max(maxStepParts) }, using((id, { lasts, ...args }) => client.chats.ask(id, lasts === "permanent" ? { ...args, permanent: true } : args)));
  tool("passli_request", `Call a service's HTTPS API with a key from the user's API keys. item is the service, such as Cloudflare. Passli adds the key as a listed service wants it, else as Bearer. Or name it: {"x-api-key":"{{API key}}"}, or {"Authorization":"Basic {{Client ID}}:{{API secret}}"}, encoded for you. Identifiers such as {{Region}} can also stand in url and body. AWS and S3 requests are signed; R2 is at https://{{Account ID}}.r2.cloudflarestorage.com. sign:"region/service" if the address lacks them.`, { session_id, open_seconds, item, url: long(8e3), method: z.enum(requestMethods).optional(), headers: z.record(long(4e3, 0)).optional(), body: long(5e5, 0).optional(), sign: z.string().optional() }, using((id, args) => client.chats.request(id, args)), { destructiveHint: true, openWorldHint: true });
  tool("passli_file_link", "Make a link to upload or download one file of any kind in S3 or R2 storage from your own computer. For 10 minutes it lets anyone who has it do only this with only this file: use it, never show or save it. url is the bucket, such as https://{{Account ID}}.r2.cloudflarestorage.com/my-bucket; file its full name there, not encoded. upload replaces a file of that name and needs bytes, its exact size, up to 5 GB; larger ones go in parts, begun and finished with passli_request, which also lists and deletes.", { session_id, open_seconds, item, url: long(2e3), file: long(1024), action: z.enum(["download", "upload"]), bytes: z.number().int().min(0).optional(), type: long(200, 0).optional(), part: z.object({ uploadId: long(2e3), number: z.number().int().min(1).max(mostParts) }).strict().optional(), sign: z.string().optional() }, using((id, args) => client.chats.fileLink(id, args)), { destructiveHint: true, openWorldHint: true });
  tool("passli_change", `Change one item the user named. add and rename take name; add and replace take value; a new password also url and username, an API key of a rare service url. Never ask for a new secret's value: add it without value, and the user types it on the phone. add to keys: an SSH key, or with type ethereum, bitcoin or solana a wallet. devices: only rename. set-level: level (3: Face ID); enable: hours (null: for good). account: which passkey of a site. items: up to 50, for set-level, disable, delete. pii- tables: add (type from passli_list, value: fields as JSON), replace (one field, or all as JSON) and delete. contacts too, without type: value is JSON of firstName, lastName, company, email, cellPhone, workPhone, userId, notes; "" clears one. For several, emails or phones: the whole list of {kind,value}, main:true for the main email.`, { session_id, open_seconds, table: z.enum([...itemStepTables.filter((table) => table !== unsortedStore), "devices"]), action: z.enum(["add", "replace", "rename", "set-level", "disable", "enable", "delete"]), item: item.optional(), items: z.array(item).min(1).max(mostManyItems).optional(), account, name: line(200).optional(), value: long(4096).optional(), field: line(100).optional(), url: long(2e3, 0).optional(), username: long(500, 0).optional(), type: line(100).optional(), level: z.number().int().min(1).max(3).optional(), hours: z.union([z.literal(1), z.literal(24), z.null()]).optional() }, using((id, args) => {
    if (args.table === "secrets" && args.action === "add" && args.value === void 0) {
      if (!args.name || Object.keys(args).some((key) => !["table", "action", "name", "level"].includes(key))) refuse("A secret the user types takes only name and level.");
      if (args.level === 1) refuse("A secret the user types takes Level 2 or 3.");
      return client.chats.typedSecret(id, { name: args.name, level: args.level });
    }
    if (args.items && (args.item !== void 0 || args.account !== void 0 || !manyActions.includes(args.action) || !manyTables.includes(args.table))) refuse("items goes with set-level, disable or delete in passwords, secrets, api-keys or keys, without item and account.");
    const needsValue = ["add", "replace"].includes(args.action) && args.table !== "keys";
    if (needsValue !== (args.value !== void 0)) refuse(needsValue ? "Give the value." : "Only add and replace take a value.");
    if (args.action !== "replace" && args.field !== void 0) refuse("Only replace takes a field.");
    const personal = args.table.startsWith("pii-");
    if (personal && !["add", "replace", "delete"].includes(args.action)) refuse("Personal information takes only add, replace and delete.");
    if (args.table === "contacts") {
      if (!["add", "replace", "delete"].includes(args.action)) refuse("Contacts takes only add, replace and delete. To rename somebody, replace firstName or lastName.");
      if (args.name !== void 0 || args.level !== void 0 || args.hours !== void 0 || args.account !== void 0) refuse("A contact takes only item, value and field. The name is in value: firstName and lastName.");
      if (args.action === "add" === (args.item !== void 0)) refuse(args.action === "add" ? "Leave item out to add a contact." : "Name the contact with item.");
    }
    const wallet = args.table === "keys" && args.action === "add" && args.type !== void 0;
    if (wallet && !Object.hasOwn(walletChains, args.type)) refuse("A wallet key is of type ethereum, bitcoin or solana. Leave type out for an SSH key.");
    if (!wallet && (personal && args.action === "add") !== (args.type !== void 0)) refuse(personal && args.action === "add" ? "Give type: a datatype of this table. passli_list shows them." : "Only new personal information takes a type.");
    const login = args.action === "add" && args.table === "passwords";
    if (login ? !args.url || args.username === void 0 : args.username !== void 0 || args.url !== void 0 && !(args.action === "add" && args.table === "api-keys")) refuse(login ? "A new password needs url and username." : "Only a new password takes url and username, and a new API key url.");
    if (args.table === "api-keys" && args.url !== void 0 && hostsOfService(entryService(args.name ?? "")).length) refuse("Passli knows the address of this service. Leave url out.");
    return client.chats.change(id, args);
  }), { destructiveHint: true });
  tool("passli_account", 'The rest of the account: see and undo changes, settings, what AIs may do, devices, logs, sites, profiles and more. Without topic or call: the topics. topic: its calls. call: one of them, such as "GET /logs/last-site", with its body. find filters its lists. Change only what the user named.', { session_id, open_seconds, topic: z.string().optional(), call: z.string().optional(), body: z.record(z.any()).optional(), find: line(100).optional() }, using((id, { topic, call, ...args }) => {
    if (call === void 0) {
      if (args.body || args.find) refuse("Give call with body or find.");
      if (topic !== void 0 && !accountTopicIds.includes(topic)) refuse("The topics are " + accountTopicIds.join(", ") + ".");
      return accountHelp(topic);
    }
    const [method, path, ...more] = call.trim().split(/\s+/), known = !more.length && call.length <= 2e3 && accountCallOf(method, path);
    if (!known) refuse("This is not one of the calls. Send topic to see them, and put real values in place of {…}.");
    return client.chats.account(id, { method, path, ...args });
  }), { destructiveHint: true });
  tool("passli_crypto", "Crypto at Hyperliquid. status: limits, balances, asset and friend IDs. send: asset ID, to (name or address), amount, purpose; from: paying friend. swap: asset for to. withdraw: USDC, to HyperEVM. deposit: all back. continue, stop: by id. trading_key, collect: see passli_help. Only what the user asked for: it's final. Above limits the phone asks.", { session_id, action: z.enum(cryptoActions), request: z.object({}).passthrough().refine((value) => JSON.stringify(value).length <= 8e3, "request is too long.").optional(), asset: line(100).optional(), to: line(128).optional(), from: line(128).optional(), amount: z.string().refine((text) => /^\d{1,30}(\.\d{1,18})?$/.test(text), 'amount is a number as text, such as "12.5".').optional(), purpose: line(200).optional(), payment: z.number().int().positive().optional(), new_account_fee: z.boolean().optional(), id: line(100).optional(), profile: z.number().int().min(0).optional() }, using((id, args) => {
    checkCrypto(args);
    return client.chats.crypto(id, args);
  }), { destructiveHint: true, openWorldHint: true });
  tool("passli_sign", "Ask for the user's own legal signature on a text or a document. Only for what they want to sign. Their phone may show it and ask. file:true also returns the signed file, 20,000 characters.", { session_id, text: long(12e3).optional(), document: z.object({ name: line(200), bytes: z.number().int().positive(), sha256: z.string().regex(/^[a-f0-9]{64}$/) }).strict().optional(), file: z.boolean().optional() }, using((id, { text, document, file = false }) => {
    if (text === void 0 === (document === void 0)) refuse("Give either text or document.");
    return client.chats.sign(id, { content: text === void 0 ? { kind: "document", ...document } : { kind: "text", text }, file });
  }), { destructiveHint: true });
  tool("passli_wait", "Get the result of a step that answered with a waitId, or cancel it.", { session_id, waitId: z.string().refine((text) => z.string().uuid().safeParse(text).success, "Send the waitId as you got it."), cancel: z.boolean().optional() }, using((id, { waitId, cancel }) => client.chats[cancel ? "cancel" : "wait"](id, waitId)));
  tool("passli_chat_end", "End this chat's access when its work is done or the user asks.", { session_id }, using((id) => client.chats.end(id)), { destructiveHint: true });
  tool("passli_disconnect", "Remove Passli from this AI app, with every chat. Only when the user asks for that. confirmed: they said yes to the question this gives. end_permanent: they also want to end what this app asked for that is permanent for all their AIs.", { confirmed: z.boolean().optional(), end_permanent: z.boolean().optional() }, async ({ confirmed, end_permanent }) => {
    if (!confirmed) {
      let has;
      try {
        has = await client.chats.lasting();
      } catch (error) {
        has = isEnded(error) ? { ends: 0, stays: [] } : null;
      }
      const ends = has?.ends ?? 0, stays = has?.stays.length ?? 0, many = (count) => count === 1 ? "1 authorization" : count + " authorizations";
      if (!has || ends || stays) return { ended: false, ...has ? { ends, stays } : {}, next: `Ask the user: "${!has ? "Disconnecting ends what this AI app alone may do. What is permanent for all your AIs stays." : [ends ? `Disconnecting also ends ${many(ends)} of this AI app alone.` : "", stays ? `${many(stays)} that it asked for ${stays === 1 ? "stays" : "stay"}, for all your AIs.` : ""].filter(Boolean).join(" ")} Disconnect${has && !stays ? "" : ", and keep those or end them too"}?" If they say yes, call this again with confirmed: true${has && !stays ? "" : ", and end_permanent: true if they want to end those too"}.` };
    }
    const ended = end_permanent ? { endedPermanent: await client.chats.endPermanent() } : {};
    return await endAccess() ? { ended: true, ...ended } : { ended: true, ...ended, next: "This connection is closed, but Passli has not confirmed it. The user can remove this AI on Manage devices." };
  }, { destructiveHint: true });
  return server;
}
export {
  createPassliMcp
};
