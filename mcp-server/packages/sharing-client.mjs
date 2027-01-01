// Opens the copy of a shared item.
import { openCard, openValue } from "./sharing.mjs";
const problem = (message, code, more) => Object.assign(Error(message), { code, ...more });
function openSharedCopy({ received, shareKey, mine, reply }) {
  const bound = { shareKey, id: received.id, item: received.item, from: received.publicKey, to: mine, content: reply.content }, card = openCard({ ...bound, sealed: reply.card }), same = (a, b) => JSON.stringify([...a || []].sort()) === JSON.stringify([...b || []].sort());
  if (!same(card.origins, received.origins) || !same(card.frameSites, received.frameSites)) throw problem("The website of this login changed. Open Sharing and accept it again.", "sites");
  return { value: openValue({ ...bound, sealed: reply.value }).value, username: card.username ?? "" };
}
export {
  openSharedCopy
};
