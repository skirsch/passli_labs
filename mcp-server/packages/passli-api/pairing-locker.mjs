// What a program asks for, encrypted for whoever scans the code.
const utf8 = new TextEncoder();
const encode = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const decode = (text) => {
  if (typeof text !== "string" || !/^[A-Za-z0-9_-]+$/.test(text)) throw invalid();
  const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
  if (encode(bytes) !== text) throw invalid();
  return bytes;
};
const invalid = () => Object.assign(Error("This QR code does not match. Start again."), { code: "LOCKER_INVALID" });
const join = (a, b) => {
  const all = new Uint8Array(a.length + b.length);
  all.set(a);
  all.set(b, a.length);
  return all;
};
const linkPrefix = "passli:l/";
const maxSealedLockerBytes = 16384;
const web = {
  sha256: async (bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
  async openAesGcm(key, iv, sealed, aad) {
    const imported = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"]);
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: aad }, imported, sealed));
  }
};
const derive = (label, bytes, { sha256 } = web) => sha256(join(utf8.encode(`passli-locker-${label}-v1:`), bytes));
const digestOf = async (contents, tools) => (await derive("contents", contents, tools)).slice(0, 16);
const numberOf = async (digest, tools) => encode(await derive("number", digest, tools));
async function sealLocker(value) {
  const contents = utf8.encode(JSON.stringify({ version: 1, ...value, random: encode(crypto.getRandomValues(new Uint8Array(32))) }));
  const digest = await digestOf(contents), number = await numberOf(digest), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", await derive("key", digest), "AES-GCM", false, ["encrypt"]);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8.encode(number) }, key, contents));
  return { number, sealed: encode(join(iv, sealed)), link: linkPrefix + encode(digest) };
}
function parseLockerLink(link) {
  if (typeof link !== "string" || !link.startsWith(linkPrefix)) throw invalid();
  const digest = decode(link.slice(linkPrefix.length));
  if (digest.length !== 16) throw invalid();
  return digest;
}
const lockerNumber = (link, tools) => numberOf(parseLockerLink(link), tools);
async function openLocker(link, sealed, tools = web) {
  return (await openLockerText(link, sealed, tools)).value;
}
async function openLockerText(link, sealed, tools = web) {
  const digest = parseLockerLink(link), bytes = decode(sealed);
  let contents;
  if (bytes.length > maxSealedLockerBytes) throw invalid();
  try {
    contents = await tools.openAesGcm(await derive("key", digest, tools), bytes.slice(0, 12), bytes.slice(12), utf8.encode(await numberOf(digest, tools)));
  } catch {
    throw invalid();
  }
  const actual = await digestOf(contents, tools);
  if (actual.length !== 16 || actual.some((byte, i) => byte !== digest[i])) throw invalid();
  let text, value;
  try {
    text = new TextDecoder().decode(contents);
    value = JSON.parse(text);
  } catch {
    throw invalid();
  }
  if (value?.version !== 1 || typeof value.random !== "string") throw invalid();
  return { value, text };
}
export {
  lockerNumber,
  openLocker,
  parseLockerLink,
  sealLocker
};
