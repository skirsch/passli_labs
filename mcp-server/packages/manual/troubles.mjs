// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "troubles", title: "If something goes wrong", about: "Lost phone, blocked devices, mistakes, error messages and help.", pages: [
  { id: "lost-phone", title: "Lost or stolen phone or computer", answers: "Block a lost phone or a hacked computer, and get back in on a new phone.", page: "Paired devices and apps", ai: "Disable or remove the lost phone, or log out a browser (passli_account, topic devices). You cannot pair the new one or restore the account.", text: `## First: block what is gone
1. In a paired browser, or on another phone of yours, open Paired devices and apps.
2. Press the three dots beside the lost phone or computer, then "Disable". If you find it, "Enable" brings it back.
3. If you are sure that it is gone, press the trash can instead.
![The page Paired devices and apps. The three dots beside My iPhone are open and "Disable" is framed.](lost-device.webp =760x414)
Passli may ask for a security key or your other phone. If you have neither, get your account back on a new phone first, then remove the old one.
On a lost or hacked computer, somebody who opens your browser can use what Passli does there without asking. So do this soon.
## Then: get back in on a new iPhone or iPad
- **Another phone or iPad still has your account:** tap "Restore from another phone" on the new one. See [Add another phone](add-phone).
- **You have a backup:** tap "Restore from backup". You need your security key, or your Recovery PIN for the iCloud backup. See [Restore your account](restore-account).
- **No other phone and no backup:** this manual has no way back for that. Email support@passli.app.
If the lost phone is your only one, don't remove it until you know that you can restore the account.
## Can somebody use the lost phone?
They first have to unlock the phone itself. Approving in Passli then still needs your Face ID. You can also lock or erase the phone with Apple's Find My: https://www.icloud.com/find
## Afterwards
- Look at [Account changes](changes-undo) and [Logs](logs) for what happened after you lost it.
- Make a new [backup](backups).
## You are only without your phone today
- To log in to passli.app on a paired browser, use a [passkey for Passli login](login-passkeys), if you made one.
- A security key answers Level 2 requests. Level 3 needs a phone with your account.
- A second phone with your account does everything the first one did.` },
  { id: "device-disabled", title: "A device was disabled", answers: 'What to do about "Device disabled" or "This device is suspended".', page: "Paired devices and apps", ai: "Enable a device that the user disabled (passli_account, topic devices). For one that Passli disabled, the user needs the phone.", text: `Passli disables a browser or program by itself when several of its requests in a row were refused or ran out. It stops whoever keeps trying.
## If the device is yours
1. Open Passli on your phone. Home shows a red button "Disabled devices".
2. Select the device and tap "Re-enable selected".
3. Approve with Face ID.
![The page Disabled devices in the phone app. Old laptop is ticked and "Re-enable selected" is framed.](disabled-devices.webp =390x554)
## If you don't know why
Leave it disabled. Look at [Recent requests](recent-requests) for what it asked. If somebody else used it, remove it on Paired devices and apps.
A device that you disabled yourself comes back with "Enable", behind its three dots on Paired devices and apps.
A phone that is disabled can't enable itself. Use another phone.` },
  { id: "changes-undo", title: "Undo a change, or restore something deleted", answers: "See what a device or AI changed or deleted, undo it, and restore a deleted password or other item.", page: "Account changes", ai: "See what changed and who did it, see what an undo would do, and undo it (passli_account, topic changes).", text: `Account changes shows what your devices and AIs added, changed or deleted in the last 7 days. Choose who, choose a kind, or search. Open a line to see before, after and now.
## Undo
- **One change:** open it and press "Undo this change".
- **Several:** tick them, then press "Undo".
- **All that one device or AI did:** "Undo everything it did". What it added is deleted only if you tick that.
One approval covers all of it. If somebody changed the item again later, that change stays, unless you choose the earlier one.
## What can come back
Deleted passwords, secrets, API keys, codes, passkeys, wallet keys, SSH keys and personal information, for 7 days. Changes to settings, sites and profiles can be undone too.
## What can't
A removed device, an ended AI, a PIN, or a way to sign in. Undo also changes nothing at a website or service: if you changed a password at the site, the old one doesn't work there again.
In the phone app, Preferences also has "Restore account changes". It brings saved items back as they were at a time you choose.` },
  { id: "error-messages", title: "Error messages", answers: "What to do when Passli shows an error.", text: `## Logging in and approving
- "This account is locked": unlock Passli on your phone, then try again.
- "Approval expired" or "This request expired.": start it again, and approve in time.
- "Fresh approval needed": something changed in between. Try again.
- "Too many approvals are waiting": answer some of them on your phone, or cancel them.
- "Phone account inactive": open that account on your phone and unlock it.
- "Push notifications are not enabled": on the phone, open Preferences and turn on "Enable push notifications". Scanning a QR code works without them.
## Devices
- "Device disabled" or "This device is suspended": see [A device was disabled](device-disabled).
- "Device key unavailable" or "Device removed": [pair this browser](pair-browser) again.
- "Not allowed on this device": you limited this browser. Change it on [Authorizations](authorizations), from your phone or another browser.
- "Clock is wrong": set the time of the computer or phone to automatic.
## Saving
- "Not saved": something else was saved at the same moment. Refresh and try again.
- "Nothing was saved": Passli couldn't reach its storage. Try again in a minute.
- "This may not be saved": look first whether it was saved, then try again.
- "Too many requests": wait a minute.
- "Passli temporarily unavailable": wait a little, look whether it was done, then try again. See [Passli system status](status).
## PINs
- Too many wrong Recovery PINs: wait. Look for your hint, and don't guess. See [Restore your account](restore-account).
- "Too many Push PIN attempts": wait at least one minute.
## People
- "Waiting for" and a name: that person has not accepted your [friend request](friends) yet. You can message, call and share once they do.
Something else? Send [Feedback](feedback), or email support@passli.app.` },
  { id: "status", title: "Passli system status", answers: "Whether something is wrong at Passli.", page: "Passli system status", ai: "Read the message (passli_account, topic logs).", text: `The current message from Passli about its service. The menu item turns red when there is one you have not read.` },
  { id: "feedback", title: "Feedback", answers: "Report a bug or ask for a feature.", page: "Feedback", text: `1. Open Feedback, near the top of the menu.
2. Choose what it is. A bug also needs how serious it is.
3. Write it in your own words, and press "Submit".
![The page Feedback: the kind of feedback, a box for your words, and "Submit".](feedback.webp =760x817)
You can add files and your contact details. The team reads each one, and answers come in Messages. Do not include passwords, PINs or keys.
To tell us about a page of this manual, press "Feedback" at the end of that page. We then see which page you mean.` },
  { id: "support", title: "Support", answers: "Get help from a person.", page: "Support", text: `Email support@passli.app. Say what you wanted to do and what you saw. Never send a password or PIN: nobody at Passli needs it.
"Show browser diagnostics" on this page shows technical details of your browser that can help. It sends nothing.` }
] };
export {
  all as default
};
