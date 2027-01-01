// Reads a value typed into the terminal without showing it.
import { emitKeypressEvents } from "node:readline";
function typedHidden(question, { input = process.stdin, output = process.stderr } = {}) {
  return new Promise((resolve, reject) => {
    let value = "", pasting = false, entered = false, more = false;
    const close = (work) => {
      input.off("keypress", key);
      input.setRawMode(false);
      input.pause();
      output.write("\x1B[?2004l\n");
      work();
    };
    const key = (letters, { name, ctrl, sequence } = {}) => {
      if (entered) {
        if (name !== "enter") more = true;
        return;
      }
      if (name === "paste-start" || name === "paste-end") {
        pasting = name === "paste-start";
        return;
      }
      if (pasting) {
        value += (sequence ?? letters ?? "").replace(/\r\n?/g, "\n");
        return;
      }
      if (ctrl && ["c", "d"].includes(name)) return close(() => reject(Object.assign(Error("Nothing was changed."), { code: "INTERRUPTED" })));
      if (name === "return" || name === "enter") {
        entered = true;
        setTimeout(() => close(() => more ? reject(Error("This has several lines, so nothing was changed. Put it into a file and type: passli add NAME < FILE")) : resolve(value)), 20);
        return;
      }
      if (name === "backspace") value = [...value].slice(0, -1).join("");
      else if (!ctrl && letters && !/[\u0000-\u001f\u007f]/.test(letters)) value += letters;
    };
    output.write(question + "\x1B[?2004h");
    emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    input.on("keypress", key);
  });
}
export {
  typedHidden
};
