// The way to Passli's sender, which puts a split API key together for one request.
import { randomBytes } from "node:crypto";
import { callerOf, deviceScheme } from "./device-test.mjs";
const failed = (code, unknown) => Object.assign(Error("The key sender did not send this."), { code, unknown });
function createDoorSender({ origin = "https://mcp.passli.app", fetchImpl = fetch, timeoutMs = 1e5 } = {}) {
  const url = `${origin}/mcp?transaction=${randomBytes(6).toString("base64url")}`;
  async function ask(input, ms) {
    const response = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json", authorization: deviceScheme }, body: JSON.stringify(input), redirect: "error", signal: AbortSignal.timeout(ms) });
    return { status: response.status, body: await response.json() };
  }
  return {
    proof() {
      const secret = randomBytes(32).toString("base64url");
      return { secret, caller: callerOf(secret) };
    },
    async identity() {
      const { status, body } = await ask({ action: "sender" }, 1e4);
      if (status !== 200 || !body?.sender) throw failed("SENDER_UNAVAILABLE", false);
      return body.sender;
    },
    async send(line, { said, proof, body }) {
      let answer;
      try {
        answer = await ask({ action: "send", line, call: said, caller: proof.secret, ...body === void 0 ? {} : { body: Buffer.from(body).toString("base64") } }, timeoutMs);
      } catch {
        throw failed("SENDER_UNAVAILABLE", true);
      }
      if (answer.status === 200) {
        if (answer.body?.unknown) throw failed("SENDER_OUTCOME_UNKNOWN", true);
        return answer.body;
      }
      if (answer.status === 429) throw failed("SENDER_ACCOUNT_BUSY", false);
      throw failed("SENDER_UNAVAILABLE", ![400, 409, 413].includes(answer.status));
    }
  };
}
export {
  createDoorSender
};
