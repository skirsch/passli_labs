// Finds pages of the user manual.
const empty = new Set("a an and any are work working works not back passli's set setup up as at be by can could do does for from get have how i if in into is it its me my of on one or our passli please should so that the their them then there this to use used using want was we what when where which who why will with would you your".split(" "));
const same = new Map(Object.entries({ "2fa": ["totp"], mfa: ["totp"], otp: ["totp"], authenticator: ["totp"], logins: ["password"], credential: ["password"], yubikey: ["security"], fingerprint: ["face"], faceid: ["face"], biometric: ["face"], remove: ["delete"], erase: ["delete"], restore: ["recover"], recovery: ["recover"], recover: ["restore"], stolen: ["lost"], revert: ["undo"], rollback: ["undo"], history: ["changes"], computer: ["browser"], laptop: ["browser"], iphone: ["phone"], mobile: ["phone"], ipad: ["phone"], money: ["crypto"], pay: ["payment"], wallet: ["crypto"], bitcoin: ["crypto"], chatgpt: ["ai"], claude: ["ai"], grok: ["ai"], mcp: ["ai"], connector: ["ai"], assistant: ["ai"], bug: ["feedback"], autofill: ["fill"], price: ["cost"], free: ["cost"], login: ["signin", "password"], signin: ["login"], signout: ["logout"], see: ["read"], privacy: ["read"] }));
const stem = (word) => word.length > 4 ? word.replace(/(ations?|ings?|ed|es|s)$/, "") : word.replace(/s$/, "");
const words = (text) => (text.toLowerCase().replace(/\b(back|log|sign|set) ?(up|in|out)\b/g, "$1$2").normalize("NFKD").match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !empty.has(word));
const helpLimit = 300;
const mostFound = 5;
function createSearch(pages) {
  let known;
  function index() {
    if (known) return known;
    const entries = pages.map((section) => ({ section, title: new Set(words(section.title).map(stem)), line: new Set(words(section.answers).map(stem)), body: words(section.text).map(stem) })), seen = /* @__PURE__ */ new Map();
    for (const { title, line, body } of entries) for (const word of /* @__PURE__ */ new Set([...title, ...line, ...body])) seen.set(word, (seen.get(word) ?? 0) + 1);
    return known = { entries, seen };
  }
  return function find(question) {
    const { entries, seen } = index(), exact = question.trim().toLowerCase(), wanted = /* @__PURE__ */ new Map();
    for (const word of words(question.slice(0, helpLimit))) {
      wanted.set(stem(word), 1);
      for (const other of (same.get(word) ?? []).map(stem)) if (!wanted.has(other)) wanted.set(other, 0.6);
    }
    if (!wanted.size) {
      const plain = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [], asked = plain(question.slice(0, helpLimit));
      return asked.length ? entries.filter(({ section }) => {
        const title = plain(section.title);
        return asked.every((word) => title.includes(word));
      }).slice(0, mostFound).map(({ section }) => section) : [];
    }
    const scored = entries.map(({ section, title, line, body }, at) => {
      let score = [section.title.toLowerCase(), section.id].includes(exact) ? 1e3 : 0;
      for (const [word, weight] of wanted) {
        if (!seen.has(word)) continue;
        const count = body.filter((item) => item === word).length;
        score += weight * Math.log(1 + entries.length / seen.get(word)) * ((title.has(word) ? 3 : 0) + (line.has(word) ? 2 : 0) + count / (count + 1) * 2 / (1 + body.length / 400));
      }
      return { score, at, section };
    }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score || a.at - b.at);
    return scored.filter(({ score }) => score >= scored[0].score * 0.35).slice(0, mostFound).map(({ section }) => section);
  };
}
export {
  createSearch,
  helpLimit
};
