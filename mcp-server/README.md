# Passli's MCP server on your own computer

It gives the AI apps on your computer the same tools as Passli's connector in the cloud. The keys of the connection stay on your computer, in its security chip if it has one.

To use it, you don't need this source: [Passli's MCP server on your computer](https://passli.app/manual/ais/ai-own-computer).

## Run it from this source

You need Node 22.16 or newer and Go 1.26 or newer.

```
npm install
npm run device
npm link
passli-mcp setup
```

`npm test` runs the tests.

## Where things are

- `packages/mcp/local.mjs`: the start
- `packages/mcp/tools.mjs`: the tools that an AI sees
- `packages/passli-api/`: the calls to [Passli's public API](https://passli.app/developers)
- `packages/`: the encryption, and the rules that everything shares
- `apps/passli-device/`: the program that makes and keeps the keys

## Changes

This is version 0.1.108. It is written from Passli's own repository at each release. A change made here is overwritten, so please open an issue instead.

[MIT license](LICENSE)
