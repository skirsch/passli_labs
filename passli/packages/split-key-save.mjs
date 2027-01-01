// Saves an API key in two halves.
import { isSplitKey, splitError, splitValue } from "./split-api-keys.mjs";
import { entryService, serviceId, serviceKeyLimits, serviceValueShown } from "./service-keys.mjs";
import { isPlace, saveCall } from "./split-api-calls.mjs";
import { canonicalAccountId } from "./signer-unlock.mjs";
import { encode64 } from "./identity-protocol/encoding.mjs";
const isSecret = (key) => !isSplitKey(key) && !serviceValueShown(key.name);
const placesOf = (keys) => JSON.stringify(keys.filter((key) => isPlace(key.name)).map(({ name, value }) => [serviceId(name), value]).sort());
const has = (error, code) => error?.code === code || error?.reason === code;
const keySplit = "API_KEY_SPLIT";
const oneLine = (value, most) => typeof value === "string" && !!value && value.length <= most && !/[\u0000-\u001f\u007f]/.test(value);
function unfit(name, keys) {
  const { name: nameMost, value: valueMost, values } = serviceKeyLimits, places = keys.filter((key2) => isPlace(key2.name));
  if (keys.length > values) return `it has more than ${values} keys`;
  if (!oneLine(entryService(name), nameMost)) return `the name of the service is longer than ${nameMost} characters`;
  const key = keys.find((item) => !oneLine(item.name, nameMost));
  if (key) return `the name of a key is longer than ${nameMost} characters, or has a line break in it`;
  const place = places.find((item) => !oneLine(item.value, 500));
  if (place) return `"${place.name}" is empty or longer than 500 characters`;
  if (new Set(places.map((item) => serviceId(item.name))).size !== places.length) return "an address is there twice";
  const long = keys.find((item) => !isSplitKey(item) && (isSecret(item) && !item.value || item.value.length > valueMost));
  return long ? `"${long.name}" is empty or longer than ${valueMost} characters` : null;
}
async function splitKeys({ accountId, entryId, name, keys }, { random, ...options }) {
  const service = entryService(name), places = keys.filter((key) => isPlace(key.name)), next = [], halves = [];
  for (const key of keys) {
    if (!isSecret(key)) {
      next.push(key);
      continue;
    }
    const value = splitValue(key.value, random);
    try {
      halves.push(await saveCall({ accountId, entryId, name: key.name, service, places, value }, { ...options, random }));
      next.push({ name: key.name, split: value.split, half: encode64(value.user) });
    } finally {
      for (const half of [value.user, value.passli, value.hash]) half.fill(0);
    }
  }
  return { keys: next, split: next.filter(isSplitKey).map((key) => key.split), halves };
}
async function saveSplitKeys({ accountId, entryId, name, keys, before = null, splits, cannot, whole = false, signer, send }, { now = Date.now, ...options }) {
  const old = (before?.keys ?? []).filter(isSplitKey), kept = keys.filter(isSplitKey), secrets = keys.filter(isSecret);
  if (kept.length) {
    if (whole) throw splitError("This key is split between you and Passli, so Passli’s AI assistant can’t use it.", keySplit);
    if (serviceId(entryService(name)) !== serviceId(entryService(before.name)) || placesOf(keys) !== placesOf(before.keys)) throw splitError(`${kept.map((key) => `"${key.name}"`).join(" and ")} can be used only for the service and address it was saved with. Enter ${kept.length > 1 ? "these keys" : "it"} again to change them.`, keySplit);
    const why2 = unfit(name, keys);
    if (why2) throw splitError(`This can't be saved, because ${why2}. Nothing was changed.`);
    if (!secrets.length) return { reply: await send(keys, { split: kept.map((key) => key.split) }), keys, whole: null };
  }
  const asBefore = async (why2) => ({ reply: await send(keys, old.length ? { split: [] } : {}), keys, whole: why2 });
  if (whole || !secrets.length) return asBefore(null);
  const because = (why2) => "This key is not split between you and Passli, because " + why2 + ".";
  const reason = cannot ?? (splits === void 0 ? because("Passli’s servers did not offer it") : !splits ? because("the Passli app on the phone has not set up this account for it yet") : null);
  const saved = (key) => !!before?.keys.some((item) => isSecret(item) && item.value === key.value), keepWhole = !old.length && secrets.some(saved);
  if (!kept.length && secrets.every(saved)) return asBefore(null);
  const why = unfit(name, keys);
  if (why) return asBefore(because(why));
  for (let tries = 0; ; tries++) {
    const certificate = !reason && canonicalAccountId(accountId) ? await signer() : null;
    if (!certificate) {
      if (kept.length) throw splitError(reason ? reason + " The other keys of this entry are split, so nothing was saved." : "Passli can’t split a key at the moment. Nothing was saved. Try again later.");
      return asBefore(reason ?? because("Passli’s servers did not offer it"));
    }
    const made = await splitKeys({ accountId, entryId, name, keys }, { ...options, certificate, now: now() });
    try {
      return { reply: await send(made.keys, { split: made.split, halves: made.halves, ...keepWhole ? { keepWhole } : {} }), keys: made.keys, whole: null };
    } catch (error) {
      if (has(error, "API_KEY_SEAL_AGAIN") && !tries) continue;
      if (!has(error, "API_KEY_STAYS_WHOLE") || kept.length) throw error;
      return asBefore(error.message);
    }
  }
}
export {
  saveSplitKeys
};
