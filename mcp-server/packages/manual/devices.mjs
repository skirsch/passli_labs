// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "devices", title: "Browsers, phones and other devices", about: "What is paired with your account.", pages: [
  { id: "devices", title: "Paired devices and apps", answers: "See, rename, log out, disable or remove a browser, phone or AI.", page: "Paired devices and apps", ai: "List the devices; disable, enable or remove one, change its settings, and log out a browser (passli_account, topic devices). Rename one with passli_change. You cannot pair one.", text: `Every browser, phone and AI that can use your account. Look here now and then, and remove what you don't know.
## Add one
On the website press "Add". It says how each kind starts. See also [Pair a new browser](pair-browser), [Add another phone](add-phone) and [Connect your AI](connect-ai).
## End its access
Press the three dots in its row and choose:
- "Log out": it stays paired, but gets in only after it logs in again.
- "Disable": it is blocked until you press "Enable".

Or press the trash can. It is then gone; to use it again, pair it again. Choose this for a device you lost or sold. To act on several at once, tick them.
![The list of devices. The trash can beside Old laptop is framed.](devices.webp =760x360)
## Change it
Press the pencil. You can give a browser or phone another name. "Limit use to only these domain names" lets it be used only for those websites; empty means all. For an AI you can change the description.
For what an AI or browser may do, see [Limit what an AI or browser may do](authorizations).
## See what it did
Behind the three dots, "History" shows what it did and "Changes" what it changed.` },
  { id: "add-phone", title: "Add another phone", answers: "Add a new or second iPhone or iPad to the same account.", text: `We recommend a second iPhone or iPad: it gets you back in when you lose the first. You need your Recovery PIN.
1. On the new device install Passli and choose "Restore from another phone" (an older app calls it Set up from my other iPhone or iPad). If Passli is already in use there, the button is in Account and backups. It shows a QR code.
2. On the device that has the account, open Passli and unlock it. Tap Scan QR code at the top right of Home, not the Camera app. Scan the code and approve with Face ID.
3. On the new device enter your Recovery PIN and press **Set up this iPhone**, within 2 minutes.
![The first screen on the new phone. "Restore from another phone" is framed.](add-phone.webp =390x462)
Both devices now have the account.
## What can go wrong
- The code expired: press "Show a new code".
- Time ran out, or the PIN was wrong: scan again. Each scan gives one try. After three wrong PINs in a day you have to wait.
- You don't have the old phone any more: see [Restore your account](restore-account).` },
  { id: "lock", title: "Lock and unlock Passli", answers: 'Lock the app; what "This account is locked" means.', text: `While your phone has the account locked, your other devices say so and wait until you unlock it.
1. In the phone app tap the padlock at the top right. It is on Home and beside the logo on the other pages.
2. On Home, press "Lock". On another page it locks at once; what you typed there and did not save may be lost.
![The top of Home in the phone app. The padlock is framed.](lock.webp =390x86)
To unlock, tap the padlock again and use Face ID. Green and open means unlocked.
## "This account is locked"
Another device shows this while your phone has the account locked. Unlock it on the phone and try again.
## Your choice: Face ID each time
To need Face ID whenever the app opens, turn on "Require Face ID when opening Passli" in [Preferences](preferences). It is off at first.` },
  { id: "unpair", title: "Unpair", answers: "Take this browser off your account.", page: "Unpair", text: `Do this before you give away a computer, or on one that isn't yours.
1. In that browser open passli.app and choose Unpair in the menu.
2. Press "Unpair".
![The page Unpair. "Unpair" is framed.](unpair.webp =760x268)
To use the browser again, [pair it again](pair-browser). To take off a browser you don't have in front of you, press the trash can beside it on [Paired devices and apps](devices).` }
] };
export {
  all as default
};
