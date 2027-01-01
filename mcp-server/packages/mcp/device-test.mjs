// Names the computer that makes a request.
import { createHash } from "node:crypto";
const deviceScheme = "Passli-Device";
const callerOf = (secret) => createHash("sha256").update("passli-key-sender-caller-v1:" + secret).digest("base64url");
export {
  callerOf,
  deviceScheme
};
