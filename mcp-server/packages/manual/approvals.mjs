// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "approvals", title: "Approvals and Levels 1, 2 and 3", about: "When Passli asks you, how you answer, and how to change that.", pages: [
  { id: "levels", title: "Approval levels", answers: "What Level 1, 2 and 3 mean, and the defaults.", text: `A level says what you have to do before something happens.
- **Level 1:** nothing. Your own paired device does it without asking you. The phone app still asks for Face ID when you show or change a saved password.
- **Level 2:** touch your [security key](security-keys). Without one, approve with Face ID on your phone.
- **Level 3:** approve that exact request with Face ID on your phone.
## What we recommend
- Level 1 for everyday sites. It is quick, and only your paired devices can do it.
- Level 3 for your bank, your main email and anything that moves money.
- Level 2 if you have a security key and want something in between.
You decide. You can change each one at any time: see [Change an approval level](change-levels).
## The levels you start with
- **Level 1:** everyday operations, and signing in to new sites.
- **Level 2:** showing saved passwords and authenticator codes, authorizing a device, changing services and access, and sharing personal information.
- **Level 3:** using SSH keys, payments, spending limits, recovery, changing the levels themselves, and deleting the account. API keys and secrets start here too.
Raising a level never asks you. Lowering one does.
Browsers and AIs have a level as well. [Will Passli ask me?](will-passli-ask) shows what that means.` },
  { id: "will-passli-ask", title: "Will Passli ask me?", answers: "When you, your browser or your AI must approve: a table, and what always asks.", text: `Two levels decide: the [level](levels) of the password or passkey, and the level of the browser that uses it. A new browser is at Level 1.
## Passkeys and passwords
Who must approve when a browser signs in to a site with a passkey, or fills, shows, copies or replaces a password:
| | Item at Level 1 | Item at Level 2 | Item at Level 3 |
| Browser at Level 1 | Nobody | You: security key or phone | You: phone |
| Browser at Level 2 | Nobody | Nobody | You: phone |
| Browser at Level 3 | Nobody | Nobody | Nobody |
- "Nobody": no key and no phone, at most a click in Passli's window.
- Showing a password counts as Level 2 at least, also at Level 1. You can change that in Preferences: "Reveal saved passwords".
- The Passli extension has the level of its browser.
- A browser marked as an AI's asks your phone for a passkey, never a security key.
## Examples
- Grok's browser is at Level 2, your passkey for a site too: Grok signs in without asking.
- Your browser is at Level 1, the passkey of your bank at Level 3: your phone asks.
- Your browser is at Level 3 and you open a Level 2 secret: your security key or phone asks anyway.
## What the browser's level never changes
These don't look at the browser's level. Where a number stands, you can change it in [Preferences](change-levels):
- **What a site asks you to sign,** such as a withdrawal: the "Authorization level" of that passkey, or a higher one that the site wants.
- **Payments** from Passli: Level 3.
- **Deleting:** a passkey, Level 2. A password goes by its own level.
- **Turning on again** a password or passkey that you disabled: your phone.
- **Lowering the level** of a password, passkey or key: the level that it has now. Raising never asks.
- **Secrets and API keys:** their own level. **Authenticator codes:** Level 2.
- **Your passkey for passli.app,** and everything about your account, such as devices and recovery.
## When a site wants a person
A browser that you marked as an AI's: your phone always asks. Any other browser: it goes by the level of the request, and at Level 1 a click is enough. See [You or an AI](person-or-ai).
## Change what a browser may do
Open [Authorizations](authorizations), press the pencil beside the browser.
- A higher level needs Face ID on your phone. So does "Used by" back to "A person".
- A lower level and "An AI" work at once.
## Your phone and your connected AIs
- **A connected AI,** from [Connect your AI](connect-ai), has a level of its own. What you allowed it, it does up to that level without asking, also with secrets and API keys. For all else, and when a site wants a person, your phone asks. It can't sign in to sites or fill passwords.
- **The phone app** has no level. It asks for Face ID when you show, copy or replace a password.
- **On the iPhone,** [AutoFill](autofill-iphone) asks for Face ID above Level 1. Level 1 logins fill without it, until you turn off "Fill without a second Face ID".` },
  { id: "change-levels", title: "Change an approval level", answers: "Ask for Face ID every time, or less often, for one site, passkey, password or key.", page: "Preferences", ai: "Set the level of one item or of up to 50 at once with passli_change (set-level). See or change the levels in Preferences (passli_account, topic preferences).", text: `Raising a level works at once. Lowering one needs your approval.
## For one passkey
1. Open Passkeys and other signing keys, tab "Passkeys".
2. Choose the level in its row. This is the "Approval level": what it takes to sign in.
3. A passkey can also sign what you do at the site, such as a withdrawal. That has its own level. Press the three dots beside the passkey, then "Change Level", and choose "Authorization level".
![The list of passkeys. In the row of bank.example the approval level, 3, is framed.](passkey-level.webp =860x360)
For a bank or a site with your money we recommend Level 3 for both.
A site that you use with "Sign in with Passli" has its level on the tab of that name.
## For one password, secret or API key
1. Open its page and press the pencil in its row.
2. Choose the level and press "Save".
Secrets and API keys can have Level 2 or 3.
## For several at once
1. Tick them in the list.
2. Press "Change Level", choose the "New level", and press "Change Level" again.
![Two passwords are ticked. Above the list are the three levels to choose from.](change-level.webp =860x814)
One approval covers all of them.
## For a kind of operation
1. Open Preferences and find "Security preferences".
2. Choose the level of each kind, for example "Reveal saved passwords" or "New sites".
3. Press "Save".
![Security preferences: a level for each kind of operation.](security-preferences.webp =760x620)
"Everyday operations" always stay at Level 1. "New sites" is the level that a new passkey or password starts with.
At Level 1 a key that can trade or pay works without asking you. We recommend Level 3 for those. For a passkey, that is its "Authorization level".
## It doesn't ask, although the level is high
You gave that browser or AI a high level too. See [Will Passli ask me?](will-passli-ask).` },
  { id: "approve-request", title: "Answer a request on your phone", answers: "Approve or refuse; what to do when no notification came.", text: `1. Tap the notification, or open Passli.
2. Read the question, and who asks. "Time remaining" shows how long you have.
3. Tap "Yes" and use Face ID. Or tap "No": then nothing happens.
![A request on the phone: Pair a new device? Its details and the time remaining follow. Below are "No" and "Yes".](approve-pairing.webp =300x373)
Didn't you start it? Tap "No". Approve only what you expect.
## Several are waiting
When more than one request waits, Passli shows them in a table: what is asked, from whom, and the time left.
- Tap a row to open that request. After your answer you are back in the table.
- To approve several at once, tick them, or tap "Select all", then tap "Approve". One screen shows each of them in full. Read them all: "Yes" at the end and one Face ID approve all that stand there. "No" takes you back to the list, and they keep waiting.
- To refuse several at once, tick them, then tap "Deny". Nothing is approved.
- One that ran out or failed doesn't stop the others. The page then says which were approved and which not, and why.
- "Open to answer" stands in the rows that need something of their own, such as choosing SSH keys. Those, and payments, you answer one at a time.
- To put some off, tick them, then tap "Later". That answers nothing: they leave the screen and come back when you next open Passli. "Select all" and "Later" put off everything.
![Three requests are waiting. Two are ticked; above the table are "Deny 2", "Later 2" and "Approve 2", which is framed.](waiting-requests.webp =390x626)
If you tap the notification of one request, that one opens first.
## No notification came
- Open Passli and unlock it. Requests that can wait are on Home under "Waiting for your answer".
- If the other screen shows a QR code, tap Scan QR code on Home and scan it. That works without notifications.
- On the iPhone look in Settings, Notifications, Passli, that notifications are allowed. In Passli, Preferences has "Enable push notifications".
## How long a request waits
Most wait 2 minutes. You can change that in Preferences. A question from an AI about what it may do waits 5 days, unless you or the AI chose another time. The request says how long it waits.
If you leave Passli without answering, the request stays open until its time is up. When you come back, Passli says that it is waiting: tap "Review" to answer. "Later" answers nothing: it comes back when you next open Passli.
## What can go wrong
- "Approval expired": start it again on the device that asked.
- Face ID didn't work: you get one more try.
- A browser is suddenly blocked: after 3 requests that you refused or let run out, Passli disables the browser that sent them. If it was yours, enable it again: see [A device was disabled](device-disabled).
To see what you missed, open [Recent requests](recent-requests).` },
  { id: "security-keys", title: "Security keys (Level 2 keys)", answers: "Add or remove a YubiKey or another key for Level 2.", page: "Passkeys and other signing keys", ai: "List, rename or remove one (passli_account, topic login-keys). You cannot add one.", text: `A security key is a small key that you plug in or hold to the device. With it you answer Level 2 requests by a touch, without your phone. You don't need one: without a key, Passli asks your phone.
## Add one
1. Open Passkeys and other signing keys, tab "Level 2 keys".
2. Press "Add security key". It can be a USB or NFC key, such as a YubiKey.
3. Give it a name, such as Blue YubiKey.
4. Approve with Face ID on your phone, and touch the key. In the phone app: enter the PIN of the key if it has one, then hold the key to the top of the iPhone until it says Done.
![The tab "Level 2 keys" with one key, Blue YubiKey. "Add security key" is framed.](level-2-keys.webp =860x395)
On the website "Add passkey" adds Touch ID, Windows Hello or a passkey manager for the same use.
We recommend two keys, one of them kept at home.
## Use it
When Passli asks, choose your key, press "Continue" and touch it. Is the key not with you? Click "Use mobile approval".
## Remove one
Press the trash can beside it. This needs Level 2 or higher.
A Level 2 key approves things inside Passli. It is not the passkey you use at a website. It never answers a Level 3 request.` },
  { id: "recent-requests", title: "Recent requests", answers: "What asked for your approval lately.", page: "Recent requests", ai: "See what the phone was asked (passli_account, topic logs).", text: `In the phone app, Recent requests has the last 10 requests your phones got, with the time, the result and who asked. Tap one to see all of it. Home also tells you about a request that you missed, but not when you approved the same later, and not for pairing, signing in or unlinking: start those again if you still want them. On the website it is a type in [Logs](logs).
You cannot approve a missed request here. Start it again on the device that asked, or tell the AI to ask again.` },
  { id: "approval-failures", title: "Approval failures", answers: "Requests that were cancelled, expired or not approved.", page: "Approval failures", ai: "See the approvals that failed (passli_account, topic logs).", text: `A list of requests that did not get your approval, with the site, the device and the level. In the phone app, Home shows "View approval failures" when there are new ones.
Look for requests that you don't recognize. If a device asks for things you didn't start, disable it on [Paired devices and apps](devices).
"Mark All as Read" empties the list of new ones.` }
] };
export {
  all as default
};
