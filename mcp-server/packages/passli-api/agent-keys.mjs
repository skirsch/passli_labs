// Makes the keys of an AI.
import { generateAgentEncryptionKey } from "../agent-key-seal.mjs";
const curve = { name: "ECDSA", namedCurve: "P-256" };
const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
async function newAgentKeys() {
  const signing = await crypto.subtle.generateKey(curve, true, ["sign", "verify"]), { kty, crv, x, y, d } = await crypto.subtle.exportKey("jwk", signing.privateKey), encryption = await generateAgentEncryptionKey();
  return { agentId: "agent-" + crypto.randomUUID(), signingKey: { kty, crv, x, y, d }, encryptionPrivateKey: encryption.privateKey, encryptionPublicKey: encryption.publicKey };
}
const signingKeyOf = ({ kty, crv, x, y, d }) => crypto.subtle.importKey("jwk", { kty, crv, x, y, d }, curve, false, ["sign"]);
const publicPart = ({ kty, crv, x, y }) => ({ kty, crv, x, y });
export {
  base64url,
  curve,
  newAgentKeys,
  publicPart,
  signingKeyOf
};
