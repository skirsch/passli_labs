# passli

It encrypts the values in your .env file, where it is. The file's key is in Passli, and your computer gets it when a program starts.

To use it, you don't need this source: [Encrypt your .env file](https://passli.app/manual/secrets/env-files).

## Run it from this source

You need Node 22.16 or newer and Go 1.26 or newer.

```
npm install
npm run device
npm link
passli setup
```

`npm test` runs the tests. One of them needs Python with the package cryptography, and is left out without it.

## Where things are

- `packages/cli/passli.mjs`: the start
- `packages/cli/env-file.mjs`: the encryption of the file
- `docs/developers/env-files.md`: the format, with a Node and a Python program that open a file without Passli
- `packages/passli-api/`: the calls to [Passli's public API](https://passli.app/developers)
- `apps/passli-device/`: the program that makes and keeps the keys of this computer

## Changes

This is version 0.1.0. It is written from Passli's own repository at each release. A change made here is overwritten, so please open an issue instead.

[MIT license](LICENSE)
