#!/usr/bin/env node
// The command passli: your .env file encrypted, with its key in Passli.
import { existsSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { environmentWith, runProgram, sshHelper } from "./run-program.mjs";
import { cliVersion } from "./version.mjs";
import { computer, forgetComputer, openKeys, pairComputer } from "./keys.mjs";
import { isEnded } from "../mcp/passli-client.mjs";
import { inGit, isFile, isLink, plain, textOfFile, writeFile, writePrivate } from "./project.mjs";
import { closed, forEditing, headOf, keyText, keysIn, looksSealed, newKey, opened, plainIn } from "./env-file.mjs";
import { namesOf, notesOn, read, valuesOf, withValue, without } from "./env-text.mjs";
import { typedHidden } from "./hidden-input.mjs";
const help = `passli encrypts your .env file and keeps its key in Passli.

  passli setup                 connects this computer: scan, approve, done
  passli encrypt               encrypts the values in .env, or closes it again
  passli run -- npm start      starts a program with the values
  passli decrypt               opens .env for editing
  passli add NAME              adds or replaces a value, typed or from a file: < FILE
  passli delete NAME           takes one out
  passli list                  shows the names
  passli level 1|2|3           1: this computer opens it. 2 and 3: your phone asks
  passli key download [FILE]   gives you the key, for when Passli is down
  passli key change            encrypts the file with a new key
  passli lock | unlock         closes Passli on this computer. Your phone opens it
  passli remove                disconnects this computer

  --file .env.production       another file than .env
  --key-file FILE              takes the key from a file and not from Passli

https://passli.app/manual/secrets/env-files`;
const tell = (text) => process.stderr.write(text + "\n");
const stop = (message) => {
  throw Error(message);
};
const count = (number, one) => `${number} ${one}${number === 1 ? "" : "s"}`;
const leveled = (level2) => ({ 1: "Level 1: this computer opens the file without asking.", 2: "Level 2: your phone asks. There you choose for how long.", 3: "Level 3: your phone asks. There you choose for how long." })[level2];
const stops = ["SIGINT", "SIGTERM", "SIGHUP"];
async function withPassli(work) {
  const keys = await openKeys({ tell });
  let over = false, doing;
  const interrupted = () => {
    if (over) process.exit(130);
    over = true;
    process.exitCode = 130;
    void Promise.race([Promise.allSettled([keys.stop(), doing]), new Promise((done) => {
      setTimeout(done, 5e3);
    })]).then(() => leave(130));
  };
  for (const signal of stops) process.on(signal, interrupted);
  try {
    doing = work(keys);
    return await doing;
  } finally {
    if (over) await new Promise(() => {
    });
    for (const signal of stops) process.off(signal, interrupted);
    keys.close();
  }
}
async function keyOf({ key: id }, { keyFile }) {
  const text = keyFile ? textOfFile(keyFile).text : process.env.PASSLI_KEY;
  if (!text) return withPassli((keys) => keys.read(id));
  return keysIn(text).get(id) ?? stop(`${keyFile ? plain(keyFile) : "PASSLI_KEY"} has no key ${id.slice(0, 8)}, which this file needs.`);
}
function load(file) {
  if (!isFile(file)) stop(`There is no ${file} in this folder.`);
  const now = textOfFile(file);
  return { ...now, head: headOf(now.text) };
}
const loadEncrypted = (file) => {
  const now = load(file);
  return now.head ? now : stop(`${file} isn't encrypted yet. Type: passli encrypt${flag(file)}`);
};
const flag = (file) => file === ".env" ? "" : ` --file ${file}`;
const what = ({ names, comments }) => [...names, ...comments ? [count(comments, "comment")] : []].join(", ");
const sayOpen = (file) => tell(`${file} is open: its values are on the disk. Close it with: passli encrypt${flag(file)}`);
async function encrypt(file, options) {
  const now = load(file), { text, head } = now;
  if (head) {
    const plainOnes = plainIn(text);
    if (!head.open && !plainOnes.names.length && !plainOnes.comments) {
      tell(`${file} is encrypted already.`);
      return 0;
    }
    const key = await keyOf(head, options);
    if (!head.open) opened(text, key);
    writeFile(file, now, closed(text, key));
    tell(head.open ? `${file} is encrypted again, with the same key.` : `Encrypted in ${file}: ${what(plainOnes)}`);
    return 0;
  }
  const names = namesOf(text);
  if (isLink(file)) stop(`${file} is a link to another file. Name the file itself.`);
  if (!names.length) stop(`${file} has no NAME=value in it.`);
  const made = newKey(), level2 = options.level ?? 1, ids = { file: newKey().id, key: made.id }, next = closed(text, made.key, ids);
  if (opened(next, made.key) !== text) stop("This file can't be encrypted and come back the same. Nothing was changed.");
  tell(`${count(names.length, "name")} in ${file}:
  ${names.join("\n  ")}`);
  for (const { line, name: name2, says } of notesOn(text)) tell(`  Line ${line}${name2 ? ", " + name2 : ""}: ${says}`);
  const name = await withPassli((keys) => keys.save(made, { path: file, level: level2 }));
  writeFile(file, now, next);
  if (opened(textOfFile(file).text, made.key) !== text) stop(`The disk gave back something else. The key is in Passli: "${name}".`);
  tell(`${file} is encrypted. Its key is in Passli: "${name}".
${leveled(level2)}`);
  const git = inGit(file);
  if (git?.names.length) tell(`Git's history has these in the open, so change them at their services: ${git.names.join(", ")}`);
  tell(`Start your program with: passli run${flag(file)} -- PROGRAM`);
  return 0;
}
async function decrypt(file, options) {
  const now = loadEncrypted(file);
  if (now.head.open) {
    sayOpen(file);
    return 0;
  }
  const key = await keyOf(now.head, options);
  writeFile(file, now, forEditing(now.text, key));
  tell(`${file} is open. Edit it, then close it with: passli encrypt${flag(file)}`);
  const git = inGit(file);
  if (git && !git.ignored) tell(`Git doesn't ignore ${file}, so close it before you commit.`);
  return 0;
}
async function run(program, file, options) {
  if (!program.length) stop("Say what to start: passli run -- npm start");
  const now = load(file), { text, head } = now;
  let values = text;
  if (!head) tell(`${file} isn't encrypted yet. Type: passli encrypt${flag(file)}`);
  else if (head.open) {
    sayOpen(file);
    values = opened(text);
  } else {
    const key = await keyOf(head, options), plainOnes = plainIn(text);
    values = opened(text, key);
    if (plainOnes.names.length || plainOnes.comments) try {
      writeFile(file, now, closed(text, key));
      tell(`Encrypted in ${file}: ${what(plainOnes)}`);
    } catch (error) {
      tell(`In the open in ${file}: ${what(plainOnes)}. ${error.message}`);
    }
  }
  const outside = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PASSLI_KEY")), { env, kept } = environmentWith(valuesOf(values, outside), outside);
  if (kept.length) tell(`Taken from this terminal and not from ${file}: ${kept.join(", ")}`);
  return runProgram(program, env);
}
async function change(file, options, work, same) {
  const now = loadEncrypted(file), { text, head } = now, top = text.slice(0, text.length - head.body.length), next = (top.endsWith("\n") ? top : top + "\n") + work(head.body);
  if (head.open) {
    same(opened(text), opened(next));
    writeFile(file, now, next);
    return;
  }
  const key = await keyOf(head, options), whole = closed(next, key);
  same(opened(text, key), opened(whole, key));
  writeFile(file, now, whole);
}
async function add(given, more, file, options) {
  const at = (given ?? "").indexOf("="), name = at < 0 ? given : given.slice(0, at);
  if (more.length) stop('A value with spaces needs quotes around it: passli add "NAME=two words"');
  if (!/^[\w.-]+$/.test(name ?? "")) stop("A name has letters, digits, _, - and . only. Type: passli add NAME");
  const { text, head } = loadEncrypted(file);
  if (head.open) {
    opened(text);
    sayOpen(file);
  }
  let value;
  if (at >= 0) {
    value = given.slice(at + 1);
    tell("Your terminal's history keeps this value. Without it there, type: passli add " + name);
  } else if (process.stdin.isTTY) {
    value = await typedHidden(`${name}: `);
    if (!value) stop(`No value came in, so nothing was changed. For an empty one, type: passli add ${name}=`);
  } else {
    const parts = [];
    for await (const part of process.stdin) parts.push(part);
    if (!parts.length) stop("No value came in, so nothing was changed.");
    try {
      value = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts)).replace(/\r?\n$/, "");
    } catch {
      stop("This value isn't text in UTF-8.");
    }
  }
  if (looksSealed(value)) stop("This value looks like one that passli has encrypted already, so nothing was changed.");
  let had;
  await change(file, options, (body) => {
    had = namesOf(body).includes(name);
    return withValue(body, name, value);
  }, (before, after) => {
    const others = (text2) => JSON.stringify(read(text2).entries.filter((entry) => entry.name !== name).map((entry) => [entry.name, entry.raw]));
    if (others(before) !== others(after) || !read(after).entries.some((entry) => entry.name === name)) stop("A quote in this file isn't closed, so this would change another value. Nothing was changed. Type: passli decrypt, and close the quote.");
  });
  tell(`${name} is ${had ? "replaced" : "added"}.`);
  return 0;
}
function remove(name, file) {
  const now = loadEncrypted(file), { text, head } = now;
  if (!namesOf(head.body).includes(name)) stop(`${file} has no ${plain(name)}.`);
  writeFile(file, now, text.slice(0, text.length - head.body.length) + without(head.body, name));
  tell(`${name} is out.`);
  if (head.open) sayOpen(file);
  return 0;
}
function list(file) {
  const { text, head } = load(file);
  process.stdout.write(namesOf(head ? head.body : text).map((name) => name + "\n").join(""));
  const plainOnes = plainIn(text);
  if (!head) tell(`${file} isn't encrypted yet. Type: passli encrypt${flag(file)}`);
  else if (head.open) sayOpen(file);
  else if (plainOnes.names.length || plainOnes.comments) tell(`In the open: ${what(plainOnes)}. Type: passli encrypt${flag(file)}`);
  return 0;
}
async function level(wanted, file) {
  const { head } = loadEncrypted(file);
  if (wanted === void 0) {
    tell(leveled((await withPassli((keys) => keys.entry(head.key))).level));
    return 0;
  }
  const to = levelOf(wanted);
  await withPassli((keys) => keys.setLevel(head.key, to));
  tell(leveled(to));
  return 0;
}
async function changeKey(file, options) {
  const now = loadEncrypted(file), { text, head } = now;
  if (head.open) stop(`${file} is open. First type: passli encrypt${flag(file)}`);
  const given = await keyOf(head, options), plainText = opened(text, given), made = newKey();
  let level2 = options.level;
  const name = await withPassli(async (keys) => {
    level2 ??= (await keys.entry(head.key).catch((error) => {
      if (error.code === "NO_KEY") return null;
      throw error;
    }))?.level ?? 1;
    return keys.save(made, { path: file, level: level2 });
  });
  const next = closed(forEditing(text, given), made.key, { file: head.file, key: made.id });
  if (opened(next, made.key) !== plainText) stop("The file didn't come back the same. Nothing was changed.");
  writeFile(file, now, next);
  tell(`${file} has a new key: "${name}".
${leveled(level2)}
The old key ${head.key.slice(0, 8)} stays in Passli until you delete it there, because it opens older copies of this file.
If somebody has the old key, change the values too: an old copy still opens with it.`);
  return 0;
}
async function downloadKey(to, file, options) {
  const { head } = loadEncrypted(file);
  if (to !== void 0 && existsSync(to)) stop(`${to} is there already.`);
  const line = keyText({ id: head.key, key: await keyOf(head, options) }) + "\n";
  if (to === void 0) process.stdout.write(line);
  else {
    writePrivate(to, line);
    tell(`The key is in ${to}.`);
    const git = inGit(to);
    if (git && !git.ignored) tell(`Git doesn't ignore ${to}. Keep it somewhere else.`);
  }
  tell(`With it the file opens without Passli: passli run${flag(file)} --key-file FILE -- PROGRAM`);
  return 0;
}
async function setup(more) {
  const status = pairComputer(more);
  if (status !== 0) return status;
  tell("\nNow go to your project and type: passli encrypt");
  return 0;
}
async function disconnect() {
  let confirmed;
  try {
    confirmed = await (await openKeys({ tell })).remove();
  } catch (error) {
    if (!isEnded(error)) throw error;
    confirmed = forgetComputer() && !error.onlyHere;
  }
  tell(confirmed ? "This computer is disconnected from Passli. Your keys are still in Passli." : "The keys of this computer are gone. Remove the device in Passli too, under Paired devices.");
  return 0;
}
const levelOf = (text) => ["1", "2", "3"].includes(text) ? Number(text) : stop("A level is 1, 2 or 3.");
function optionsOf(given) {
  const at = given.indexOf("--"), own = at < 0 ? [...given] : given.slice(0, at), program = at < 0 ? null : given.slice(at + 1), options = {}, words2 = [];
  const first = own[0] === "run" && program === null, named = { "--file": "file", "--key-file": "keyFile", "--level": "level" };
  while (own.length) {
    const word = own.shift();
    if (first && words2.length > 1 || words2[0] === "setup") {
      words2.push(word);
      continue;
    }
    if (Object.hasOwn(named, word)) {
      const value = own.shift() ?? stop(`Say what comes behind ${word}.`);
      options[named[word]] = word === "--level" ? levelOf(value) : value;
    } else if (/^--?\w/.test(word) && !["--help", "-h", "--version"].includes(word)) stop(`Unknown: ${word}. Type passli to see what there is.`);
    else words2.push(word);
  }
  return { words: words2, program, options };
}
async function main(given) {
  if (["ssh", "ssh-agent"].includes(given[0])) return runProgram([sshHelper() ?? stop(`passli ${given[0]} comes with Passli's SSH helper. Get it here: https://passli.app/manual/servers/ssh-setup`), ...given.slice(given[0] === "ssh" ? 0 : 1)], process.env);
  const { words: [what2, ...words2], program, options } = optionsOf(given), file = options.file ?? ".env";
  if ([void 0, "help", "--help", "-h"].includes(what2)) {
    process.stdout.write(help + "\n");
    return 0;
  }
  if (what2 === "version" || what2 === "--version") {
    process.stdout.write(cliVersion + "\n");
    return 0;
  }
  if (what2 === "setup") return setup(words2);
  if (what2 === "remove") return disconnect();
  if (what2 === "encrypt") return encrypt(words2[0] ?? file, options);
  if (what2 === "decrypt") return decrypt(words2[0] ?? file, options);
  if (what2 === "run") return run(program ?? words2, file, options);
  if (what2 === "add") return add(words2[0], words2.slice(1), file, options);
  if (what2 === "delete") return remove(words2[0] ?? stop("Type: passli delete NAME"), file);
  if (what2 === "list") return list(file);
  if (what2 === "level") return level(words2[0], file);
  if (what2 === "key" && words2[0] === "download") return downloadKey(words2[1], file, options);
  if (what2 === "key" && words2[0] === "change") return changeKey(file, options);
  if (what2 === "key") stop("Type: passli key download, or passli key change");
  if (what2 === "lock") {
    await withPassli((keys) => keys.lock());
    tell(`Passli is locked on ${computer}. Open it with: passli unlock`);
    return 0;
  }
  if (what2 === "unlock") {
    tell(await withPassli((keys) => keys.unlock()) ? "Passli is open again." : "Passli isn't locked on this computer.");
    return 0;
  }
  stop(`passli has no command ${plain(what2)}. Type passli to see what there is.`);
}
const words = { OPERATION_APPROVAL_UNAVAILABLE: "This approval was for one time and is used. Type it again.", KEY_DISABLED: "This key is disabled in Passli. Enable it there, under Secrets.", SHARE_ITEM_DISABLED: "This key is disabled in Passli. Whoever shares it can enable it.", SECRET_PHONE_ONLY: 'This key is "Reveal only on mobile app" in Passli, so no computer gets it.', SHARE_ENDED: "This key isn't shared with you any more.", authorization_disabled: "Passli is locked on this computer. Type: passli unlock", AGENT_LOGGED_OUT: "This computer is logged out of Passli. Log it in again in Passli, under Paired devices." };
const declined = ({ retryAfter }) => "You declined this on the phone." + (retryAfter ? ` Passli asks again in ${count(Math.ceil(retryAfter / 60), "minute")} at the earliest.` : "");
const said = (error) => isEnded(error) ? "Passli isn't connected on this computer any more. Type: passli setup" : error?.lost || error?.code === "unavailable" || error?.status >= 500 ? "Passli can't be reached. With the key that you downloaded, add: --key-file FILE" : error?.code === "approval_declined" || error?.code === "not_approved" && error.state === "declined" ? declined(error) : words[error?.reason] ?? words[error?.code] ?? error?.message ?? String(error);
function leave(code) {
  process.exitCode = code;
  setTimeout(() => process.exit(code), 300).unref();
}
if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main(process.argv.slice(2)).then(leave, (error) => {
  tell("passli: " + said(error));
  leave(error?.code === "INTERRUPTED" ? 130 : 1);
});
export {
  main,
  optionsOf,
  said
};
