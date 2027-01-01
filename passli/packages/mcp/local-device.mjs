// Asks the program passli-device, which keeps this computer's keys, to sign and to open.
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { importOpeningSecret } from "../opening-key.mjs";
import { randomBytes, randomUUID } from "node:crypto";
const protocol = "passli-device 1";
const base64 = (bytes) => Buffer.from(bytes).toString("base64");
const webBase64 = (text) => Buffer.from(text, "base64url").toString("base64");
const openedMs = 6e4;
const deviceFile = (platform = process.platform, arch = process.arch) => platform === "win32" ? "passli-device-win32-x64.exe" : `passli-device-${platform}-${arch}`;
const deviceProgram = (env = process.env) => env.PASSLI_DEVICE || fileURLToPath(new URL(deviceFile(), import.meta.url));
async function openDevice({ as, program = deviceProgram() }) {
  const child = spawn(program, ["serve", "--as", as], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true }), waiting = [];
  let said = "", over = null;
  child.stderr.on("data", (text) => {
    said = (said + text).slice(-2e3);
  });
  const end = (error) => {
    over ??= error;
    for (const { reject } of waiting.splice(0)) reject(over);
  };
  child.on("error", (error) => end(Error("Passli's program passli-device did not start: " + error.message)));
  child.on("close", () => end(Object.assign(Error(said.trim() || "passli-device stopped."), { code: "DEVICE_STOPPED" })));
  child.stdin.on("error", () => {
  });
  const next = () => over ? Promise.reject(over) : new Promise((resolve, reject) => {
    waiting.push({ resolve, reject });
  });
  createInterface({ input: child.stdout }).on("line", (line) => {
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      value = { error: "passli-device gave no answer." };
    }
    waiting.shift()?.resolve(value);
  });
  const ask = async (question) => {
    const answer = next();
    if (!over) child.stdin.write(JSON.stringify(question) + "\n");
    const { output, error, code } = await answer;
    if (error) throw Object.assign(Error("Passli's program passli-device says: " + error), code === "gone" ? { code: "pairing_ended", onlyHere: true } : { code: "NOT_CONNECTED" });
    return Buffer.from(output ?? "", "base64");
  };
  const hello = await next();
  if (hello.protocol !== protocol) {
    child.kill();
    throw Error("Update passli-device: this connector needs a newer one.");
  }
  const opened = /* @__PURE__ */ new Map();
  return {
    accountId: hello.accountId,
    agentId: hello.deviceId,
    name: hello.name,
    keys: hello.keys,
    keyPlace: hello.keyPlace,
    encryptionPublicKey: hello.encryptionPublicKey,
    origin: hello.origin,
    openingSecret: await importOpeningSecret(Buffer.from(hello.openingSecret, "base64")),
    signer: { sign: async (bytes) => new Uint8Array(await ask({ action: "sign", message: base64(bytes) })), sha256: (bytes) => crypto.subtle.digest("SHA-256", bytes), newId: randomUUID },
    async unseal({ enc, ciphertext }, info) {
      const key = enc + "." + ciphertext + "." + base64(info);
      let found = opened.get(key);
      if (!found) {
        found = ask({ action: "unseal", enc: webBase64(enc), info: base64(info), aad: base64(info), ciphertext: webBase64(ciphertext) });
        opened.set(key, found);
        found.catch(() => opened.delete(key));
        setTimeout(() => {
          if (opened.get(key) === found) opened.delete(key);
          void found.then((plain) => plain.fill(0), () => {
          });
        }, openedMs).unref();
      }
      return new Uint8Array(await found);
    },
    encryptionPrivateKey: randomBytes(32).toString("base64url"),
    close() {
      for (const found of opened.values()) void found.then((plain) => plain.fill(0), () => {
      });
      opened.clear();
      child.stdin.end();
    }
  };
}
export {
  deviceFile,
  deviceProgram,
  openDevice
};
