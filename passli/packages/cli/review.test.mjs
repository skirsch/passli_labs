// Faults that a review found, so that they don't come back.
import { default as test } from "node:test";
import { join } from "node:path";
import { inGit, textOfFile, writeFile, writePrivate } from "./project.mjs";
import { closed, forEditing, keyText, looksSealed, newKey, opened } from "./env-file.mjs";
import { default as assert } from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { main } from "./passli.mjs";
import { tmpdir } from "node:os";
const made = newKey();
const ids = { file: newKey().id, key: made.id };
const seal = (text) => closed(text, made.key, ids);
const inFolder = async (work) => {
  const folder = mkdtempSync(join(tmpdir(), "passli-review-"));
  try {
    await work(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
};
test("a pasted key without quotes is refused every time a file is closed, not only the first", () => {
  const edited = forEditing(seal("A=1\n"), made.key) + "KEY=-----BEGIN MADE UP-----\nabc/def\nlastline=\n-----END MADE UP-----\n";
  assert.throws(() => closed(edited, made.key), /Line 4 isn't NAME=value/);
  assert.throws(() => closed(seal("A=1\n") + "abc/def\n", made.key), /Line 3 isn't/);
});
test("a file that says open while lines are encrypted is not believed", () => {
  const shut = seal("A=1\nB=2\n"), lie = shut.replace(/https:.*/, "open, close it with: passli encrypt");
  assert.throws(() => opened(lie), /Line 2 is encrypted, though/);
  assert.equal(opened(closed(lie, made.key), made.key), "A=1\nB=2\n", "closing it keeps them, and encrypts nothing twice");
  const other = newKey(), foreign = closed("B=3\n", other.key, { file: newKey().id, key: other.id }).split("\n")[1];
  assert.throws(() => closed(forEditing(shut, made.key) + foreign + "\n", made.key), /B in line 4 doesn't open/);
  assert.throws(() => closed(shut.slice(shut.indexOf("\n") + 1), made.key, ids), /Line 1 is encrypted, but the first line/);
  assert.ok(looksSealed(shut.split("\n")[1].slice(2)));
  assert.ok(!looksSealed("passli:short"));
});
test("two writers never meet in one temporary file, and what a crash left goes after ten minutes", () => inFolder((folder) => {
  const path = join(folder, ".env"), old = path + ".passli-0123456789ab", young = path + ".passli-ba9876543210", own = path + ".passli-mine";
  writeFileSync(path, "A=1\n");
  for (const one of [old, young, own]) writeFileSync(one, "x");
  const then = new Date(Date.now() - 9e5);
  utimesSync(old, then, then);
  utimesSync(own, then, then);
  writeFile(path, textOfFile(path), "A=2\n");
  assert.equal(readFileSync(path, "utf8"), "A=2\n");
  assert.deepEqual([old, young, own].map((one) => existsSync(one)), [false, true, true]);
  assert.equal(readdirSync(folder).length, 3);
}));
test("Git: a value that only a merged and deleted branch had is found", (t) => inFolder((folder) => {
  const git = (...args) => {
    const { status, stderr } = spawnSync("git", ["-C", folder, "-c", "user.name=made up", "-c", "user.email=made@up.test", ...args], { encoding: "utf8" });
    assert.equal(status, 0, stderr);
  };
  if (spawnSync("git", ["--version"]).status !== 0) return t.skip("no git");
  git("init", "-q", "-b", "main");
  git("commit", "-q", "--allow-empty", "-m", "start");
  git("checkout", "-q", "-b", "side");
  writeFileSync(join(folder, ".env"), "LEAKED=made-up\n");
  git("add", "-f", ".env");
  git("commit", "-q", "-m", "in");
  git("rm", "-q", ".env");
  git("commit", "-q", "-m", "out");
  git("checkout", "-q", "main");
  git("commit", "-q", "--allow-empty", "-m", "more");
  git("merge", "-q", "--no-ff", "-m", "merge", "side");
  git("branch", "-q", "-D", "side");
  assert.deepEqual(inGit(join(folder, ".env")).names, ["LEAKED"]);
}));
test("a key file is for this user only, and one that PowerShell wrote can be read", () => inFolder(async (folder) => {
  const path = join(folder, ".env"), key = join(folder, "key");
  writePrivate(key, keyText(made) + "\n");
  assert.equal(readFileSync(key, "utf8"), keyText(made) + "\n");
  assert.throws(() => writePrivate(key, "x"), /EEXIST/);
  assert.equal(readFileSync(key, "utf8"), keyText(made) + "\n", "what is there stays");
  if (process.platform === "win32") assert.equal(spawnSync("icacls.exe", [key], { encoding: "latin1" }).stdout.match(/:\(/g).length, 1);
  writeFileSync(join(folder, "wide"), Buffer.from("\uFEFF" + keyText(made) + "\r\n", "utf16le"));
  writeFileSync(path, seal('A="not closed\nB=1\n'));
  const text = readFileSync(path, "utf8"), at = ["--file", path, "--key-file", join(folder, "wide")];
  await assert.rejects(main(["add", `C='x"
y`, ...at]), /isn't closed/);
  await assert.rejects(main(["add", "C=" + text.split("\n")[2].slice(2), ...at]), /looks like one/);
  assert.equal(readFileSync(path, "utf8"), text);
  await main(["add", "C=3", ...at]);
  assert.match(opened(readFileSync(path, "utf8"), made.key), /C=3\n$/);
}));
