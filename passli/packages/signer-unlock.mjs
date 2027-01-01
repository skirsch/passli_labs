// Checks the certificate of one of Passli's signers.
import { decode64, encode64 } from "./identity-protocol/encoding.mjs";
import { sha256 } from "@noble/hashes/sha256";
const SIGNER_CERTIFICATE_FORMAT = "passli.account-signer-certificate.v1";
const SIGNER_CERTIFICATE_FORMAT_V2 = "passli.account-signer-certificate.v2";
const SIGNER_CERTIFICATE_FORMAT_V3 = "passli.account-signer-certificate.v3";
const keysFormat = (format) => format === SIGNER_CERTIFICATE_FORMAT_V2 || format === SIGNER_CERTIFICATE_FORMAT_V3;
const SIGNER_HPKE_SUITE = "X-Wing/HKDF-SHA256/AES-256-GCM";
const SIGNER_ML_KEM_SUITE = "ML-KEM-1024/HKDF-SHA384/AES-256-GCM";
const suiteBytes = { [SIGNER_HPKE_SUITE]: 1216, [SIGNER_ML_KEM_SUITE]: 1568 };
const signerKey = (c) => decode64(c.publicKey, suiteBytes[c.suite] ?? fail("SIGNER_CERTIFICATE_INVALID"));
const text = new TextEncoder();
const part = (value) => {
  const bytes = typeof value === "string" ? text.encode(value) : value, length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, bytes.length);
  return [length, bytes];
};
function frame(...values) {
  const parts = values.flatMap(part), out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const fail = (code) => {
  throw Object.assign(Error(code), { code });
};
const textField = (value, max) => typeof value === "string" && value.length > 0 && value.length <= max && !/[\u0000-\u001f]/.test(value);
const certificateMessage = (c) => c.format === SIGNER_CERTIFICATE_FORMAT_V3 ? frame(SIGNER_CERTIFICATE_FORMAT_V3, c.hostId, c.suite, signerKey(c), decode64(c.statementKey, 32)) : c.format === SIGNER_CERTIFICATE_FORMAT_V2 ? frame(SIGNER_CERTIFICATE_FORMAT_V2, c.hostId, c.suite, decode64(c.publicKey, 1216), decode64(c.statementKey, 32), String(c.issuedAt), String(c.notAfter), c.operatorKeyId) : frame(SIGNER_CERTIFICATE_FORMAT, c.hostId, c.suite, decode64(c.publicKey, 1216), String(c.issuedAt), c.operatorKeyId);
function checkCertificateShape(c) {
  if (c?.format === SIGNER_CERTIFICATE_FORMAT_V3) {
    let good = false;
    try {
      good = Object.keys(c).sort().join() === "format,hostId,publicKey,statementKey,suite" && Object.hasOwn(suiteBytes, c.suite) && textField(c.hostId, 64) && !!signerKey(c) && !!decode64(c.statementKey, 32);
    } catch {
    }
    if (!good) fail("SIGNER_CERTIFICATE_INVALID");
    return;
  }
  if (!c || typeof c !== "object" || ![SIGNER_CERTIFICATE_FORMAT, SIGNER_CERTIFICATE_FORMAT_V2].includes(c.format) || c.suite !== SIGNER_HPKE_SUITE || !textField(c.hostId, 64) || !Number.isSafeInteger(c.issuedAt) || !textField(c.operatorKeyId, 32)) fail("SIGNER_CERTIFICATE_INVALID");
  try {
    decode64(c.publicKey, 1216);
  } catch {
    fail("SIGNER_CERTIFICATE_INVALID");
  }
  if (c.format === SIGNER_CERTIFICATE_FORMAT_V2) {
    if (!Number.isSafeInteger(c.notAfter) || c.notAfter <= c.issuedAt) fail("SIGNER_CERTIFICATE_INVALID");
    try {
      decode64(c.statementKey, 32);
    } catch {
      fail("SIGNER_CERTIFICATE_INVALID");
    }
  }
}
function signerKeyName(certificate) {
  if (!keysFormat(certificate?.format)) throw Object.assign(Error("This is not a signer certificate of version 2 or 3."), { code: "SIGNER_CERTIFICATE_INVALID" });
  return encode64(sha256(frame("passli.account-signer-key.v1", certificate.hostId, certificate.suite, signerKey(certificate), decode64(certificate.statementKey, 32))));
}
async function trustedSigner(certificate, signers) {
  const { signers: _, mlKem: __, ...own } = certificate ?? {};
  checkCertificateShape(own);
  if (!keysFormat(own.format) || typeof signers?.check !== "function") fail("SIGNER_CERTIFICATE_UNTRUSTED");
  return signers.check(certificate);
}
async function sealingSigner(certificate, signers) {
  const { mlKem, ...older } = certificate ?? {};
  if (mlKem !== void 0 && mlKem !== null) {
    let named = false;
    try {
      checkCertificateShape(mlKem);
      named = mlKem.suite === SIGNER_ML_KEM_SUITE && mlKem.hostId === older.hostId;
    } catch {
    }
    if (!named) fail("SIGNER_CERTIFICATE_INVALID");
    await signers.learn(older.signers);
    if (await signers.lists(mlKem)) return trustedSigner(mlKem, signers);
  }
  const own = await trustedSigner(older, signers);
  if (own.suite === SIGNER_HPKE_SUITE && await signers.replaced(own)) throw Object.assign(Error("This Passli server used an older key, so nothing was sent to it. Try again later."), { code: "SIGNER_KEY_REPLACED" });
  return own;
}
const certificateDigest = (c) => encode64(sha256(frame(certificateMessage(c), c.format === SIGNER_CERTIFICATE_FORMAT_V3 ? new Uint8Array(0) : decode64(c.signature, 64))));
function canonicalAccountId(id) {
  if (typeof id !== "string") return null;
  if (/^[0-9a-fA-F]{64}$/.test(id) || /^[0-9a-fA-F]{16}$/.test(id)) return id.toLowerCase();
  if (/^[A-Za-z0-9_-]{10}[AEIMQUYcgkosw048]$/.test(id)) {
    try {
      return hex(decode64(id, 8));
    } catch {
      return null;
    }
  }
  return null;
}
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export {
  canonicalAccountId,
  certificateDigest,
  frame,
  sealingSigner,
  signerKeyName
};
