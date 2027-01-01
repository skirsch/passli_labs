// HTTP Message Signatures (RFC 9421) for Passli's public API.
const utf8 = new TextEncoder();
const base64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const base64url = (bytes) => base64(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const covered = '("@method" "@target-uri" "content-digest")';
const signatureTag = "passli-v1";
const signatureAlgorithm = "ecdsa-p256-sha256";
const webSha256 = (bytes) => crypto.subtle.digest("SHA-256", bytes);
async function contentDigest(body = "", sha256 = webSha256) {
  const bytes = typeof body === "string" ? utf8.encode(body) : body;
  return `sha-256=:${base64(await sha256(bytes))}:`;
}
const plain = /^[\x20\x21\x23-\x5b\x5d-\x7e]{1,300}$/;
function signatureParams({ created, nonce, keyid }) {
  if (!Number.isSafeInteger(created) || created < 1 || !plain.test(nonce) || !plain.test(keyid)) throw Error("A signature needs a time, an ID and a key ID.");
  return `${covered};created=${created};nonce="${nonce}";keyid="${keyid}";alg="${signatureAlgorithm}";tag="${signatureTag}"`;
}
const signatureBase = ({ method, url, digest, params }) => `"@method": ${method}
"@target-uri": ${url}
"content-digest": ${digest}
"@signature-params": ${params}`;
async function unpairedKeyId(publicKey) {
  return "key:" + base64url(await crypto.subtle.exportKey("raw", publicKey));
}
const webSigner = (key) => ({ sha256: webSha256, sign: (bytes) => crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, bytes), newId: () => crypto.randomUUID() });
async function signRequest({ method, url, body = "", keyid, privateKey, created = Math.floor(Date.now() / 1e3), nonce }) {
  const signer = typeof privateKey.sign === "function" ? privateKey : webSigner(privateKey);
  const digest = await contentDigest(body, signer.sha256), params = signatureParams({ created, nonce: nonce ?? signer.newId(), keyid });
  const signature = await signer.sign(utf8.encode(signatureBase({ method, url, digest, params })));
  return { "content-digest": digest, "signature-input": `passli=${params}`, signature: `passli=:${base64(signature)}:` };
}
export {
  contentDigest,
  signRequest,
  signatureBase,
  signatureParams,
  unpairedKeyId
};
