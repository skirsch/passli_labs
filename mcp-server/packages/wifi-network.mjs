// A Wi-Fi network as a secret with named lines.
const wifiTag = "Wi-Fi network";
const line = (value) => String(value ?? "").replace(/[\r\n]+/g, " ");
const shape = /^Wi-Fi network: ?([^\r\n]*)\r?\nPassword:(?: ([^\r\n]*))?\r?\nSecurity:(?: ([^\r\n]*))?(?:\r?\nPlace:(?: ([^\r\n]*))?)?(?:\r?\n)?(?:\r?\n([\s\S]*))?$/;
const wifiText = ({ name, password = "", security = "", place = "", more = "" }) => `Wi-Fi network: ${line(name)}
Password: ${line(password)}
Security: ${line(security)}
Place: ${line(place)}${more ? "\n\n" + more : ""}`;
function readWifi(text) {
  const found = shape.exec(String(text ?? ""));
  if (!found || !found[1]) return null;
  const [, name, password = "", security = "", place = "", more = ""] = found;
  return { name, password, security, place, more };
}
const isOpenNetwork = (security) => /^(none|open|no security|nopass)$/i.test(security.trim());
const needsUserName = (security) => /enterprise|802\.1x|\beap\b/i.test(security);
function wifiJoinCode({ name, password, security }) {
  if (!name || needsUserName(security)) return "";
  const safe = (value) => value.replace(/[\\;,":]/g, "\\$&"), open = isOpenNetwork(security);
  if (!open && !password && security.trim()) return "";
  return open || !password ? `WIFI:T:nopass;S:${safe(name)};;` : `WIFI:T:${/\bwep\b/i.test(security) ? "WEP" : "WPA"};S:${safe(name)};P:${safe(password)};;`;
}
export {
  readWifi,
  wifiJoinCode,
  wifiTag,
  wifiText
};
