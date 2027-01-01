// One connection of an AI app to Passli: pairing it, and using it.
const isEnded = (error) => ["pairing_ended", "MCP_ACCESS_ENDED"].includes(error?.code);
export {
  isEnded
};
