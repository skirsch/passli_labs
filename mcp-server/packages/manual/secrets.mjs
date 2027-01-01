// Pages of the user manual, as on https://passli.app/manual.
import { items } from "./items.mjs";
const all = { id: "secrets", title: "API keys and secrets", about: "Keys for services, and private text.", pages: [
  { id: "api-keys", title: "API keys", answers: "Save keys for services such as OpenAI, and let your AI use them unseen.", page: "API keys", ai: items + " Use one with passli_request: Passli adds the key and you never see it.", text: `An API key lets a program use a service in your name. Save it here, and [your AI can use it](ai-api-key) without seeing it.
## Add one
1. Press "Add" and choose the service. If it isn't in the list, choose "Custom..." and add a pair named URL with the service's address.
2. Paste the key or keys.
3. Choose the level, 2 or 3. Level 3 is chosen already.
4. Press "Save". Then press its three dots and "Test".
![The form Add keys, with the list to choose the service from.](api-key-form.webp =760x420)
## Good to know
- A saved key is never shown again, not even to you. If you need it, make a new one at the service.
- "Only on mobile app" keeps the key out of browsers. No AI can use it then.
- "Disable" stops its use through Passli. A program that has the key already can still use it. To stop that, delete the key at the service.
## Replace or delete
The pencil in its row takes a new value; an empty box keeps the old one. The trash can deletes it. You can undo that for 7 days.` },
  { id: "secrets", title: "Secrets", answers: "Keep private text such as recovery codes, and your Wi-Fi password with a QR code to join.", page: "Secrets", ai: items + " Read one with passli_read. A Wi-Fi network is a secret too: passli_list with record-types shows how to write one. If you do not have its value, add it without one and the user types it on the phone.", text: `For private text that isn't a login or an API key, such as recovery codes or a door code.
## Add one
1. Press "Add". Enter a name and the text. Tags help you to find it.
2. Choose the level, 2 or 3. Level 3 is chosen already.
3. Press "Save".
![The page Secrets with the form for a new one: kind, name, tags, value and level.](secret-form.webp =760x544)
The name and tags are not secret. Put nothing private there.
## See it
Press the three dots beside it, then "Reveal" or "Copy", and approve. It shows under its row for 30 seconds.
"Reveal only on mobile app" keeps the text out of browsers. We recommend it for what you rarely need.
## Wi-Fi
1. Press "Add" and choose the kind "Wi-Fi network".
2. Enter the network name and the password. Press "Save".
3. When a guest needs it, press its three dots, then "Reveal". The guest points the phone's camera at the QR code and joins.
![A Wi-Fi network after "Reveal": its name, its password and the QR code to join.](wifi-code.webp =760x419)
"Copy" copies only the Wi-Fi password.
## Change or delete
The pencil in its row changes it, the trash can deletes it. You can undo a deletion for 7 days: see [Account changes](changes-undo).` }
] };
export {
  all as default
};
