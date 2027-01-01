// The header with which a device lets Passli open its account.
const openingHeader = "X-Passli-Opening";
const openingWeekMs = 7 * 24 * 60 * 60 * 1e3;
const openingWeek = (at) => Math.floor(at / openingWeekMs);
const encoder = new TextEncoder();
const text = (accountId, week) => encoder.encode("passli:opening-key:v1\n" + accountId + "\n" + week);
const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const importOpeningSecret = (bytes, crypto = globalThis.crypto) => crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
async function openingSecretOf({ d }, crypto = globalThis.crypto) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(d), "HKDF", false, ["deriveBits"]);
  return importOpeningSecret(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: encoder.encode("passli:opening-secret:v1") }, key, 256), crypto);
}
async function openingHeaderValue({ secret, accountId, now = Date.now(), crypto = globalThis.crypto }) {
  const week = openingWeek(now);
  return (await Promise.all([week, week - 1].map(async (number) => number + ":" + base64url(await crypto.subtle.sign("HMAC", secret, text(accountId, number)))))).join(",");
}
export {
  importOpeningSecret,
  openingHeader,
  openingHeaderValue,
  openingSecretOf
};
