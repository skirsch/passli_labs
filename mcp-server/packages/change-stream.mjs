// Waits until something changed, over an event stream.
async function waitForChange(reply, connect, signal, connected = () => {
}, changed) {
  if (!reply?.changeTicket || !["https://api.passli.app", "https://beta.passli.app"].includes(reply.streamOrigin)) throw Error("Change subscription unavailable");
  const response = await connect(reply.streamOrigin, reply.changeTicket, signal);
  if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("text/event-stream")) throw Object.assign(Error("Change stream unavailable"), { response });
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = "";
  try {
    await connected();
    while (!signal.aborted) {
      const part = await reader.read();
      if (part.done) throw Error("Updates disconnected — return to this tab or refresh to reconnect");
      buffer += decoder.decode(part.value, { stream: true });
      let end;
      while ((end = buffer.indexOf("\n\n")) >= 0) {
        const frame = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (frame.length > 8192) throw Error("Invalid change stream");
        if (frame === "data: changed") {
          if (!changed) return;
          await changed();
          if (signal.aborted) return;
        }
      }
      if (buffer.length > 8192) throw Error("Invalid change stream");
    }
  } finally {
    await reader.cancel().catch(() => {
    });
    reader.releaseLock();
  }
}
export {
  waitForChange
};
