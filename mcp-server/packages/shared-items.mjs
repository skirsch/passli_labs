// Names an item that somebody shared.
const prefix = "shared:";
const sharedItemId = (id) => typeof id === "string" && /^shared:[a-f0-9]{32}$/.test(id) ? id.slice(prefix.length) : null;
const shareKeyAad = (id) => new TextEncoder().encode("passli:sharing:own:v1:" + id + ":key");
export {
  shareKeyAad,
  sharedItemId
};
