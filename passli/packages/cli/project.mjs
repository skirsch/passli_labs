// Reads and writes the .env file, and asks Git about it.
import { basename, dirname, join, resolve } from "node:path";
import { chmodSync, chownSync, closeSync, existsSync, fsyncSync, lstatSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { namesOf, normal } from "./env-text.mjs";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { findProgram } from "./run-program.mjs";
import { headOf } from "./env-file.mjs";
import { userInfo } from "node:os";
const windows = process.platform === "win32";
const plain = (text) => String(text).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ");
function textOfFile(path) {
  const bytes = readFileSync(path), wide = bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : bytes[0] === 254 && bytes[1] === 255 ? "utf-16be" : "utf-8";
  let text;
  try {
    text = new TextDecoder(wide, { fatal: true }).decode(bytes);
  } catch {
    throw Error(`${path} isn't text in UTF-8.`);
  }
  return { text: normal(text), eol: /\r\n/.test(text) ? "\r\n" : "\n" };
}
const isLink = (path) => lstatSync(path).isSymbolicLink();
const system = (name) => join(process.env.SystemRoot ?? "C:\\Windows", "System32", name);
const copyRights = `$ErrorActionPreference='Stop';$a=Get-Acl -LiteralPath $env:PASSLI_FROM;if($a.AreAccessRulesProtected -or ($a.Access|Where-Object{-not $_.IsInherited})){$b=Get-Acl -LiteralPath $env:PASSLI_TO;$b.SetSecurityDescriptorSddlForm($a.GetSecurityDescriptorSddlForm('Access'),'Access');Set-Acl -LiteralPath $env:PASSLI_TO -AclObject $b}`;
function sameRights(from, to) {
  if (windows) {
    const { PSModulePath, ...env } = process.env;
    const { status: seen, stdout } = spawnSync(system("icacls.exe"), [from], { encoding: "latin1", windowsHide: true }), each = stdout?.match(/:(?=\()(\([^)\r\n]*\))+/g) ?? [];
    if (seen === 0 && each.length && each.every((one) => one.startsWith(":(I)"))) return;
    const { status } = spawnSync(system("WindowsPowerShell\\v1.0\\powershell.exe"), ["-NoProfile", "-NonInteractive", "-Command", copyRights], { env: { ...env, PASSLI_FROM: from, PASSLI_TO: to }, windowsHide: true });
    if (status !== 0) throw Error(`The rights of ${from} could not be kept, so nothing was changed.`);
    return;
  }
  const { mode, uid, gid } = statSync(from), made = statSync(to);
  if (made.uid !== uid || made.gid !== gid) try {
    chownSync(to, uid, gid);
  } catch {
    if (made.uid !== uid) throw Error(`${from} belongs to another user, so nothing was changed.`);
  }
  chmodSync(to, mode & 511);
}
function writePrivate(path, text) {
  writeFileSync(path, "", { flag: "wx", mode: 384 });
  try {
    const { USERDOMAIN } = process.env, user = (USERDOMAIN ? USERDOMAIN + "\\" : "") + userInfo().username;
    if (windows && spawnSync(system("icacls.exe"), [path, "/inheritance:r", "/grant:r", user + ":F"], { windowsHide: true }).status !== 0) throw Error(`${path} can't be kept from other users of this computer, so it wasn't written.`);
    writeFileSync(path, text);
  } catch (error) {
    rmSync(path, { force: true });
    throw error;
  }
}
function sweep(real) {
  for (const name of readdirSync(dirname(real))) {
    const path = join(dirname(real), name);
    if (name.startsWith(basename(real) + ".passli-") && /^[0-9a-f]{12}$/.test(name.slice(basename(real).length + 8))) try {
      if (Date.now() - statSync(path).mtimeMs > 6e5) rmSync(path, { force: true });
    } catch {
    }
  }
}
function writeFile(path, { text: before, eol }, text) {
  if (isLink(path)) throw Error(`${path} is a link to another file, so it isn't changed. Name the file itself.`);
  const real = resolve(path), near = real + ".passli-" + randomBytes(6).toString("hex");
  sweep(real);
  try {
    writeFileSync(near, "", { flag: "wx", mode: 384 });
    sameRights(real, near);
    const file = openSync(near, "r+");
    try {
      writeFileSync(file, text.replaceAll("\n", eol));
      fsyncSync(file);
    } finally {
      closeSync(file);
    }
    if (textOfFile(near).text !== text) throw Error("The disk gave back something else. Nothing was changed.");
    if (isLink(path) || textOfFile(path).text !== before) throw Error(`${path} changed meanwhile, so nothing was done. Type it again.`);
    renameSync(near, real);
    if (!windows) {
      const folder = openSync(dirname(real), "r");
      try {
        fsyncSync(folder);
      } catch {
      } finally {
        closeSync(folder);
      }
    }
  } catch (error) {
    rmSync(near, { force: true });
    throw error;
  }
}
function inGit(path) {
  const folder = dirname(resolve(path)), name = basename(path);
  let git;
  try {
    git = findProgram("git");
  } catch {
    return null;
  }
  const ask = (args, more = {}) => spawnSync(git, ["-C", folder, ...args], { encoding: "utf8", windowsHide: true, maxBuffer: 256 * 1024 * 1024, ...more });
  const at = ask(["rev-parse", "--show-prefix"]);
  if (at.status !== 0) return null;
  const tracked = ask(["ls-files", "--error-unmatch", "--", "./" + name]).status === 0, commits = ask(["log", "--all", "--full-history", "--format=%H", "--", "./" + name]).stdout.split("\n").filter(Boolean), names = /* @__PURE__ */ new Set();
  if (commits.length) {
    const whole = at.stdout.replace(/\n$/, "") + name, bytes = ask(["cat-file", "--batch"], { input: Buffer.from(commits.map((commit) => `${commit}:${whole}
`).join("")), encoding: "buffer" }).stdout ?? Buffer.alloc(0);
    for (let from = 0; from < bytes.length; ) {
      const end = bytes.indexOf(10, from), size = / blob (\d+)$/.exec(bytes.toString("utf8", from, end))?.[1];
      from = end + 1;
      if (size === void 0) continue;
      const text = normal(bytes.toString("utf8", from, from + Number(size)));
      from += Number(size) + 1;
      let head = null;
      try {
        head = headOf(text);
      } catch {
      }
      if (!head || head.open) for (const one of namesOf(text)) names.add(one);
    }
  }
  return { tracked, ignored: !tracked && ask(["check-ignore", "-q", "--", "./" + name]).status === 0, names: [...names] };
}
const isFile = (path) => existsSync(path) && statSync(path).isFile();
const keyName = (path, computer, id) => {
  const short = (text, most) => {
    const clean = plain(text).replace(/\s+/g, " ").trim();
    return clean.length > most ? clean.slice(0, most - 1) + "…" : clean;
  };
  return `${short(basename(dirname(resolve(path))) + "/" + basename(path), 90)} on ${short(computer, 40)}, key ${id.slice(0, 8)}`;
};
export {
  inGit,
  isFile,
  isLink,
  keyName,
  plain,
  textOfFile,
  writeFile,
  writePrivate
};
