// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "websites", title: "Signing in to websites", about: "Passkeys, passwords and codes at the sites you use.", pages: [
  { id: "use-passkeys", title: "Save and use a passkey at a website", answers: "Make a passkey at a site and sign in with it, in Chrome or on iPhone.", text: `A passkey replaces your password at a site. It works only at the site it was made for, so a copy of the site gets nothing. We recommend a passkey wherever a site offers one.
You need the [extension](extension), and must be logged in to passli.app in that browser. Its tab can be closed.
## Save a passkey
1. At the site, go to its security settings and choose to create a passkey.
2. Passli asks "Save passkey in Passli?". Check the name. Choose the level: Level 1 is chosen already.
3. Click "Approve".
![Passli's window for a new passkey, with its name and its level.](save-passkey.webp =460x606)
At Level 1, Passli signs in without your phone. For a bank or your main email, consider Level 2 or 3. See [Approval levels](levels).
"Use another provider" lets Chrome or another password manager save it instead. The X in the corner, or Esc, cancels.
Some sites can save one with a click and no window. You then see "Passkey saved to Passli.", and it is at Level 1. It works only while new passkeys start at Level 1. A site can also tell Passli that it deleted a passkey. Passli then deletes its copy, if it is at Level 1. [Logs](logs) shows both, and you can undo a deletion for 7 days: see [Account changes](changes-undo).
## Sign in with it
1. At the site click its passkey button, for example Sign in with a passkey.
2. Passli's window opens. If you have several passkeys for the site, choose one. Click "Approve".
3. Level 1: you are in. Level 2: touch your security key in the passli.app tab that comes up, or use your phone. Level 3: approve with Face ID on your phone.
![Passli's window at a sign-in: the site, the passkey to use, and "Approve", which is framed.](use-passkey.webp =460x401)
## Sign a request of the site
Some sites ask you to sign something with your passkey, such as a withdrawal. For this, keep a tab with passli.app open and logged in.
1. Click the site's button. Passli's window opens, not the site's. It shows the site's address, the passkey and what you sign.
2. Read it there. The page could show something else: only what Passli's window shows is signed. If it is long, scroll to the end.
3. Right? Click "Approve". Wrong? Click "Cancel".
4. Level 1: it is signed. Level 2: touch your security key. Level 3: approve with Face ID on your phone.
![Passli's window for a withdrawal: the site, the passkey, the amount and where it goes, and "Approve", which is framed.](sign-request.webp =460x457)
The site can ask for a higher level, and so can you: see "Authorization level" in [Change an approval level](change-levels).
## On iPhone
You need iOS 26 or later, and [AutoFill](autofill-iphone) turned on. Then create or use a passkey at the site and choose Passli.
## What can go wrong
- "Sign in to Passli first": open passli.app in a tab and log in. Then click "Retry".
- "No matching passkey is saved in this Passli account.": you made this passkey somewhere else, or with another email. Sign in another way, then make one in Passli.
- "This passkey is disabled in Passli": you turned it off. Click "Enable in Passli", or enable it on [Passkeys and other signing keys](passkeys).
- Another program's window opens: close it. Passli may be logged out. Open passli.app and log in, then reload the site.` },
  { id: "scan-to-log-in", title: "Log in to a TV or screen with one scan", answers: "Scan the QR code of a TV app, kiosk or website, use Face ID, and it is logged in.", ai: "You cannot do this: the user scans with their phone.", text: `This works at sites that take Passli's scan. You need the Passli app on an iPhone with iOS 26.
You also need a passkey for that site. Make it first, in the site's own settings.
1. Scan the QR code on the screen with your phone's camera, and open it in Passli. Or tap "Scan QR code" on Home.
2. The phone asks whether to log in to this site using your passkey. Check the site's address below it.
3. Tap "Yes" and use Face ID. The screen is logged in.
## Only a screen in front of you
Scan only a code that you see on the screen itself. If somebody sent you a code or a picture of one, tap "No": their screen would be in your account.
## If it doesn't work
- "You have no passkey": create one for your account at the site, then scan again.
- The phone can't use your passkey: it may be disabled. Look at it on [Passkeys and other signing keys](passkeys).
- "did not accept your passkey": the site may have deleted your account or the passkey. Create a new passkey there.
- "Try again": the phone could not reach the site or Passli.
- The phone shows a number: type it on the screen. Some sites ask for this. Never tell the number to anybody.` },
  { id: "scan-to-check-in", title: "Check in with one scan", answers: "Scan a hotel’s sign, approve once, and you’re checked in. How to make a sign for your business.", ai: "You cannot do this: the user scans with their phone.", text: `You need the Passli app on an iPhone with iOS 26.
1. Scan the QR code on the sign with your phone's camera.
2. The phone asks whether to check in, and lists what the place asks for. Choose or type what is missing.
3. Tap "Yes" and use Face ID. The place's own page opens and says that you're checked in.
- **Optional:** turn off what you don't want to send.
- **Save to my profile** keeps what you typed in Passli for the next time.
- **With a passkey** for this place, Passli uses it.
- **With only a saved password** for this place, the same approval logs you in with it and creates a passkey. Next time you won't need the password. It stays saved in Passli.
- **With several logins** for this place, you pick one.
Only the place can read what you send. Passli's servers can't.
## "You have no login for" and an address
Passli checks you in only where you have a passkey or a saved password. If the web address is the right one, tap "Open its website" and check in or make an account there.
## Without Passli
The same QR code opens the place's own check-in page.
## Is the sign real?
Somebody could stick another QR code over it. You have no login for their website, so Passli sends nothing and says so.
## Make a sign for your business
Open [passli.app/make-a-sign](https://passli.app/make-a-sign) and type your website. It says what your site needs, shows the sign, and gives you the QR code to print.` },
  { id: "fill-logins", title: "Fill in a password in Chrome", answers: "Fill usernames and passwords, with or without a click.", page: "Passwords", text: `You need the [extension](extension), and passli.app logged in.
1. Go to the site's login page.
2. Click "Fill with Passli" above the boxes. If you have several logins, choose one.
3. Click the site's own login button.
![A site's login page. "Fill with Passli", above the email box, is framed.](fill-login.webp =560x391)
You can also click the extension's icon and then "Fill login". For a login above Level 1, Passli asks for your security key or your phone first.
## With fewer clicks
Open Passwords on passli.app in that browser and turn on:
- "Autofill username and password": fills the boxes without a click, if exactly one Level 1 login fits.
- "Auto login": also presses the site's login button.
![The two switches at the top of the page Passwords, both off.](fill-choices.webp =860x163)
Both count for that browser only. They are handy on a computer that only you use.
## The login was saved for another address
Passli shows it with the address it was saved for, and asks whether to add this site to the login. Look at the address in the browser first. If you don't know the site, click "No": it may be a copy that wants your password.
## What can go wrong
- "No login is saved for this page.": add it on Passwords, or type it once and Passli saves it.
- "Log in to Passli to fill": passli.app is logged out. Click it and log in.
- "Update this login in Passli first": see [Passwords](passwords), "Needs update".
- "Reload this page to use Passli": the extension was updated. Reload the page.
- "Passli fills passwords on HTTPS pages only.": the page isn't secure. Better not to type a password there either.` },
  { id: "save-logins", title: "Save a new or changed password", answers: "What Passli saves when you sign in or change a password at a site.", page: "Passwords", text: `In Chrome, with the [extension](extension):
- **A new login:** type it at the site as usual. When you are in, Passli saves it without asking and says "Saved to Passli.". Click "Undo" if you don't want that. Passli then asks "Ignore this site?".
- **A changed password:** change it at the site. Passli asks whether to update the saved login. Click "Update".
- **The same password at another site:** Passli tells you, and asks whether to save it for this site too. If you don't know the site, change your password at the real one.
![The note "Saved to Passli." at the top of a site, with "Undo".](saved-login.webp =560x287)
![Passli asks whether to update the saved password of alex@example.com. "Update" is framed.](changed-login.webp =560x391)
To save a login by hand, see [Passwords](passwords).
## What can go wrong
- "Unlock Passli to save this login.": unlock Passli on your phone. Then add the login by hand if it wasn't saved.
- Passli can't save from some forms, because they belong to another site inside the page. Add the login on Passwords.` },
  { id: "use-codes", title: "Use a two-factor code at a website", answers: "Get the 6-digit code when a site asks for it.", page: "TOTP codes", text: `Some sites ask for a 6-digit code after the password. If the code comes from an authenticator app, Passli can keep it: see [TOTP codes](authenticator-codes) to add one.
## On a computer
1. Open TOTP codes on passli.app or in the phone app.
2. Press "Show codes" and approve.
3. Click the code to copy it, and paste it at the site.
![The page TOTP codes after "Show codes": the code of each site and the seconds left.](codes-shown.webp =760x661)
The Chrome extension fills in only the codes that [somebody shares with you](sharing).
## On iPhone
With [AutoFill](autofill-iphone) on, and iOS 18 or later, Passli offers the code above the keyboard.
A code by text message or email doesn't come from Passli. Look there for it.` },
  { id: "autofill-iphone", title: "AutoFill", answers: "Fill logins, passkeys and codes on iPhone.", page: "AutoFill", text: `AutoFill lets Passli sign you in to websites and apps on your iPhone or iPad.
1. In the phone app open AutoFill in the menu and tap "Enable in the app".
2. Tap the button for Step 2. It opens the iPhone's Settings. In iOS 18 or later you can also find it by hand: Settings, General, AutoFill & Passwords. Switch on Passli.
3. Go back to Passli. The iPhone gets your logins while Passli is open.
![The page AutoFill in the phone app. "Enable in the app" is framed.](autofill-start.webp =390x670)
![Step 1 is done. The button for Step 2, "Enable in iPhone Settings", is framed.](autofill-settings.webp =390x1208)
![Both steps are done: all set, 4 logins ready to fill. Your choices are below.](autofill-on.webp =390x1070)
Now tap a login box in Safari or an app. Tap Passli's suggestion above the keyboard, or the key symbol.
- Passwords work in every version that has this page.
- With iOS 26.2 or later Passli also suggests a strong password when you sign up or change one, and saves it.
- Codes need iOS 18 or later.
- Cards, addresses, email and phone (iOS 18 or later): hold the box, tap AutoFill, then Passli, and pick what to insert. One box at a time.
- Passkeys need iOS 26 or later.
## Your choices
- "Fill without a second Face ID": for Level 1 logins only. It is quicker, but whoever holds your unlocked iPhone can then fill in your logins.
- "Show my usernames in keyboard suggestions": turn it off if other people see your screen. The key symbol still works.
- "Always show Passli's screen before filling".
## What can go wrong
- The page says that Passli is still off in iPhone Settings: do step 2 again.
- A login is missing: open Passli, open AutoFill, and tap "Refresh logins".
- "Passli AutoFill on this iPhone belongs to another account.": one account at a time can use it. Turning it on here moves it.` },
  { id: "other-computer", title: "Somebody else's computer", answers: "Sign in to a site on a friend's, hotel or library computer, and leave nothing behind.", text: `Think first: whoever controls a computer can see what you do on it. If you can, sign in on your own phone instead.
## Best: type it yourself, and pair nothing
1. On your phone open Passwords, tap the three dots beside the login, then "Reveal".
2. Type the username and password on the computer. Don't let its browser save them.
3. If the site asks for a code, open TOTP codes on your phone, tap "Show codes", and type the code.
4. When you are done, log out at the site.
Nothing of your Passli is then on that computer. Change the password later if you don't trust the computer.
## If the site takes only a passkey
A passkey in Passli needs a browser that is paired and has Passli's extension. That gives the browser access to your Passli until you end it, so do this only on a computer you trust. Try first whether the site has another way to sign in.
1. [Pair the browser](pair-browser) and [set up the extension](extension).
2. Sign in at the site.
3. When you are done, log out at the site and remove the extension from Chrome.
4. On passli.app open Unpair and press "Unpair".
Logging out of passli.app alone is not enough: the browser stays paired.
## You forgot to unpair
On your phone open Paired devices and apps, tap the trash can beside that browser. This works from anywhere.` }
] };
export {
  all as default
};
