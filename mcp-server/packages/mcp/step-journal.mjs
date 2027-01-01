// What a step has done so far, so that nothing is done twice.
const signedMs = 27e4;
const kept = (error) => ({ message: error.message, ...error });
const raise = ({ message, ...rest }) => {
  throw Object.assign(Error(message), rest);
};
const unclearStep = () => Object.assign(Error("This step was interrupted."), { code: "STEP_UNCLEAR", unknown: true });
function createJournal({ entries = [], save, now = Date.now }) {
  const earlier = [...entries];
  function entryOf(name, reads = false) {
    const at = reads ? earlier.findIndex((entry2) => entry2.name === name) : earlier.findIndex((entry2) => !entry2.reads);
    if (at >= 0) {
      const [entry2] = earlier.splice(at, 1);
      if (entry2.name !== name) throw unclearStep();
      return entry2;
    }
    const entry = { name, ...reads ? { reads } : {} };
    entries.push(entry);
    return entry;
  }
  const answerOf = (entry) => entry.error ? raise(entry.error) : structuredClone(entry.answer);
  async function finish(entry, work) {
    try {
      entry.answer = await work() ?? null;
    } catch (error) {
      entry.error = kept(error);
    }
    entry.done = true;
    delete entry.signed;
    return answerOf(entry);
  }
  return {
    entries,
    async call(signer, method, path, value) {
      const reads = method === "GET", entry = entryOf(method + " " + path, reads);
      if (entry.done) return answerOf(entry);
      if (entry.signed && now() - entry.at >= signedMs) throw unclearStep();
      const signed = entry.signed ?? await signer.sign(method, path, value);
      const again = !reads && !!entry.signed;
      if (!reads && !entry.signed) {
        Object.assign(entry, { signed, at: now() });
        await save();
      }
      return finish(entry, async () => {
        try {
          return await signer.send(signed);
        } catch (error) {
          if (again && error.status === 429) error.unknown = true;
          throw error;
        }
      });
    },
    async wait(name, work) {
      const entry = entryOf(name);
      if (entry.done) return answerOf(entry);
      await save();
      return finish(entry, work);
    },
    async outside(name, repeats, work) {
      const entry = entryOf(name);
      if (entry.done) return answerOf(entry);
      if (!repeats) {
        if (entry.begun) throw unclearStep();
        entry.begun = true;
        await save();
      }
      return finish(entry, work);
    }
  };
}
export {
  createJournal,
  unclearStep
};
