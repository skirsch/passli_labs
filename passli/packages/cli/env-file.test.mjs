// The format of an encrypted file, also against the Node and Python programs in docs/developers/env-files.md.
import { test } from "node:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { closed, forEditing, headOf, keyText, keysIn, newKey, opened, plainIn } from "./env-file.mjs";
import { spawnSync } from "node:child_process";
import { default as assert } from "node:assert/strict";
import { namesOf } from "./env-text.mjs";
const text = `# old: made-up-0

export URL="postgres://made-up-1@db" # main
KEY='line-made-up
line-b'

  # made-up-2
EMPTY=
SPACED : two made-up
LAST=ü€😀made-up`;
const fresh = (body = text) => {
  const made = newKey(), ids = { file: newKey().id, key: made.id };
  return { ...made, ids, text: closed(body, made.key, ids) };
};
test("values and comments are encrypted, names and order stay, and it comes back the same", () => {
  const { text: sealed, key, ids } = fresh();
  assert.ok(!/made-up|line-b|main/.test(sealed));
  assert.deepEqual(namesOf(headOf(sealed).body), ["URL", "KEY", "EMPTY", "SPACED", "LAST"]);
  assert.equal(opened(sealed, key), text);
  assert.deepEqual([headOf(sealed).file, headOf(sealed).key, headOf(sealed).open], [ids.file, ids.key, false]);
  assert.equal(headOf(text), null);
  assert.equal(sealed.split("\n").length, text.split("\n").length);
  for (const line of ["", "A=1", "A=1\n", "\n\nA=1\n\n"]) {
    const one = fresh(line);
    assert.equal(opened(one.text, one.key), line);
  }
  assert.notEqual(closed(text, key, ids), sealed);
});
test("nothing opens under another name, in another file, with another key or changed", () => {
  const { text: sealed, key, ids } = fresh("A=made-up\nB=other\n# note\n"), [, a, b] = sealed.split("\n"), of = (line) => line.slice(2);
  assert.throws(() => opened(sealed.replace(of(a), of(b)), key), /^Error: A in line 2 doesn't open/);
  assert.throws(() => opened(sealed.replace(ids.file, newKey().id), key), /doesn't open/);
  assert.throws(() => opened(sealed.replace(ids.key, newKey().id), key), /doesn't open/);
  assert.throws(() => opened(sealed, newKey().key), /doesn't open/);
  const at = sealed.indexOf(of(b)) + 20;
  assert.throws(() => opened(sealed.slice(0, at) + (sealed[at] === "A" ? "B" : "A") + sealed.slice(at + 1), key), /B in line 3/);
  assert.throws(() => headOf("A=1\n" + sealed), /top of the file/);
  assert.throws(() => headOf(sealed.replace("passli 1", "passli 2")), /newer/);
});
test("what is added by hand is found and encrypted, and the rest stays letter for letter", () => {
  const { text: sealed, key } = fresh("A=made-up\n# note\n"), more = sealed + "NEW=plain-made-up\n# old=made-up\n\n";
  assert.deepEqual(plainIn(sealed), { names: [], comments: 0 });
  assert.deepEqual(plainIn(more), { names: ["NEW"], comments: 1 });
  const again = closed(more, key);
  assert.ok(again.startsWith(sealed));
  assert.ok(!/plain-made/.test(again));
  assert.equal(opened(again, key), "A=made-up\n# note\nNEW=plain-made-up\n# old=made-up\n\n");
  const open = forEditing(sealed, key);
  assert.ok(headOf(open).open);
  assert.equal(headOf(open).body, "A=made-up\n# note\n");
  assert.equal(plainIn(open).names[0], "A");
  assert.equal(headOf(closed(open, key)).key, headOf(sealed).key);
});
test("a key is one line, and a damaged one is refused without showing it", () => {
  const one = newKey(), two = newKey(), found = keysIn(keyText(one) + "\n" + keyText(two) + "\n");
  assert.ok(found.get(one.id).equals(one.key) && found.get(two.id).equals(two.key));
  assert.throws(() => keysIn(keyText(one).slice(0, -3)), (error) => !error.message.includes(one.key.toString("base64url").slice(0, 10)));
});
test("the programs in the documentation open a file", (t) => {
  const work = mkdtempSync(join(tmpdir(), "passli-docs-"));
  t.after(() => rmSync(work, { recursive: true, force: true, maxRetries: 10 }));
  const page = readFileSync(new URL("../../docs/developers/env-files.md", import.meta.url), "utf8").replace(/\r/g, ""), code = (language) => new RegExp("```" + language + "\n(// open-env|# open_env)[\\s\\S]*?```").exec(page)[0].replace(/^```\w+\n|```$/g, "");
  const made = fresh();
  writeFileSync(join(work, ".env"), made.text);
  writeFileSync(join(work, "open-env.js"), code("js"));
  writeFileSync(join(work, "open_env.py"), code("python"));
  const env = { ...process.env, PASSLI_KEY: keyText(made), PYTHONIOENCODING: "utf8", PYTHONUTF8: "1" }, node = spawnSync(process.execPath, ["open-env.js", ".env"], { cwd: work, env, encoding: "utf8" });
  assert.equal(node.stdout, text, node.stderr);
  const python = process.platform === "win32" ? "python" : "python3";
  if (spawnSync(python, ["-c", "import cryptography"]).status !== 0) return t.diagnostic("Python with cryptography is not here.");
  const other = spawnSync(python, ["open_env.py", ".env"], { cwd: work, env, encoding: "utf8" });
  assert.equal(other.stdout.replace(/\r\n/g, "\n"), text, other.stderr);
});
