// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "account", title: "Account, backups and recovery", about: "Keep your account safe and get it back.", pages: [
  { id: "backups", title: "Account and backups", answers: "Make a backup, or delete the account.", page: "Account and backups", ai: "See the names and dates of the backups (passli_account, topic logs). You cannot make, open or restore one.", text: `A backup brings your account back when you have no phone with it any more. The iCloud backup also needs your [Recovery PIN](pins). A security key doesn't.
## The iCloud backup
Passli makes it when you create the account. Look that it is there:
1. In the phone app open Account and backups, then "Account recovery".
2. Under "Backup stored in", iCloud Keychain should be ticked, with "Backed up" below it.
![The Account recovery page: a table of Recovery PINs, a table of security keys and cards, and the boxes for iCloud Keychain and another iPhone or iPad.](backups.webp =390x744)
On your iPhone, iCloud Keychain must be on. If the box is empty, tap it to make a backup.
To remove the iCloud backup, tap the box again and confirm with Face ID. It then can't open your account any more. Passli first says what is left to bring it back.
## Make a second one
We recommend a second way back, in case you lose your Apple Account. Best is a [second iPhone or iPad](add-phone). Next best is a security key or card that you keep or give to somebody: in Account and backups, press "Create a backup". See [Security keys and recovery cards](recovery-cards).
![The page Account and backups. "Create a backup" is framed.](create-backup.webp =390x925)
The table on Account recovery says when each one was last tested. To test it, press "Test" in its row. Do this after a big iOS update too. It restores nothing.
The bin deletes a backup. If it is the last one, Passli warns you first.
## Good to know
An AI can never make, read or use a backup. To use one, see [Restore your account](restore-account).
If Passli says that someone is restoring your account and it isn't you, press "Stop this restore".` },
  { id: "recovery-cards", title: "Security keys and recovery cards", answers: "Add a security key or card that opens your account; test or delete one; bring back a deleted one.", page: "Account and backups", ai: "Nothing: an AI can never add, change or use a key or card.", text: `A security key or card brings your account back on a new iPhone. It needs no Recovery PIN. Whoever has the key and knows its own PIN gets the whole account.
Three of your own are best, in different places. Add your own first, then those you give away: an earlier key can remove a later one.
## Add one
You need an iPhone or iPad with iOS 27 or later and a key such as a YubiKey 5, or a FIDO2 card with NFC that supports PRF. Passli doesn't sell them.
1. In the phone app open Account and backups and press "Create a backup". "+ Add" beside "Security keys and cards" in Account recovery opens the same page.
2. Give it a name, such as Blue YubiKey, and say whose it is, such as Mine or Anna. Press "Add".
3. Approve with Face ID. Enter the PIN of the key, then hold the key to the top of the iPhone once, until it says Done. Or plug the key in and press "Use the plugged-in key". An iPad can't read a card: plug a key in there and follow Apple's window.
![The page for adding a key or card: its name and whose it is. "Add" is framed.](recovery-cards.webp =390x658)
If it goes wrong, press "Try again": what you typed is kept. For somebody else's key, tell them its PIN separately, never together with the key.
In its first 10 days a new key opens the account, but it can't remove a phone that was there before it.
## Test it
Press "Test" in its row, enter the PIN of the key and hold it to the iPhone. A pop-up says whether it works. A test changes nothing.
## Delete one
1. Press the bin in its row.
2. Choose what removes it: this phone, the key itself, or a key that you added earlier. Only what may remove it is offered.
3. Passli lists what was added after it: phones, keys, computers and AI agents. Tick what isn't yours. Then press "Remove".
![Deleting a key: what removes it, and what was added after it, with boxes to tick.](recovery-delete.webp =390x580)
Any key that has been on your account for 10 days can also remove a phone: choose the phone on Paired devices and press Remove.
## Somebody deleted your key
For 10 days the page says which key was deleted. Press "Bring it back with two keys" and hold two of your keys, one after the other. The deleted one can be one of the two. Two keys together can also remove the key that did it. The same works while you restore the account on a new phone.
## Keys from before
- **It asks for a Recovery PIN:** older keys do, until you change that. Press the pencil in its row, then "Stop asking for a Recovery PIN".
- **"Which key did you add first?":** put your older keys in order, once.
- **A waiting time:** keys that have one keep it. You can only make it shorter. When such a key is used, all your devices are told, and "Stop this restore" ends it until the time is over.
A key opens the account. It doesn't settle who may use or keep what is in it.` },
  { id: "restore-account", title: "Restore your account", answers: "Restore from a backup on a new phone, or after deleting the account.", text: `Do you still have a phone or iPad with the account? Then [add the new phone](add-phone) instead. It is quicker.
1. On the new iPhone or iPad install Passli and choose "Restore from backup".
2. Choose what you have: "Choose iCloud backup", "Restore with a passkey", "Restore with a security key" or "Enter recovery code".
3. With a security key: enter the PIN of the key and hold it to the top of the iPhone. With iCloud: enter your Recovery PIN. The hint you wrote is shown.
4. Passli lists what was added after that key or backup. Tick what isn't yours, such as a phone you don't know. It is removed in the same step.
5. Give the phone a name and press "Restore account".
![The first screen on the new phone. "Restore from backup" is framed.](restore-account.webp =390x462)
![The page before the account opens: what was added after the key, with boxes to tick. "Restore account" is framed.](recovery-restore.webp =390x695)
For the iCloud backup the phone needs the same Apple Account, with iCloud Keychain on.
If the lost phone isn't in the list, remove it afterwards: see [Lost or stolen phone or computer](lost-phone).
## What can go wrong
- Wrong card PIN: Passli says how many tries are left and never uses the last one. A card that is locked can't be opened by anybody.
- Passli tells you to update to iOS 27: cards and security keys need it. Update, or use another iPhone.
- One card with several accounts: the iPhone lists them by name. If you chose the wrong one, press "Choose another account on this key or card".
- Wrong Recovery PIN: after 3 wrong ones you have to wait an hour. After that you get one try a day. Look for the right PIN first.
- You don't remember the Recovery PIN: use a security key instead. Without one, and with no phone that has the account, no backup can bring it back.
- Passli says that your key was deleted: if that wasn't you, hold another of your keys. Two together open the account.
- Something isn't in the list, or Passli says that it was not removed: use an earlier key, or press "Hold another key too".
## After you deleted the account
Within 30 days you can restore it the same way. Your identity check has to be done again.` },
  { id: "pins", title: "PINs", answers: "Set, change or delete a Recovery PIN; what each PIN is for.", page: "PINs", text: `Your Recovery PIN is needed to restore your account from iCloud and to add another phone. Security keys don't ask for it. Write it down and keep it in a safe place. Never tell it to an AI, or to anybody who asks for it.
## Add or change it
1. In the phone app open Account and backups, then "Account recovery". PINs, then Recovery, shows the same.
2. Press "+ Add" beside "Recovery PINs", or the pencil beside the PIN to change.
3. Enter a name for the PIN, the new PIN twice, and a hint. Don't put the PIN in the hint.
4. Enter a PIN that you have now, if there is one.
5. Press "Add" or "Change" and approve with Face ID.
![The Recovery PINs in the phone app, each with what it opens, a pencil and a bin.](recovery-pins.webp =390x626)
On the website choose the action and scan the QR code with your phone.
You can have more than one. Each one opens your iCloud backup.
## Forgot it
If you made another one, use that. Or press "Use" with the name of your security key under "Forgot it?", and hold the key instead. Without either, write to support@passli.app while you still have a phone with your account.
## Disable or delete
The bin deletes a PIN. The pencil has "Turn off this PIN". Both ask for a PIN that is on now. Keep at least one: without any, the iCloud backup can't bring the account back. Passli warns you before the last one goes.
## Other PINs
- Security PIN: kept for future use. Approvals use Face ID.
- Push PIN: no longer needed. QR codes replace it. If an older program says "Push PIN did not match", update it and pair it again with its QR code.` },
  { id: "switch-provider", title: "Try another Passli server", answers: "Take your account to Passli Beta for a while, and go back.", page: "Switch Passli service provider", text: `This page is in the menu only if there is another Passli server that your account can go to.
## Go
1. On the website open "Switch Passli service provider", choose the server and press "Continue".
2. Read what goes along, and press "Continue on phone".
3. Open Passli on your phone, press "Look" in the line at the top, then "Continue" and "Go". Approve with Face ID.
Your account here rests meanwhile. Backups, the Recovery PIN, messages and calls stay here. AI agents pause.
## What is real there
A password that you change at a site is changed. Crypto that you send is gone. Your wallets and passkeys are the same ones.
## Go back
Press "Go back", on the phone or at passli.app. It works at any time, also when the other server doesn’t answer. Then choose from the list what you want to bring back. What you leave is kept for 7 days, and what you brought back you can undo for 7 days.` },
  { id: "delete-account", title: "Delete account", answers: "Delete the account for good, or only from one device.", page: "Delete account", text: `## For good
1. First get what you need out of it: move your crypto, and make another way to sign in at sites where you use a passkey.
2. In the phone app open Account and backups and press "Delete this user from Passli".
3. Confirm.
The account is closed at once and deleted after 30 days. Until then you can [restore it](restore-account#after-you-deleted-the-account), if you have a security key, or a backup and your Recovery PIN. Your identity check is removed at once.
## Only from this phone
Press "Delete user from this device only". If it is your only phone, you need a backup to get the account back on a phone.
## Only from a browser
On the website, Delete account takes your account off that browser. The account stays.` },
  { id: "privacy", title: "What Passli can read", answers: "Whether your data is private and encrypted, and what Passli sees.", text: `## Passli can't read
Your passwords, secrets, API keys, messages and private personal information. They are encrypted on your device. An older login marked "Needs update" is protected like this once you update it. Older messages, from before they were encrypted, are the exception.
This list is complete. What is not in it, Passli's servers can read or work with.
## Passli can read
- account names, device names and public keys;
- the names and tags of what you save;
- your authenticator codes, which its servers make for you;
- records you make Friends or Public;
- payment details, logs and IP addresses.
Privacy policy: https://passli.app/privacy.htm. Questions: privacy@passli.app.` }
] };
export {
  all as default
};
