// Reads and writes what goes over the wire, and refuses everything else.
function reject(code = "IDENTITY_PROTOCOL_INVALID") {
  throw Object.assign(new Error("Invalid identity protocol input."), { code, status: 400 });
}
const utf8 = new TextEncoder();
const bytes = (value) => utf8.encode(value);
function text(value, max = 4096) {
  if (typeof value !== "string" || value.length > max || /[\u0000-\u001f\u007f]/u.test(value)) reject();
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c >= 55296 && c <= 56319) {
      const d = value.charCodeAt(++i);
      if (!(d >= 56320 && d <= 57343)) reject();
    } else if (c >= 56320 && c <= 57343) reject();
  }
  return value;
}
function fields(value, keys) {
  if (!value || typeof value !== "object" || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) reject();
  const actual = Reflect.ownKeys(value);
  if (actual.length !== keys.length || actual.some((k) => typeof k !== "string" || !keys.includes(k) || !Object.getOwnPropertyDescriptor(value, k)?.enumerable || !("value" in Object.getOwnPropertyDescriptor(value, k)))) reject();
  return value;
}
function canonical(value) {
  let count = 0;
  function encode(v, depth) {
    if (depth > 24 || ++count > 1e4) reject();
    if (v === null || typeof v === "boolean") return JSON.stringify(v);
    if (typeof v === "string") return JSON.stringify(text(v, 262144));
    if (typeof v === "number") {
      if (!Number.isSafeInteger(v) || Object.is(v, -0)) reject();
      return String(v);
    }
    if (Array.isArray(v)) {
      if (Reflect.ownKeys(v).length !== v.length + 1) reject();
      return "[" + Array.from({ length: v.length }, (_, i) => {
        const p = Object.getOwnPropertyDescriptor(v, String(i));
        if (!p || !("value" in p)) reject();
        return encode(p.value, depth + 1);
      }).join(",") + "]";
    }
    if (!v || typeof v !== "object" || ![Object.prototype, null].includes(Object.getPrototypeOf(v))) reject();
    const keys = Reflect.ownKeys(v);
    if (keys.some((k) => typeof k !== "string")) reject();
    return "{" + keys.sort().map((k) => {
      text(k);
      if (["__proto__", "constructor", "prototype"].includes(k)) reject();
      const p = Object.getOwnPropertyDescriptor(v, k);
      if (!p.enumerable || !("value" in p)) reject();
      return JSON.stringify(k) + ":" + encode(p.value, depth + 1);
    }).join(",") + "}";
  }
  const result = encode(value, 0);
  if (bytes(result).length > 262144) reject();
  return result;
}
function parseWire(input) {
  if (typeof input !== "string" || bytes(input).length > 262144) reject();
  let at = 0, count = 0;
  const ws = () => {
    while (/[\x20\t\r\n]/.test(input[at] || "x")) at++;
  };
  function string() {
    const start = at++;
    let escaped = false;
    while (at < input.length) {
      const c = input[at++];
      if (c === '"' && !escaped) {
        let result2;
        try {
          result2 = JSON.parse(input.slice(start, at));
        } catch {
          reject();
        }
        return text(result2, 262144);
      }
      if (c === "\\" && !escaped) escaped = true;
      else escaped = false;
    }
    reject();
  }
  function value(depth) {
    if (depth > 24 || ++count > 1e4) reject();
    ws();
    const c = input[at];
    if (c === '"') return string();
    if (c === "{" || c === "[") {
      const object = c === "{", end = object ? "}" : "]", result2 = object ? /* @__PURE__ */ Object.create(null) : [], seen = /* @__PURE__ */ new Set();
      at++;
      ws();
      if (input[at] === end) {
        at++;
        return result2;
      }
      while (true) {
        ws();
        let key;
        if (object) {
          if (input[at] !== '"') reject();
          key = string();
          if (seen.has(key) || ["__proto__", "constructor", "prototype"].includes(key)) reject();
          seen.add(key);
          ws();
          if (input[at++] !== ":") reject();
        }
        const item = value(depth + 1);
        if (object) result2[key] = item;
        else result2.push(item);
        ws();
        if (input[at] === end) {
          at++;
          return result2;
        }
        if (input[at++] !== ",") reject();
      }
    }
    for (const [word, result2] of [["true", true], ["false", false], ["null", null]]) if (input.startsWith(word, at)) {
      at += word.length;
      return result2;
    }
    const match = /^-?(?:0|[1-9]\d*)/.exec(input.slice(at));
    if (!match) reject();
    at += match[0].length;
    const n = Number(match[0]);
    if (!Number.isSafeInteger(n) || Object.is(n, -0)) reject();
    return n;
  }
  const result = value(0);
  ws();
  if (at !== input.length) reject();
  canonical(result);
  return result;
}
function encode64(input) {
  if (!(input instanceof Uint8Array)) reject();
  let s = "";
  for (const b of input) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
function decode64(input, length) {
  if (typeof input !== "string" || !/^[A-Za-z0-9_-]+$/.test(input) || input.length > 262144) reject();
  let out;
  try {
    out = Uint8Array.from(atob(input.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
  } catch {
    reject();
  }
  if (encode64(out) !== input || length !== void 0 && out.length !== length) reject();
  return out;
}
export {
  bytes,
  canonical,
  decode64,
  encode64,
  fields,
  parseWire,
  reject
};
