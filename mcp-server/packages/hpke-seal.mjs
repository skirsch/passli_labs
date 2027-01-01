// Encrypts something for one receiver, in the form of that receiver's key.
import { formOfKey, sealForm } from "./seal-forms.mjs";
import { newSealKey, open, seal } from "./ml-kem-seal.mjs";
import { Aes256Gcm, CipherSuite, HkdfSha256 } from "@hpke/core";
import { XWing } from "@hpke/hybridkem-x-wing";
import { decode64 as bytes, encode64 as text } from "./identity-protocol/encoding.mjs";
const suite = () => new CipherSuite({ kem: new XWing(), kdf: new HkdfSha256(), aead: new Aes256Gcm() });
const randomBytes = (size) => globalThis.crypto.getRandomValues(new Uint8Array(size));
async function sealBytes(publicKey, info, aad, plain) {
  if (formOfKey(publicKey) === sealForm) return seal({ publicKey, info, aad, plain: Uint8Array.from(plain), randomBytes });
  const s = suite(), sender = await s.createSenderContext({ recipientPublicKey: await s.kem.deserializePublicKey(bytes(publicKey)), info });
  const ciphertext = await sender.seal(plain, aad);
  return { enc: text(new Uint8Array(sender.enc)), ciphertext: text(new Uint8Array(ciphertext)) };
}
async function hpkeSeal(publicKey, info, aad, plaintext) {
  const plain = bytes(plaintext);
  try {
    return await sealBytes(publicKey, bytes(info), bytes(aad), plain);
  } finally {
    plain.fill(0);
  }
}
async function hpkePrivateKey(raw) {
  if (raw?.length === 64) return Object.freeze({ form: sealForm, seed: Uint8Array.from(raw) });
  if (raw?.length !== 32) throw Error("This is not a private key.");
  return suite().kem.deserializePrivateKey(Uint8Array.from(raw));
}
async function forgetPrivateKey(key) {
  try {
    (await key)?.seed?.fill(0);
  } catch {
  }
}
async function hpkeOpen(key, { form, enc, ciphertext }, info, aad) {
  const own = await key;
  if ((own.form === sealForm ? sealForm : void 0) !== form) throw Error("This was sealed for another kind of key.");
  if (form === sealForm) return open({ privateKey: own.seed, info, aad, sealed: { form, enc, ciphertext } });
  const context = await suite().createRecipientContext({ recipientKey: own, enc: bytes(enc), info });
  return new Uint8Array(await context.open(bytes(ciphertext), aad));
}
async function hpkeKeyPair() {
  return newSealKey(randomBytes);
}
async function olderKeyPair() {
  const s = suite(), pair = await s.kem.generateKeyPair();
  return { publicKey: text(new Uint8Array(await s.kem.serializePublicKey(pair.publicKey))), privateKey: new Uint8Array(await s.kem.serializePrivateKey(pair.privateKey)) };
}
export {
  forgetPrivateKey,
  hpkeKeyPair,
  hpkeOpen,
  hpkePrivateKey,
  hpkeSeal,
  olderKeyPair,
  sealBytes
};
