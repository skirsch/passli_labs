// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "settings", title: "Preferences and logs", about: "Every setting, and what happened on your account.", pages: [
  { id: "preferences", title: "Preferences", answers: "Currency, notifications, history and other settings: what each one does.", page: "Preferences", ai: "See and change them (passli_account, topic preferences).", text: `Open Preferences in the menu. Change what you want, then press "Save" once. One approval with Face ID saves all of it. "Discard changes" puts everything back.
The levels have their own page here: see [Security preferences](security-preferences).
## Money and time
- "Display currency": the currency in which amounts are shown. US dollars at first.
- "Daily spend in USD": how much can be paid in a day. 100 at first.
- "Daily spending time zone": your spending for the day starts again at midnight there.
## New sites and history
- "Profile for new sites": which [profile](profiles) a new site gets, or ask each time.
- "History retention": "Payment history (days)" is 365 at first. "Login/logout history (days)" is 30. Older entries are removed for good.
## Contact
Under "Administrative contact" you can leave an email address and a phone number. Both are empty at first.
## Remote logins
"Default remote number of logins allowed" and "Default remote session duration" count for a browser that gets access only for a time. Most people never need them.
## Only in the phone app
- "Enable push notifications": without them, open Passli yourself to see requests. Scanning QR codes works anyway. On the iPhone, the red number on Passli's icon says how many requests wait for your answer, for all accounts on the phone together.
- "Reminders": whether Passli reminds you of notifications, AutoFill and the setup.
- "Require Face ID when opening Passli": off at first. You can set after how many minutes away it asks.
- "Restore account changes": see [Undo a change](changes-undo).
## Only on the website
"Export account diagnostics (.xlsx)" makes a file about your account that can help support. It needs Level 3.` },
  { id: "security-preferences", title: "Security preferences", answers: "The level of each kind of operation, time limits, and when Passli disables a device.", page: "Preferences", ai: "See and change them (passli_account, topic preferences).", text: `In Preferences, "Security preferences" has the [level](levels) of each kind of operation. The number here is the one you start with. Raising needs no approval, lowering does.
## Everyday
- "Everyday operations": 1, and it can't be changed. Looking at lists, changing descriptions and the like.
- "New sites": 1. The level that a new passkey, password or site starts with.
- "Reveal saved passwords": 2. A password with a higher level uses its own.
- "Show TOTP codes": 2.
- "Share personal information": 2.
- "Other signing": 2. Signatures that don't belong to a site.
## Devices and access
- "Change services and access": 2. Disabling or deleting keys and devices, for example.
- "Authorize a device or SSH helper": 2.
- "Use SSH keys": 3.
## Money
- "Approve amounts": 3. Payments within your daily amount.
- "Approve spending overages": 3. Payments above it.
- "Change spending limits": 3.
- "Authorize trading and future payments": 3. We recommend to keep Face ID here.
## Your account
- "Manage recovery and approval factors": 3.
- "Change this approval table": 3.
- "Delete account": 3.
## Time limits
- "Approval timeout in seconds": how long a request waits for you. 120 at first.
- "Permission requests stay open (days, 0 for no end)": for questions from an AI. 5 at first.
- **Login timeout** for Level 1, 2 and 3 sites, in minutes: 0 at first, which means no end.
- "Browser elevation duration (minutes, 1–20)": has no effect at the moment.
- "SSH approvals last": how long a computer may use an SSH key. Until you end it, at first.
## When a device is blocked
- "Approval failure limit": after how many refused or missed requests Passli disables the browser that sent them. 3 at first. See [A device was disabled](device-disabled).
- "Distinct signing keys per device" and "Signing-key window in minutes": a device that uses more keys than this in that time is disabled. 20 keys in 60 minutes at first. Raise it if you sign in to many sites at once.` },
  { id: "logs", title: "Logs", answers: "See what happened on your account.", page: "Logs", ai: "Search the activity and see logins and phone requests (passli_account, topic logs).", text: `Logs shows the activity on your account. Choose a type, then filter by date, device and outcome. Press a log to see its details.
- To see what one device did, press the three dots beside it on [Paired devices and apps](devices), then "History".
- To undo something, use [Account changes](changes-undo).
How long entries are kept is set in [Preferences](preferences).` },
  { id: "whats-new", title: "What’s new", answers: "What changed in each version, and which version you have.", text: `Press the version number to see What’s new: the changes that you can notice, by version. It is at the top of the website, and at the bottom of Home in the phone app.
When passli.app says that a new version is there, reload the page.

## Update the phone app
Small updates install themselves when you open the app. When Home says "A new version of Passli is available.", tap "Update":
- Either Passli downloads it and restarts.
- Or TestFlight opens at Passli. Tap "Update" there. If it doesn't open, open the app TestFlight yourself and choose Passli.

"Later" closes the line for a day. To look yourself, open Preferences on the phone and tap "Check for updates" under "Version".` }
] };
export {
  all as default
};
