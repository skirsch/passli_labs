// How keys and sealed values of ml-kem-seal.mjs look.
const sealForm = "ml-kem-1024";
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const valueOf = new Map([...alphabet].map((letter, at) => [letter.charCodeAt(0), at]));
function exactBase64(value, size) {
  if (typeof value !== "string" || value.length !== Math.ceil(size * 4 / 3) || !/^[A-Za-z0-9_-]*$/.test(value)) return false;
  return size % 3 === 0 || alphabet.indexOf(value.at(-1)) % (size % 3 === 1 ? 16 : 4) === 0;
}
const base64Bytes = (value) => typeof value === "string" ? Math.floor(value.length * 3 / 4) : -1;
function fromBase64(value) {
  const size = base64Bytes(value);
  if (!exactBase64(value, size)) throw Error("This has an unknown format.");
  const bytes = new Uint8Array(size);
  let bits = 0, held = 0, at = 0;
  for (let n = 0; n < value.length; n++) {
    held = held << 6 | valueOf.get(value.charCodeAt(n));
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[at++] = held >> bits;
      held &= (1 << bits) - 1;
    }
  }
  return bytes;
}
const validSealKey = (value) => exactBase64(value, 1568);
const names = ["form", "enc", "ciphertext"];
function validSealed(value, longest = Infinity) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Reflect.ownKeys(value).length !== 3 || !names.every((name) => Object.hasOwn(value, name)) || value.form !== sealForm || !exactBase64(value.enc, 1568)) return false;
  const size = base64Bytes(value.ciphertext);
  return size >= 16 && size - 16 <= longest && exactBase64(value.ciphertext, size);
}
export {
  fromBase64,
  sealForm,
  validSealKey,
  validSealed
};
