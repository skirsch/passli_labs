// Reads and changes the text of a .env file.
const start = /^([ \t]*(?:export[ \t]+)?)([\w.-]+)([ \t]*=[ \t]*|[ \t]*:[ \t]+)/;
const quoted = { "'": /'(?:\\'|[^'])*'(?=[ \t]*(?:#.*)?$)/my, '"': /"(?:\\"|[^"])*"(?=[ \t]*(?:#.*)?$)/my, "`": /`(?:\\`|[^`])*`(?=[ \t]*(?:#.*)?$)/my };
const reference = /\$\{([\w.]+)(?:(:?)-([^{}]*))?\}/g;
const normal = (text) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
function read(text) {
  const entries = [], strange = [];
  let at = 0, line = 1;
  while (at < text.length) {
    let end = text.indexOf("\n", at);
    if (end < 0) end = text.length;
    const whole = text.slice(at, end), found = start.exec(whole), first = line;
    if (!found) {
      if (/^[ \t]*[^ \t#]/.test(whole)) strange.push({ line });
    } else {
      const from = at + found[0].length, mark = text[from], way = Object.hasOwn(quoted, mark ?? "") ? quoted[mark] : null;
      let value, quote = null, open = false, stop;
      if (way) {
        way.lastIndex = from;
        const match = way.exec(text)?.[0];
        if (match) {
          quote = mark;
          value = match.slice(1, -1);
          stop = from + match.length;
          end = text.indexOf("\n", stop);
          if (end < 0) end = text.length;
        } else open = true;
      }
      if (quote === null) {
        const rest = text.slice(from, end), comment = rest[0] === "#" && /[ \t]$/.test(found[3]) ? 0 : rest.search(/[ \t]#/);
        stop = comment < 0 ? end : from + comment;
        value = text.slice(from, stop).trim();
        stop = from + (comment === 0 ? 0 : text.slice(from, stop).trimEnd().length);
      }
      if (quote === '"') value = value.replace(/\\n/g, "\n").replace(/\\r/g, "\r");
      entries.push({ line: first, from: at, to: Math.min(end + 1, text.length), name: found[2], export: /export/.test(found[1]), quote, open, raw: value, valueFrom: from, valueTo: stop });
      line += text.slice(at, end).split("\n").length - 1;
    }
    at = end + 1;
    line++;
  }
  return { entries, strange };
}
const namesOf = (text) => [...new Set(read(text).entries.map(({ name }) => name))];
function valuesOf(text, env = {}) {
  const last = new Map(read(text).entries.map((entry) => [entry.name, entry])), values = /* @__PURE__ */ new Map();
  const fill = (entry, above) => entry.quote === "'" || entry.quote === "`" ? entry.raw : entry.raw.replace(reference, (whole, name, empty, other) => {
    const value = Object.hasOwn(env, name) ? env[name] : last.has(name) && !above.includes(name) ? fill(last.get(name), [...above, name]) : void 0;
    return value === void 0 || value === "" && empty ? other ?? whole : value;
  });
  for (const [name, entry] of last) values.set(name, fill(entry, [name]));
  return values;
}
function notesOn(text) {
  const { entries, strange } = read(text), names = new Set(entries.map(({ name }) => name)), seen = /* @__PURE__ */ new Map(), notes = strange.map(({ line }) => ({ line, says: "isn't NAME=value. It gives nothing." }));
  for (const { line, name, quote, open, raw, valueFrom, valueTo } of entries) {
    const note = (says) => notes.push({ line, name, says });
    if (seen.has(name)) note(`is there twice. This one counts, not line ${seen.get(name)}.`);
    seen.set(name, line);
    if (open) note("begins with a quote that isn't closed. The quote is taken as part of the value.");
    if (quote !== null && raw.includes("\\" + quote)) note("has a backslash before a quote. Some tools read on behind it.");
    if (quote === null && raw.includes("#")) note("has a # without quotes. Passli takes it as part of the value; some tools end the value there.");
    if (quote !== "'" && quote !== "`") {
      const inside = [...raw.matchAll(reference)].map(([, other]) => other), without2 = raw.replace(reference, "");
      if (inside.length) note(inside.every((other) => names.has(other)) ? "takes in another value with ${…}. Passli fills it in; some tools don't." : "has a ${…} that isn't in this file. Passli looks for it in the environment, and otherwise leaves it as it is.");
      if (without2.includes("$")) note("has a $. Passli leaves it as it is; some tools put another value there. To put one in, write ${NAME}.");
    }
    if (quote === '"' && /\\(?![nr"])/.test(text.slice(valueFrom, valueTo))) note("has a backslash in double quotes. Passli leaves it as it is, except for \\n and \\r; some tools change more.");
  }
  return notes.sort((a, b) => a.line - b.line);
}
const after = "\nA='1'\nB=`1`\nC=\"1\"\n";
function written(value) {
  value = normal(value);
  for (const way of [/^[\w./:@+,=~%-]*$/.test(value) ? value : null, `'${value}'`, "`" + value + "`", `"${value}"`, `"${value.replaceAll("\n", "\\n")}"`]) {
    if (way === null || way[0] === '"' && value.search(reference) >= 0) continue;
    const back = read("X=" + way + after).entries;
    if (back.length === 4 && back[0].raw === value && back.slice(1).every(({ raw }) => raw === "1") && valuesOf("X=" + way).get("X") === value) return way;
  }
  throw Error("This value has every kind of quote in it, or a ${…} beside quotes, which a .env text can't hold.");
}
const ended = (text) => text === "" || text.endsWith("\n") ? text : text + "\n";
function withValue(text, name, value) {
  if (!/^[\w.-]+$/.test(name)) throw Error("A name has letters, digits, _, - and . only.");
  const way = written(value);
  return ended(without(text, name)) + name + "=" + way + "\n";
}
const without = (text, name) => read(text).entries.filter((entry) => entry.name === name).reduceRight((rest, { from, to }) => rest.slice(0, from) + rest.slice(to), text);
export {
  namesOf,
  normal,
  notesOn,
  read,
  valuesOf,
  withValue,
  without,
  written
};
