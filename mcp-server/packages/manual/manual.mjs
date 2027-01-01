// The user manual: its chapters.
import { default as gettingStarted } from "./getting-started.mjs";
import { default as websites } from "./websites.mjs";
import { default as approvals } from "./approvals.mjs";
import { default as keys } from "./keys.mjs";
import { default as passwords } from "./passwords.mjs";
import { default as secrets } from "./secrets.mjs";
import { default as information } from "./information.mjs";
import { default as devices } from "./devices.mjs";
import { default as ais } from "./ais.mjs";
import { default as servers } from "./servers.mjs";
import { default as people } from "./people.mjs";
import { default as crypto } from "./crypto.mjs";
import { default as account } from "./account.mjs";
import { default as settings } from "./settings.mjs";
import { default as troubles } from "./troubles.mjs";
const site = "https://passli.app";
const manualAddress = site + "/manual";
const chapters = Object.freeze([gettingStarted, websites, approvals, keys, passwords, secrets, information, devices, ais, servers, people, crypto, account, settings, troubles].map((chapter) => Object.freeze({ ...chapter, pages: Object.freeze(chapter.pages.map((page) => Object.freeze({ ...page, chapter: chapter.id, path: chapter.id + "/" + page.id }))) })));
const manualPages = Object.freeze(chapters.flatMap(({ pages }) => pages));
const byId = new Map(manualPages.map((page) => [page.id, page]));
function linkedPage(to) {
  const [id, heading = ""] = to.split("#"), page = byId.get(id);
  return page && { page, heading };
}
const addressOf = (place = "", heading = "") => manualAddress + (place ? "/" + place : "") + (heading ? "#" + heading : "");
export {
  addressOf,
  linkedPage,
  manualPages
};
