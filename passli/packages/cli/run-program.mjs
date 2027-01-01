// Starts a program with the values in its environment.
import { delimiter, extname, isAbsolute, join } from "node:path";
import { existsSync, readFileSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { constants, homedir } from "node:os";
const windows = process.platform === "win32";
const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};
function findProgram(name, env = process.env) {
  if (!windows && /\//.test(name)) return name;
  const own = Object.entries(env).find(([key]) => windows ? key.toUpperCase() === "PATH" : key === "PATH")?.[1] ?? "", endings = windows ? (extname(name) ? [""] : []).concat([".exe", ".com", ".cmd", ".bat"]) : [""];
  const folders = windows && (isAbsolute(name) || /[\\/]/.test(name)) ? [""] : own.split(delimiter).map((folder) => folder.replace(/^"(.*)"$/, "$1")).filter((folder) => isAbsolute(folder));
  for (const folder of folders) for (const ending of endings) {
    const path = folder ? join(folder, name + ending) : name + ending;
    if (isFile(path)) return path;
  }
  throw Error(`${name} was not found.`);
}
function quoted(text) {
  let line = '"', slashes = 0;
  for (const one of text) {
    if (one === "\\") {
      slashes++;
      continue;
    }
    line += "\\".repeat(one === '"' ? 2 * slashes + 1 : slashes) + one;
    slashes = 0;
  }
  return line + "\\".repeat(2 * slashes) + '"';
}
const careted = (text) => {
  let line = "";
  for (const one of text) line += /[\w.:\\/-]/.test(one) || one.codePointAt(0) > 127 ? one : "^" + one;
  return line;
};
function forCmd(file, args) {
  if ([file, ...args].some((text) => /[\r\n]/.test(text))) throw Error("A command file can't take an argument with several lines.");
  const rounds = readFileSync(file, "latin1").includes("%*") ? 2 : 1, line = args.map((text) => {
    let safe = quoted(text);
    for (let round = 0; round < rounds; round++) safe = careted(safe);
    return safe;
  });
  return [join(process.env.SystemRoot ?? "C:\\Windows", "System32", "cmd.exe"), ["/d", "/s", "/c", `"${[careted(file), ...line].join(" ")}"`], { windowsVerbatimArguments: true }];
}
function startOf([name, ...args]) {
  if (!windows) return [name, args, {}];
  const file = findProgram(name), npm = /[\\/](npm|npx)\.cmd$/i.exec(file)?.[1].toLowerCase();
  if (npm) {
    const script = join(file, "..", "node_modules", "npm", "bin", npm + "-cli.js");
    if (existsSync(script)) return [process.execPath, [script, ...args], {}];
  }
  return /\.(cmd|bat)$/i.test(file) ? forCmd(file, args) : [file, args, {}];
}
function sshHelper(home = homedir()) {
  const own = join(home, ".passli", "passli-ssh-agent" + (windows ? ".exe" : "")), places = windows ? [own] : [own, "/usr/bin/passli-ssh-agent", "/Library/Passli/bin/passli-ssh-agent"];
  return places.find(isFile) ?? null;
}
function environmentWith(values, env = process.env) {
  const same = windows ? (name) => name.toUpperCase() : (name) => name, have = new Map(Object.entries(env).map(([name, value]) => [same(name), value])), more = {}, kept = [];
  for (const [name, value] of values) {
    if (value.includes("\0")) throw Error(`${name} has a zero byte, which an environment can't hold.`);
    const old = have.get(same(name));
    if (old === void 0) more[name] = value;
    else if (old !== value) kept.push(name);
  }
  return { env: { ...env, ...more }, kept };
}
async function runProgram(program, env, { stdio = "inherit", started } = {}) {
  const [file, args, more] = startOf(program), child = spawn(file, args, { stdio, env, ...more }), signals = ["SIGTERM", "SIGHUP", "SIGINT", ...windows ? [] : ["SIGQUIT", "SIGUSR1", "SIGUSR2"]], handlers = [];
  for (const signal of signals) {
    const pass = () => {
      if (!(["SIGINT", "SIGQUIT"].includes(signal) && process.stdin.isTTY)) child.kill(signal);
    };
    try {
      process.on(signal, pass);
      handlers.push([signal, pass]);
    } catch {
    }
  }
  started?.(child);
  try {
    return await new Promise((resolve, reject) => {
      child.once("error", (error) => reject(error.code === "ENOENT" ? Error(`${program[0]} was not found.`) : error));
      child.once("exit", (code, signal) => resolve(signal ? 128 + (constants.signals[signal] ?? 0) : code));
    });
  } finally {
    for (const [signal, pass] of handlers) process.off(signal, pass);
  }
}
export {
  environmentWith,
  findProgram,
  runProgram,
  sshHelper
};
