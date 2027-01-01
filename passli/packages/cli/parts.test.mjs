// Starting a program, writing the file, Git, hidden input.
import { test } from "node:test";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { default as assert } from "node:assert/strict";
import { environmentWith, runProgram, sshHelper } from "./run-program.mjs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { optionsOf } from "./passli.mjs";
import { closed, newKey } from "./env-file.mjs";
import { inGit, textOfFile, writeFile } from "./project.mjs";
import { typedHidden } from "./hidden-input.mjs";
import { PassThrough } from "node:stream";
const folder = (t) => {
  const made = mkdtempSync(join(tmpdir(), "passli-parts-"));
  t.after(() => rmSync(made, { recursive: true, force: true, maxRetries: 10 }));
  return made;
};
test("a program gets values, arguments as they are, and gives its exit code", async (t) => {
  const work = folder(t), odd = ["a b", '"&echo injected', "%PATH%", "^|<>!", "C:\\x\\", "it's", "", "(a)"], script = join(work, "say it.cjs");
  writeFileSync(script, "process.stdout.write(JSON.stringify([process.env.PASSLI_TEST_VALUE,...process.argv.slice(2)]));process.exitCode=3");
  const ways = [[process.execPath, script]];
  if (process.platform === "win32") {
    const shim = join(work, "say it.cmd");
    writeFileSync(shim, `@"${process.execPath}" "%~dp0say it.cjs" %*\r
`);
    ways.push([shim]);
  }
  for (const way of ways) {
    let text = "";
    const { env } = environmentWith(/* @__PURE__ */ new Map([["PASSLI_TEST_VALUE", 'made up & "value" %PATH%']]));
    assert.equal(await runProgram([...way, ...odd], env, { stdio: ["ignore", "pipe", "inherit"], started: (child) => child.stdout.on("data", (part) => {
      text += part;
    }) }), 3);
    assert.deepEqual(JSON.parse(text), ['made up & "value" %PATH%', ...odd]);
  }
  await assert.rejects(runProgram(["passli-no-such-program"], process.env), /not found/);
  const npm = await runProgram(["npm", "--version"], process.env, { stdio: "ignore" });
  assert.equal(npm, 0);
});
test("what the environment has already stays, and is named if it is another value", () => {
  assert.deepEqual(environmentWith(/* @__PURE__ */ new Map([["A", "1"], ["B", "2"], ["C", "3"]]), { A: "9", B: "2" }), { env: { A: "9", B: "2", C: "3" }, kept: ["A"] });
  assert.throws(() => environmentWith(/* @__PURE__ */ new Map([["A", "x\0secret"]]), {}), (error) => /zero byte/.test(error.message) && !/secret/.test(error.message));
});
function terminal() {
  const input = Object.assign(new PassThrough(), { isTTY: true, raw: [], setRawMode(on) {
    this.raw.push(on);
  } }), output = Object.assign(new PassThrough(), { isTTY: true, rows: 10, columns: 60 });
  let seen = "";
  output.on("data", (part) => {
    seen += part;
  });
  return { input, output, said: () => seen };
}
test("a value typed without showing it, also pasted with several lines", async () => {
  const { input, output, said } = terminal(), value = typedHidden("KEY: ", { input, output });
  input.write("ab\x1B[200~c\rd\x1B[201~e\r");
  assert.equal(await value, "ac\nde");
  assert.ok(!/[acde]\n?[acde]/.test(said().replace("KEY: ", "")));
  const lines = terminal(), several = typedHidden("KEY: ", lines);
  lines.input.write("-----BEGIN\rline2\r");
  await assert.rejects(several, /several lines/);
  const other = terminal(), stopped = typedHidden("KEY: ", other);
  other.input.write("ab");
  await assert.rejects(stopped, { code: "INTERRUPTED" });
});
test("the file is written in one step, with its rights and line ends, and never through a link", (t) => {
  const work = folder(t), path = join(work, ".env"), windows = process.platform === "win32";
  writeFileSync(path, "A=1\r\nB=2\r\n");
  if (!windows) chmodSync(path, 416);
  if (windows) assert.equal(spawnSync("icacls", [path, "/inheritance:r", "/grant:r", `${process.env.USERNAME}:F`]).status, 0);
  const rights = () => windows ? spawnSync("icacls", [path], { encoding: "utf8" }).stdout : statSync(path).mode & 511, had = rights();
  const now = textOfFile(path);
  assert.deepEqual(now, { text: "A=1\nB=2\n", eol: "\r\n" });
  writeFile(path, now, "A=3\nB=2\n");
  assert.equal(readFileSync(path, "utf8"), "A=3\r\nB=2\r\n");
  assert.equal(rights(), had);
  assert.throws(() => writeFile(path, now, "A=4\n"), /changed meanwhile/);
  assert.equal(readFileSync(path, "utf8"), "A=3\r\nB=2\r\n");
  assert.ok(!existsSync(path + ".passli-new"));
  writeFileSync(path, Buffer.from("\uFEFFA=ü\r\n", "utf16le"));
  assert.equal(textOfFile(path).text, "A=ü\n");
  writeFileSync(path, Buffer.from([65, 61, 255]));
  assert.throws(() => textOfFile(path), /UTF-8/);
  if (windows) return;
  const mine = join(work, "mine"), link = join(work, "link");
  writeFileSync(mine, "A=1\n");
  symlinkSync(mine, link);
  assert.throws(() => writeFile(link, textOfFile(link), "A=2\n"), /is a link/);
  symlinkSync(mine, path + ".passli-new");
  writeFileSync(path, "A=1\n");
  writeFile(path, textOfFile(path), "A=5\n");
  assert.equal(readFileSync(mine, "utf8"), "A=1\n");
});
test("Git's history is searched for values in the open, and an encrypted file is none", (t) => {
  const work = folder(t), path = join(work, ".env"), git = (...args) => spawnSync("git", ["-C", work, "-c", "user.name=x", "-c", "user.email=x@example.test", ...args]), made = newKey(), save = (text) => {
    writeFileSync(path, text);
    git("add", "-f", ".env");
    git("commit", "-qm", "x");
  };
  writeFileSync(path, "A=1");
  git("init", "-q");
  assert.deepEqual(inGit(path), { tracked: false, ignored: false, names: [] });
  writeFileSync(join(work, ".gitignore"), ".env\n");
  assert.equal(inGit(path).ignored, true);
  save(closed("SAFE=ü\n", made.key, { file: newKey().id, key: made.id }));
  assert.deepEqual(inGit(path), { tracked: true, ignored: false, names: [] });
  save("OLD=ü\n");
  save("NEW=1\n");
  git("rm", "-q", "--cached", ".env");
  git("commit", "-qm", "y");
  assert.deepEqual(inGit(path).names.sort(), ["NEW", "OLD"]);
});
test("what stands behind the program belongs to the program, and a wrong option is said", () => {
  assert.deepEqual(optionsOf(["run", "--file", ".env.production", "--", "node", "a.js", "--file", "x"]), { words: ["run"], program: ["node", "a.js", "--file", "x"], options: { file: ".env.production" } });
  assert.deepEqual(optionsOf(["run", "npm", "start", "--level", "x"]), { words: ["run", "npm", "start", "--level", "x"], program: null, options: {} });
  assert.throws(() => optionsOf(["list", "--all"]), /Unknown/);
  assert.throws(() => optionsOf(["encrypt", "--level", "4"]), /1, 2 or 3/);
});
test("passli ssh goes to the SSH helper, where it is", (t) => {
  const home = folder(t), name = "passli-ssh-agent" + (process.platform === "win32" ? ".exe" : "");
  mkdirSync(join(home, ".passli"));
  writeFileSync(join(home, ".passli", name), "made up");
  assert.equal(sshHelper(home), join(home, ".passli", name));
  copyFileSync(process.execPath, join(home, ".passli", name));
  chmodSync(join(home, ".passli", name), 493);
  const says = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL("./passli.mjs", import.meta.url)), ...args], { encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } });
  assert.equal(says("ssh-agent", "-p", "6*7").stdout.trim(), "42");
  assert.match(says("ssh", "x").stderr, /Cannot find module.*ssh/);
});
