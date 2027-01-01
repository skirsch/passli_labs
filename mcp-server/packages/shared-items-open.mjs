// Opens an item that somebody shared.
import { shareKeyAad, sharedItemId } from "./shared-items.mjs";
import { decode64 } from "./identity-protocol/encoding.mjs";
import { hexToBytes } from "@noble/hashes/utils";
import { openSharedCopy } from "./sharing-client.mjs";
async function openSharedForAgent(itemKey, { id, sites, origins = sites, frameSites, sealed, shared }) {
  const share = sharedItemId(id);
  if (!share) throw Error("This is not a shared item.");
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode64(sealed.iv, 12), additionalData: shareKeyAad(share) }, await crypto.subtle.importKey("raw", itemKey, "AES-GCM", false, ["decrypt"]), decode64(sealed.ciphertext)));
  let shareKey;
  try {
    shareKey = hexToBytes(new TextDecoder().decode(plain));
    return openSharedCopy({ received: { id: share, item: shared.item, publicKey: shared.publicKey, origins: origins ?? [], frameSites: frameSites ?? [] }, shareKey, mine: shared.to, reply: shared });
  } finally {
    plain.fill(0);
    shareKey?.fill(0);
  }
}
export {
  openSharedForAgent
};
