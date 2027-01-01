// Encrypts and opens the values in a .env file.
import { read } from "./env-text.mjs";
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
const fail = (message) => {
  throw Error(message);
};
const idForm = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
const head = new RegExp(`^# passli (\\d+) file=(${idForm}) key=(${idForm})(?: (.*))?$`);
const sealedForm = /^passli:([\w-]{38,})$/;
const commentForm = /^# passli:([\w-]{38,})$/;
const manual = "https://passli.app/manual/secrets/env-files";
const openWords = "open, close it with: passli encrypt";
const keyLine = new RegExp(`^passli-key:1:(${idForm}):([\\w-]{43})$`);
const keyText = ({ id, key }) => `passli-key:1:${id}:${key.toString("base64url")}`;
function keysIn(text) {
  const keys = /* @__PURE__ */ new Map();
  for (const line of text.split(/\s+/).filter(Boolean)) {
    const [, id, value] = keyLine.exec(line) ?? fail("This isn't a key of Passli. It looks like passli-key:1:…"), key = Buffer.from(value, "base64url");
    if (key.length !== 32) fail("This key isn't complete.");
    keys.set(id, key);
  }
  return keys;
}
const newKey = () => ({ id: randomUUID(), key: randomBytes(32) });
function headOf(text) {
  const line = text.slice(0, text.indexOf("\n") < 0 ? text.length : text.indexOf("\n")), found = head.exec(line);
  if (!found) {
    if (/^[ \t]*# passli \d+ file=/m.test(text)) fail('The line with "# passli" belongs at the top of the file, as it was.');
    return null;
  }
  if (found[1] !== "1") fail("This file is from a newer version. Update passli.");
  return { file: found[2], key: found[3], open: (found[4] ?? "").startsWith("open"), body: text.slice(line.length + 1) };
}
const headed = ({ file, key }, open, body) => `# passli 1 file=${file} key=${key} ${open ? openWords : manual}
${body}`;
const bound = ({ file, key }, name) => Buffer.from(`passli-env 1
${file}
${key}
${name}`);
function seal(ids, key, name, text) {
  const nonce = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(bound(ids, name));
  return "passli:" + Buffer.concat([nonce, cipher.update(text, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}
function unseal(ids, key, name, sealed, line) {
  const bytes = Buffer.from(sealed, "base64url"), cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), { authTagLength: 16 });
  cipher.setAAD(bound(ids, name));
  cipher.setAuthTag(bytes.subarray(-16));
  try {
    return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]).toString("utf8");
  } catch {
    return fail(`${name === "#" ? "The comment" : name} in line ${line} doesn't open with this file's key. It was changed, or it comes from another file or an older key.`);
  }
}
function pieces(text) {
  const { entries } = read(text), all = [];
  let at = 0, line = 2;
  const between = (to) => {
    for (const part of text.slice(at, to).match(/[^\n]*\n|[^\n]+$/g) ?? []) {
      const end = part.endsWith("\n") ? "\n" : "";
      all.push({ line: line++, before: "", text: part.slice(0, part.length - end.length), end });
    }
    at = to;
  };
  for (const { from, to, name, valueFrom } of entries) {
    between(from);
    const end = text.slice(from, to).endsWith("\n") ? "\n" : "", stop = to - end.length;
    all.push({ line, name, before: text.slice(from, valueFrom), text: text.slice(valueFrom, stop), end });
    line += text.slice(from, to).split("\n").length - 1;
    at = to;
  }
  between(text.length);
  return all;
}
const isSealed = ({ name, text }) => (name === void 0 ? commentForm : sealedForm).exec(text)?.[1];
const isBlank = ({ name, text }) => name === void 0 && !text.trim();
function plainIn(text) {
  const found = headOf(text);
  if (!found) return { names: [], comments: 0 };
  const plain = pieces(found.body).filter((piece) => !isBlank(piece) && !isSealed(piece));
  return { names: [...new Set(plain.flatMap(({ name }) => name ?? []))], comments: plain.filter(({ name }) => name === void 0).length };
}
const looksSealed = (value) => /^['"`]?passli:[\w-]{38,}/.test(value);
function closed(text, key, ids = headOf(text)) {
  const found = headOf(text), body = found ? found.body : text, [odd] = read(body).strange;
  if (odd) fail(`Line ${odd.line + (found ? 1 : 0)} isn't NAME=value. A value over several lines needs quotes around it. Nothing was changed.`);
  const lost = found ? void 0 : pieces(text).find(isSealed);
  if (lost) fail(`Line ${lost.line - 1} is encrypted, but the first line of the file, with "# passli", is missing. Put it back.`);
  return headed(ids, false, pieces(body).map((piece) => {
    const { name, before, text: plain, end, line } = piece, sealed = isSealed(piece);
    if (sealed && found.open) unseal(found, key, name ?? "#", sealed, line);
    return isBlank(piece) || sealed ? before + plain + end : name === void 0 ? "# " + seal(ids, key, "#", plain) + end : before + seal(ids, key, name, plain) + end;
  }).join(""));
}
function opened(text, key) {
  const found = headOf(text);
  if (found.open) {
    const sealed = pieces(found.body).find(isSealed);
    if (sealed) fail(`Line ${sealed.line} is encrypted, though the file says that it is open. Type: passli encrypt`);
    return found.body;
  }
  return pieces(found.body).map((piece) => {
    const sealed = isSealed(piece);
    return piece.before + (sealed ? unseal(found, key, piece.name ?? "#", sealed, piece.line) : piece.text) + piece.end;
  }).join("");
}
const forEditing = (text, key) => headed(headOf(text), true, opened(text, key));
export {
  closed,
  forEditing,
  headOf,
  keyText,
  keysIn,
  looksSealed,
  newKey,
  opened,
  plainIn
};
