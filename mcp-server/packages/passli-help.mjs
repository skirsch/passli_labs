// Finds the pages of the user manual that answer a question.
import { createSearch, helpLimit } from "./manual/search.mjs";
import { addressOf, linkedPage, manualPages } from "./manual/manual.mjs";
import { phonePages } from "./phone-pages.mjs";
const mostRead = 10;
const phoneOnlyPages = Object.freeze(["AutoFill", "Account and backups", "Recent requests", "How to use Passli"]);
const pageAddress = (name) => "https://passli.app/?page=" + encodeURIComponent(name.replace(/\s+/g, "-"));
function whereIs(page) {
  const phone = phonePages.includes(page), web = !phoneOnlyPages.includes(page);
  return { where: web && phone ? "passli.app and the phone app" : web ? "passli.app" : "the phone app", ...web ? { open: pageAddress(page) } : {} };
}
const cannot = "You cannot do this through this connection. Tell the user how, and give the page.";
const plain = (text) => text.replace(/^!\[.*\n?/gm, "").replace(/ !\[[^\]]*\]\([^)]*\)$/gm, "").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, words, to) => linkedPage(to) ? `${words} (read ${linkedPage(to).page.id})` : `${words} (${to})`);
const helpSections = Object.freeze(manualPages.map(({ id, title, answers, text, page, ai, path }) => ({ id, title, answers, text: plain(text), address: addressOf(path), ...page ? { ai: ai ?? cannot, page, ...whereIs(page) } : {} })));
const findSections = createSearch(helpSections);
const brief = ({ id, title, answers }) => ({ id, title, answers });
const whole = ({ answers, ...section }) => section;
function passliHelp({ find, read } = {}) {
  if (read?.length && find === void 0) {
    const at = (id) => helpSections.find((section) => section.id === id), unknown = read.filter((id) => !at(id));
    return { sections: [...new Set(read)].map(at).filter(Boolean).map(whole), ...unknown.length ? { unknown, next: "Call without find or read for the list of IDs." } : {} };
  }
  if (find === void 0) return { sections: helpSections.map(brief), next: "Call again with read and the IDs you need." };
  const [first, ...others] = findSections(find);
  if (read?.length) return { ...passliHelp({ read }), others: [first, ...others].filter((section) => section && !read.includes(section.id)).map(brief) };
  return first ? { best: whole(first), others: others.map(brief), next: "If best does not answer it, read one of others." } : { others: [], next: "The manual has nothing on these words. Try other words, or call without find for the list. If it is not there, tell the user so." };
}
export {
  helpLimit,
  mostRead,
  passliHelp
};
