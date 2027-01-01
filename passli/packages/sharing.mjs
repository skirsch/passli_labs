// The formats of sharing an item with another person or a group.
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";
import { hmac } from "@noble/hashes/hmac";
import { sha256 } from "@noble/hashes/sha256";
import { gcm } from "@noble/ciphers/aes";
const domain = "passli:share:v1";
const open = (key, aad, sealed2) => gcm(key, hexToBytes(sealed2.nonce), aad).decrypt(hexToBytes(sealed2.ciphertext));
const copyAad = ({ part, id, item, from, to, content }) => utf8ToBytes(JSON.stringify([domain, part, id, item, from, to, content]));
const unpacked = (bytes) => {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } finally {
    bytes.fill(0);
  }
};
const openCard = ({ shareKey, sealed: sealed2, ...bound }) => unpacked(open(shareKey, copyAad({ ...bound, part: "card" }), sealed2));
const openValue = ({ shareKey, sealed: sealed2, ...bound }) => unpacked(open(shareKey, copyAad({ ...bound, part: "value" }), sealed2));
const sealed = (key, facts) => bytesToHex(hmac(sha256, key, utf8ToBytes(JSON.stringify([domain, ...facts]))));
export {
  openCard,
  openValue
};
