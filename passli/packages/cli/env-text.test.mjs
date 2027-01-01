// What is read from the text of a .env file.
import { test } from "node:test";
import { default as assert } from "node:assert/strict";
import { namesOf, normal, notesOn, read, valuesOf, withValue, without, written } from "./env-text.mjs";
const give = (text, env) => Object.fromEntries(valuesOf(text, env));
const sample = `# shop
export PORT=3000
DATABASE_URL="postgres://shop:made#up@db/shop"   # the main one
EMPTY=
SPACED = two words  # words
JSON='{"a": "b"}'
KEY="-----BEGIN KEY-----
made=up
-----END KEY-----"
LINES="one\\ntwo"
TICK=\`it's "both"\`
YAML: yes
#OFF=1
`;
test("reads what .env files have", () => {
  assert.deepEqual(give(sample), { PORT: "3000", DATABASE_URL: "postgres://shop:made#up@db/shop", EMPTY: "", SPACED: "two words", JSON: '{"a": "b"}', KEY: "-----BEGIN KEY-----\nmade=up\n-----END KEY-----", LINES: "one\ntwo", TICK: `it's "both"`, YAML: "yes" });
  assert.deepEqual(notesOn(sample), []);
  assert.deepEqual(read(sample).entries.map(({ line }) => line), [2, 3, 4, 5, 6, 7, 10, 11, 12]);
  assert.deepEqual(give(normal("\uFEFFA=1\r\nB=2\r\n")), { A: "1", B: "2" });
});
test("a line that tools read differently keeps its value, and is named without it", () => {
  const text = "HASH=abc#def\nCOLOR=#fff\nNONE= # nothing\nOPEN=\"abc\nTWICE=1\nTWICE=2\nURL=${HOST:-local}/x\nDOLLAR=pa$$w0rd$TWICE\nRAW='${TWICE}'\nFULL=${TWICE}!\nwhat is this\nBACK='C:\\made\\'\nLAST=1";
  assert.deepEqual(give(text), { HASH: "abc#def", COLOR: "#fff", NONE: "", OPEN: '"abc', TWICE: "2", URL: "local/x", DOLLAR: "pa$$w0rd$TWICE", RAW: "${TWICE}", FULL: "2!", BACK: "C:\\made\\", LAST: "1" });
  const notes = notesOn(text);
  assert.deepEqual(notes.map(({ line }) => line), [1, 2, 4, 6, 7, 8, 10, 11]);
  assert.ok(!/abc|w0rd|fff|what is/.test(JSON.stringify(notes)));
});
test("${NAME} is filled in once, from the environment first, and never runs in a circle", () => {
  assert.deepEqual(give('A=${B}\nB=${A}x\nC=${NO}\nD=${E}\nE="v${F}"\nF=f'), { A: "${A}x", B: "${B}x", C: "${NO}", D: "vf", E: "vf", F: "f" });
  assert.equal(give("HOST=a\nURL=http://${HOST}", { HOST: "b" }).URL, "http://b");
  assert.equal(give("URL=${HOST:-z}-${HOST-z}", { HOST: "" }).URL, "z-");
  assert.deepEqual(give("__proto__=1\nconstructor=${toString}"), Object.fromEntries([["__proto__", "1"], ["constructor", "${toString}"]]));
});
test("any value can be written and comes back the same", () => {
  for (const value of ["", "a", "two words", "abc#def", " # ", "pa$$w0rd", "${A}", "it's", '"q"', `it's "both"`, "one\ntwo", "-----BEGIN-----\nx=y\n-----END-----\n", "C:\\made\\", "\\n", "a`b'c", "  spaces  ", "ü€😀", "'x'", `{"a":"b'c"}`]) assert.equal(valuesOf(withValue("A=1\nX=old # note\nB='2'\n", "X", value)).get("X"), value, JSON.stringify(value));
  assert.throws(() => written("'\"`\\n"), /quote/);
  assert.ok(!/made/.test((() => {
    try {
      written("made'\"`\\n");
    } catch (error) {
      return error.message;
    }
  })()));
});
test("a value that is added stands at the end, and the rest stays as it was", () => {
  assert.equal(withValue(sample, "PORT", "4000"), sample.replace("export PORT=3000\n", "") + "PORT=4000\n");
  assert.equal(withValue("A=1", "B", "2"), "A=1\nB=2\n");
  assert.equal(withValue("A=1\nB=2\nA=3", "A", "4"), "B=2\nA=4\n");
  assert.equal(without(sample, "KEY"), sample.replace(/KEY=[\s\S]*?END KEY-----"\n/, ""));
  assert.ok(!namesOf(without("A=1\nB=2\nA=3", "A")).includes("A"));
  assert.throws(() => withValue("", "A B", "x"), /letters/);
  assert.throws(() => written("'`${B}"));
});
