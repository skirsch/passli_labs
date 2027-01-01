// Pages of the user manual, as on https://passli.app/manual.
const all = [
  { id: "ai-cloud-or-own", title: "Our cloud or your own computer", answers: "Two places for Passli's MCP server.", text: `Your AI reaches Passli through a small program, Passli's MCP server. It runs in our cloud, or on your own computer. You choose, and you can use both.
| | Our cloud | Your own computer |
| Better at | It is less likely that your secrets are exposed | You have more control |
| Works with | Every AI that takes connectors, also ChatGPT, claude.ai and apps on a phone | AIs that run on that computer, such as Claude Code, Codex, Cursor, OpenClaw and Claude Desktop |
| To install | Nothing | One command, and Node.js |
| Updates | We do them | You repeat that command when you want |
| Set it up | [Connect your AI](connect-ai) | [Passli's MCP server on your computer](ai-own-computer) |
## The same in both
- The AI can do the same things, and you allow them the same way, on [Authorizations](authorizations).
- One scan connects it, and it has a line of its own there.
- Passli never gives the AI an API key, a private key or your Recovery PIN.
## Only in our cloud
- An API key that Passli hasn't split in two yet. Open Passli on your phone once, and it also works on your computer.
- Allowing something for all your AIs from a chat. For the one on your computer, do that on [Authorizations](authorizations).` },
  { id: "ai-own-computer", title: "Passli's MCP server on your computer", answers: "Install it, connect an AI, update, remove.", page: "Authorizations", ai: "You can install it and add it to the AI app yourself. The user scans the QR code that setup shows.", text: `For Claude Code, Codex, Cursor, OpenClaw, Claude Desktop and other AIs on the same computer. Is it the right one for you? See [Our cloud or your own computer](ai-cloud-or-own).
It works on Windows, Mac and Linux, with Node.js 22.16 or newer.
## Set it up
1. Open a terminal and type: npm install -g --prefer-online https://passli.app/downloads/passli-mcp.tgz
2. Then type: passli-mcp setup
3. Scan the QR code with Passli on your phone, and approve.
4. The terminal shows what to add to your AI app. Add it, and start the app again.
5. Ask your AI: How many passwords do I have?
At first your phone asks for each thing the AI needs. To be asked less, open [Authorizations](authorizations) and choose what it may do.
## Good to know
- Its keys stay in your computer's security chip if there is one.
- All AI apps on that computer can share the connection. For one with rights of its own, type: passli-mcp setup --as work. Then do steps 3 and 4 for it.
- To update, quit your AI apps, do step 1 again, and start them. You don't scan again.
- To remove it, type: passli-mcp remove. Then take Passli out of your AI app.
- The SHA-256 of the file in step 1: https://passli.app/downloads/passli-mcp-release.json
## What can go wrong
- **npm says EACCES:** put sudo in front of the command in step 1.
- **Passli is not connected on this computer:** do steps 2 and 3 again.
- **This API key isn't split yet:** open Passli on your phone once, then try again.
- The AI doesn't find Passli: start the AI app again after step 4.` }
];
export {
  all as default
};
