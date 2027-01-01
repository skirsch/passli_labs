// Which site a saved password belongs to, and what its encryption is bound to.
const enc = new TextEncoder();
function normalOrigin(value) {
  if (typeof value !== "string" || !value || value.length > 2048) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || !url.hostname || url.hostname.endsWith(".")) return null;
  return url.origin;
}
function be32(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n);
  return b;
}
function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const field = (bytes) => [be32(bytes.length), bytes];
function compareBytes(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}
const sortedList = (list) => [...list].map((s) => enc.encode(s)).sort(compareBytes);
function usernameAad(id, origins, frameSites) {
  const o = sortedList(origins), s = sortedList(frameSites);
  return concat([enc.encode("passli:saved-username:v2"), ...field(enc.encode(id)), be32(o.length), ...o.flatMap(field), be32(s.length), ...s.flatMap(field)]);
}
const passwordAad = (id) => enc.encode("passli:saved-password:v3:" + id);
export {
  normalOrigin,
  passwordAad,
  usernameAad
};
