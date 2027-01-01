// How keys and sealed values look in the two forms that are in use.
import { sealForm, validSealKey } from "./ml-kem-shapes.mjs";
import { decode64 } from "./identity-protocol/encoding.mjs";
const X_WING_KEY_BYTES = 1216;
const invalid = () => {
  throw Object.assign(Error("This key or sealed value has an unknown format."), { code: "SEAL_FORM_INVALID" });
};
const sized = (value, bytes) => {
  try {
    return decode64(value, bytes).length === bytes;
  } catch {
    return false;
  }
};
const formOfKey = (publicKey) => validSealKey(publicKey) ? sealForm : sized(publicKey, X_WING_KEY_BYTES) ? void 0 : invalid();
export {
  formOfKey,
  sealForm
};
