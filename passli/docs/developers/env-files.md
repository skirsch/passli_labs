# Encrypted .env files

The command `passli` encrypts the values in a .env file. The file stays where it is and can go into Git. Its key is in Passli, or wherever you keep it. This page has the format and two short programs that open a file without Passli. How to use the command is in the [manual](https://passli.app/manual), under Secrets.

## Install

One download for Windows, Mac and Linux. It needs Node 22.16 or newer.

Windows, and Node from Homebrew or nvm:

```
npm install -g --prefer-online https://passli.app/downloads/passli.tgz
```

Mac and Linux:

```
sudo -H npm install -g --prefix /usr/local --prefer-online https://passli.app/downloads/passli.tgz
```

The [SHA-256 of the file](https://passli.app/downloads/passli-release.json) is public. Nothing runs while it installs.

## The file

```
# passli 1 file=3b0c5d2e-7a41-4c1e-9d55-0f6a2b8c9d10 key=9f21ab34-6c0d-4e8b-8a77-1d2e3f405162 https://passli.app/manual/secrets/env-files
# passli:vT0kq3…
DATABASE_URL=passli:Qm9iYm…
STRIPE_KEY=passli:x81Lz0…
```

- The first line has the format's version, the file's ID and the key's ID. Both IDs are random. None of them is secret.
- Names, order and empty lines are readable. So is how long each value is.
- Behind `NAME=` stands `passli:` and, in base64url without `=`, a nonce of 12 bytes, the encrypted text and a tag of 16 bytes: AES-256-GCM with a new random nonce each time. The encrypted text is everything that stood behind `NAME=`, with quotes, line breaks and a comment behind it.
- A line that is a comment is encrypted whole, as `# passli:…`.
- The additional data of each is the text `passli-env 1`, the file's ID, the key's ID and the name, with a line break between them. For a comment the name is `#`. So a value opens only in its own file and under its own name.
- A first line that goes on with `open` after the key's ID is a file that somebody is editing. Its values are in the open.
- A line that somebody adds by hand may be in the open. The next `passli run`, `add` or `encrypt` encrypts it.

Two branches that add different names with `passli add` merge in Git as usual. After `decrypt` and `encrypt` every line is different, so two branches that both did that don't. Nothing shows that somebody took a line out, or put an older line of the same file back.

## The key

`passli key download` gives one line:

```
passli-key:1:9f21ab34-6c0d-4e8b-8a77-1d2e3f405162:bWFkZS11cC1rZXktbm90LWEtcmVhbC1vbmUtMTIzNDU
```

Behind the key's ID stand 32 random bytes in base64url. `passli run --key-file FILE` takes it from a file, and the environment variable `PASSLI_KEY` holds the same line. Both may have several keys, one on each line. The program that is started doesn't get `PASSLI_KEY`.

In Passli the key is a secret whose ID is the key's ID and whose value is this line. So a program with access to the secret can read it through the [API](https://passli.app/developers/encrypted-values).

## Open a file without Passli

Both programs print the file as it was, with line ends of Linux. They take the key from `PASSLI_KEY`.

Node:

```js
// open-env.js: node open-env.js .env
import {readFileSync} from 'node:fs';
import {createDecipheriv} from 'node:crypto';
const [top,...lines]=readFileSync(process.argv[2],'utf8').split(/\r?\n/);
const [,file,id]=/^# passli 1 file=(\S+) key=(\S+)/.exec(top);
const key=Buffer.from(process.env.PASSLI_KEY.split(/\s+/).find(line=>line.startsWith(`passli-key:1:${id}:`)).split(':')[3],'base64url');
const open=(name,sealed)=>{
  const bytes=Buffer.from(sealed,'base64url'),cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12),{authTagLength:16});
  cipher.setAAD(Buffer.from(`passli-env 1\n${file}\n${id}\n${name}`));cipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]).toString();
};
process.stdout.write(lines.map(line=>line
  .replace(/^# passli:([\w-]+)$/,(_,sealed)=>open('#',sealed))
  .replace(/^(\s*(?:export\s+)?([\w.-]+)\s*[=:]\s*)passli:([\w-]+)$/,(_,before,name,sealed)=>before+open(name,sealed))).join('\n'));
```

Python, with the package `cryptography`:

```python
# open_env.py: python open_env.py .env
import base64, os, re, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
top, *lines = open(sys.argv[1], encoding="utf-8").read().split("\n")
file, key_id = re.match(r"# passli 1 file=(\S+) key=(\S+)", top).groups()
raw = lambda text: base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
key = next(raw(line.split(":")[3]) for line in os.environ["PASSLI_KEY"].split() if line.startswith(f"passli-key:1:{key_id}:"))
def show(name, sealed):
    data = raw(sealed)
    return AESGCM(key).decrypt(data[:12], data[12:], f"passli-env 1\n{file}\n{key_id}\n{name}".encode()).decode()
for number, line in enumerate(lines):
    if found := re.fullmatch(r"# passli:([\w-]+)", line):
        line = show("#", found[1])
    elif found := re.fullmatch(r"(\s*(?:export\s+)?([\w.-]+)\s*[=:]\s*)passli:([\w-]+)", line):
        line = found[1] + show(found[2], found[3])
    sys.stdout.write(("\n" if number else "") + line)
```

## Who opens the file

Passli gives the key to a paired computer, and the key's level decides what is asked first. The server checks that, so a changed program can't skip it.

| | |
| --- | --- |
| Level 1, the start | Nothing, while the computer is connected. Any program that runs as you on this computer can open the file |
| Level 2 and 3 | Your phone asks, with the name of the file. There you choose: Only this time, 1 hour, 8 hours or Until I end it |

Also while an approval lasts, `passli run` gets the key from Passli each time and keeps no copy. Many runs at the same moment wait for one question. You can end the approval under Authorizations, or with `passli lock`.

`passli lock` disables this computer's authorization at Passli. After that only your phone can open it again.

## Programs that read .env themselves

`passli run` puts the values into the program's environment. What your terminal has already set stays. `dotenv` for Node, `python-dotenv` and `node --env-file` do the same by default: they find the encrypted file, and leave the values that are set. With `override: true`, or a tool that only reads the file, such as `env_file` in Docker Compose, the program gets the encrypted text. There, list the names under `environment` and start it with `passli run -- docker compose up`. Docker then keeps the values in plain text in its own files. To avoid that, start `passli` inside the container, as below.

## On a server

Log in over SSH as the account that runs your service, type `passli setup` and scan. At Level 1 the service then starts by itself, also at night.

```ini
[Service]
User=shop
WorkingDirectory=/srv/shop
ExecStart=/usr/bin/passli run --file .env.production -- /usr/bin/node server.js
Restart=on-failure
RestartSec=10
KillMode=mixed
```

If Passli can't be reached, `passli run` ends with code 1 and starts nothing, so systemd tries again. With `--key-file` it needs no Passli.

## In Docker

Start `passli` inside the container. Values that you give with `-e` or Compose are in plain text in Docker's own files.

```dockerfile
RUN npm install -g https://passli.app/downloads/passli.tgz
ENTRYPOINT ["passli", "run", "--file", ".env.production", "--"]
CMD ["node", "server.js"]
```

```
docker run -it --entrypoint passli -v shop-passli:/root/.passli shop setup
docker run -v shop-passli:/root/.passli shop
```

The first line is for the scan, once. The volume holds the keys of this pairing. To stop it, end it in Passli under Authorizations.
