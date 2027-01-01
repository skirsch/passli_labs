// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "keys", title: "Passkeys and signing keys", about: "The keys that Passli keeps for you.", pages: [
  { id: "passkeys", title: "Passkeys and other signing keys", answers: "Find, disable or delete a saved passkey or other key.", page: "Passkeys and other signing keys", ai: "List, count, rename, set the level of, disable, enable or delete a passkey (passli_list and passli_change with keys). Wallet keys: see crypto-keys. SSH keys: see ssh-manage.", text: `All your keys in one place. Nobody can view, copy or export a private key, not even you. To make a passkey, go to the website you want it for: see [Save and use a passkey](use-passkeys).
## The tabs
- "Passkeys": for signing in to websites.
- "Authorization keys": your [personal signature](personal-signature), and passkeys that signed a request.
- "Sign in with Passli": sites where Passli is your login.
- "Passkeys for Passli login": see [that page](login-passkeys).
- "Crypto": see [Crypto keys](crypto-keys).
- "SSH": see [Manage SSH cloud agent](ssh-manage).
- "Level 2 keys": see [Security keys](security-keys).
- "Software": keys that sign programs and files. A paired program asks, and you approve each signature on your iPhone. "From a file" brings in an RSA key that you have already. You make, rename and delete them in the iPhone app.
## Find and rename
Type in the search box. Press the pencil beside a passkey to change its name.
## Turn one off for a while
Press the three dots beside it, then "Disable". Nobody can sign in with it, no AI either. If you are signed in at the site already, you stay signed in. Press "Enable" to turn it on again, for an hour, a day or until you disable it.
## Change its level
It has two: one for signing in, and one for what it signs at the site, such as a withdrawal. See [Change an approval level](change-levels).
## Delete one
1. First make sure that you have another way to sign in at the site.
2. Press the trash can beside the passkey and approve. To delete several, tick them.
![The page with its tabs and three passkeys. The trash can beside shop.example is framed.](passkeys.webp =860x596)
Your account at the site stays. You can undo this for 7 days: see [Account changes](changes-undo).
## Split and Combine
New passkeys are split by themselves: Passli has one half and your devices the other, so neither can sign alone. "Split" does this for an older one. We recommend it. "Combine" makes a key whole again.` },
  { id: "personal-signature", title: "Your personal signature", answers: "Sign a text or a document in your own name.", page: "Passkeys and other signing keys", ai: "Ask for it with passli_sign, only on what the user wants to sign.", text: `Your personal signature is a key that stands for you. It is the same everywhere, so people can check that it was you. It can bind you legally, so read what you sign.
Passli makes it by itself. You find it under Passkeys and other signing keys, tab "Authorization keys".
## Sign
1. A site, a QR code or your AI asks for your signature.
2. Read what it says on your phone.
3. Approve with Face ID.
![The tab "Authorization keys" with the personal signature at Level 3.](personal-signature.webp =860x582)
## Let others check it
Press the three dots beside the signature, then "Copy": that copies its fingerprint. Share that with people. It never changes.
## See what you signed
Open [Logs](logs) and choose "Personal signatures".
## Your choice
It needs Level 3 at first, so your phone always asks. We recommend to keep that. Below Level 3 it can be made without your phone. You can't delete the signature.` },
  { id: "login-passkeys", title: "Passkeys for Passli login", answers: "Add or remove the passkey you log in to passli.app with; lost login passkey.", page: "Passkeys and other signing keys", ai: "List, rename, set the level of, disable, enable or delete one (passli_account, topic login-keys). You cannot add one.", text: `With such a passkey you log in to passli.app without your phone. It works in a browser that is already paired.
## Add one
1. On passli.app open Passkeys and other signing keys, tab "Passkeys for Passli login".
2. Press "Add", enter a name and press "Save".
3. Follow your browser. To check it, press the three dots in its row and "Test".
![The list on the tab "Passkeys for Passli login", with one passkey. "Add" is framed.](login-passkeys.webp =860x162)
## Your choice: how strong
Press the pencil beside it. "Sign-in level" is one of these:
- 1: the passkey only.
- 2: the passkey and a security key.
- 3: the passkey and Face ID on your phone. Without your phone you can't log in with it.
## Lost it
Choose "Log in with your mobile app" on passli.app. Then press the trash can beside the lost one here, and add a new one. Delete it in your passkey manager too.` },
  { id: "crypto-keys", title: "Crypto keys", answers: "Make or import an Ethereum, Bitcoin or Solana key.", page: "Passkeys and other signing keys", ai: "passli_change on table keys: add with type ethereum, bitcoin or solana makes one; rename, disable, enable and delete change it. Before you delete one, tell the user to move what it holds: nobody can use it then. Deleting can be undone for 7 days. Never ask for a private key: importing is only on the website.", text: `1. Open Passkeys and other signing keys, tab "Crypto", and press "Add".
2. Enter a name and choose the type.
3. Choose "Generate at random" for a new key, or "Import private key" for one you have.
4. Press "Save".
![The form for a new crypto key: name, type, and where the private key comes from.](crypto-keys.webp =860x656)
Passli never shows the private key again. If you import one, keep your own copy safe.
Before you delete a key, move what it holds. Deleting it does not move anything.
A connected AI can make, rename, disable, enable and delete these keys too, if you allow it to change your Keys. An AI never gets the private key. A deleted key can come back for 7 days: see [Undo](changes-undo).` }
] };
export {
  all as default
};
