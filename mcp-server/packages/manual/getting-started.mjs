// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "getting-started", title: "Getting started", about: "What Passli is, and how to set it up on your phone and computer.", pages: [
  { id: "what-is-passli", title: "What Passli is", answers: "What Passli does, and what the phone app, website and extension are each for.", text: `Passli keeps your passkeys, passwords, authenticator codes, secrets, API keys, crypto keys, SSH keys and personal information. You sign in to websites with passkeys, which resist phishing, and you approve what matters on your phone.
## The three parts
- **Phone app** (iPhone and iPad): creates and restores accounts, approves requests with Face ID, scans QR codes, makes backups and checks your ID. It has most other pages too. Profiles and crypto are only on the website.
- **Website, passli.app:** the place to manage everything.
- **Extension for Chrome:** saves and uses passkeys and passwords at websites, and connects crypto apps.
## You decide
Passli asks before important things. How often it asks is your choice: see [Approval levels](levels). This manual says what we recommend, and why.
Passli has no AI of its own. You can connect the AI you already use: see [Connect your AI](connect-ai).` },
  { id: "setup-pictures", title: "Set up Passli in pictures", answers: "The whole setup screen by screen: phone, computer, extension, first login.", text: `Every screen up to your first login. All names are made up.
## On your phone
With the pairing, about 8 minutes.
1. Email support@passli.app for an invitation and open it on your iPhone. Get Apple's app TestFlight, and install Passli in it. ![A drawing of Apple's TestFlight with Passli in it. The install button is framed.](draw-testflight.webp =390x591)
2. Open Passli and tap "Create a new account". ![The first screen of the phone app. "Create a new account" is framed.](sign-up.webp =390x512)
3. Passli says what comes. Tap "Start". ![The list of the seven steps of the setup. "Start" is framed.](sign-up-start.webp =390x872)
4. Choose a username and describe yourself in a few words. Everyone can see both. A photo is optional. Tap "Next". ![Step 1: the username Alex, shown as available, a description, and room for a photo. "Next" is framed.](sign-up-name.webp =390x1005)
5. Choose a Recovery PIN of 6 digits or more and type it twice. **Remember it:** you need it to get your account back on a new phone. ![Step 2: the Recovery PIN, typed twice and shown as dots. "Next" is framed.](sign-up-pin.webp =390x862)
6. Write a hint that only you understand, without the PIN. Tap "Create account". ![Step 3: a hint for the Recovery PIN. "Create account" is framed.](sign-up-hint.webp =390x675)
7. Passli shows what you approve, with a backup in iCloud Keychain. Tap "Yes". ![The phone asks: Create your Passli account? The account and its backup follow. Below are "No" and "Yes".](approve-account.webp =300x266)
8. Look at the phone for Face ID. Keep Passli open until it is done. ![A drawing of a phone that checks a face with Face ID.](draw-face-id.webp =390x501)
9. Tap "Approve push notifications". Passli then tells you when it needs you. ![Step 4: notifications. "Approve push notifications" is framed.](sign-up-push.webp =390x781)
10. The iPhone asks too: allow it. ![A drawing of the iPhone's question whether Passli may send notifications. The button to allow it is framed.](draw-notifications.webp =390x461)
11. Tap "Enable in the app" and approve with Face ID. Passli can then fill in your logins. ![Step 5: AutoFill, in two steps. The first, "Enable in the app", is framed.](sign-up-autofill.webp =390x850)
12. If the iPhone asks to turn on AutoFill, agree. Or tap **Enable in iPhone Settings** and turn on Passli there. Back in Passli, tap "Continue". That no login is ready to fill is normal now. ![A drawing of iPhone Settings, AutoFill and Passwords. The switch beside Passli is framed and on.](draw-autofill-switch.webp =390x431)
13. Your account is ready. Further down you can add your name, email address and phone number. Leave this page open. ![The optional part: buttons to add your name, your email address and your phone.](sign-up-information.webp =390x472)
## Pair your computer
The code works for 5 minutes. If it expired, click "Start a new request".
14. On the **computer**, open passli.app in Chrome. Click "Log in with your mobile app". ![passli.app before you log in. "Log in with your mobile app" is framed.](log-in.webp =620x374)
15. Give this browser a name that you will recognize. Click "OK". ![The box with the device name, here Chrome on my desk. "OK" is framed.](pair-name.webp =620x288)
16. A QR code appears. Leave it there. ![The QR code on the computer, with the time left. The code in this picture is made up and does nothing.](pair-code.webp =620x396)
17. On the **phone**, tap "Go to Home". ![The phone says: Your account is ready. Now your computer. "Go to Home" is framed.](sign-up-computer.webp =390x998)
18. On the **phone**, tap Scan QR code, the symbol at the top right. ![The top of Home on the phone. The QR code symbol at the right is framed.](phone-top.webp =390x86)
19. Point the phone at the code on the computer. If the iPhone asks for the camera, allow it. ![A drawing of a phone whose camera points at the QR code on a computer screen.](draw-scan.webp =620x391)
20. On the **phone**, check that this is your computer. Tap "Yes", then Face ID. ![The phone asks: Pair a new device? The device name and the network follow. Below are "No" and "Yes".](approve-pairing.webp =300x373)
21. The phone says that Passli is set up. Tap "Done". A short tour follows. ![The phone says: Passli is set up, with all steps done. "Done" is framed.](sign-up-done.webp =390x928)
## Add the Chrome extension
It saves and fills logins at websites.
22. You are logged in on the computer, and this box is at the top. Click "Add Passli to Chrome". ![The box on passli.app that offers the extension. "Add Passli to Chrome" is framed.](extension-add.webp =620x221)
23. The Chrome Web Store opens. Click **Add to Chrome**. ![Passli's page in the Chrome Web Store. The button to add it is framed.](chrome-store.webp =780x318)
24. Chrome asks once more. Click **Add extension**. ![Chrome's own question whether to add Passli, and what it may do. The button to add the extension is framed.](chrome-add-extension.webp =448x240)
25. passli.app opens again. Click "Set up". ![The box "Set up Passli in this browser" on passli.app. "Set up" is framed.](extension-set-up.webp =620x250)
26. The computer waits for your phone. ![The box now says "Approve on your phone", with a button to show a code instead.](extension-asked.webp =620x174)
27. On the **phone**, open the request. Tap "Yes", then Face ID. ![The phone asks: Pair a new device? This time it is the extension. Below are "No" and "Yes".](approve-extension.webp =300x430)
28. The computer says "Passli is ready in this browser." Reload the sites that were already open. ![The box on passli.app says "Passli is ready in this browser."](extension-ready.webp =620x145)
## Your first login
29. Log in to a site as you always do. Passli saves the login by itself. ![The page of a made-up shop after the login. Passli says that it saved the login, with a button to undo it.](saved-login.webp =560x287)
30. Next time, click "Fill with Passli". ![The login form of a made-up shop. "Fill with Passli" is framed.](fill-login.webp =560x391)
31. If a site offers a passkey, take it: it is safer than a password. Click "Approve". ![Passli's window at a made-up shop: Save passkey in Passli? "Approve" is framed.](save-passkey.webp =460x606)
## More about each part
- [Create an account](create-account), [pair a browser](pair-browser), [the extension](extension).
- Next: [bring your passwords](import-passwords) and make a [second backup](backups).
The light pictures are drawings; the real screens differ.` },
  { id: "start-here", title: "Set up Passli: the short version", answers: "The order to do things in: phone, computer, extension, first login.", text: `1. On your iPhone or iPad, [create your account](create-account).
2. On your computer, [pair your browser](pair-browser) at passli.app.
3. In Chrome, [add the extension](extension), so that Passli can sign you in to websites.
4. [Bring your passwords](import-passwords) from your old password manager, or let Passli save them as you sign in.
5. On the iPhone, [turn on AutoFill](autofill-iphone), so that Passli fills logins in Safari and in apps.
6. Make a [second backup](backups), or [add a second phone](add-phone). Then a lost phone is no problem.
Do 1 and 2 first: together they take about 8 minutes. The rest can wait until you need it.
To see each screen first, open [Set up Passli in pictures](setup-pictures).` },
  { id: "create-account", title: "Create an account", answers: "How to start with Passli.", text: `An account starts in the phone app, not on the website. [Here is every screen in pictures](setup-pictures#on-your-phone).
1. Install the Passli app on your iPhone or iPad. While it is not in the App Store you need an invitation for Apple's TestFlight. Email support@passli.app to ask.
2. Open it and tap "Create a new account", then "Start".
3. Choose a username and write a short description of yourself. Everyone can read the description. A [public photo](public-photo) is optional. Tap "Next".
4. Choose a Recovery PIN and type it twice. We recommend 6 digits or more. Then give a hint, without the PIN in it, and tap "Create account". Approve with Face ID when your phone asks.
5. Tap "Approve push notifications", so that Passli can tell you when something waits for your answer.
6. If "Turn on AutoFill" comes next, follow it, or tap "Not now". See [AutoFill](autofill-iphone).
7. The page "Your account is ready. Now your computer" helps you [pair your browser](pair-browser). You can also do this later. Your name, email address and phone number are optional.
![The first screen of the phone app. "Create a new account" is framed.](sign-up.webp =390x512)
![Step 1 of the new account: the username Alex, shown as available, a description, and room for a photo. "Next" is framed.](sign-up-name.webp =390x1005)
![Step 2: a box for the Recovery PIN and one to repeat it.](sign-up-pin.webp =390x862)
A short tour follows. You can skip it, and see it again at any time: see [How to use Passli](tour).
## Your Recovery PIN
Remember this PIN. You need it to get your account back on a new phone. If you forget it and have no phone with your account, only a security key that you added can bring the account back.
Passli saves a backup in your iCloud Keychain by itself. Look on your iPhone that iCloud Keychain is on. If Home says "This account has no backup. Save one in iCloud Keychain.", tap "Save to iCloud Keychain".
## What can go wrong
- "This username is already taken. Choose another one.": try another. You can use anything but a semicolon.
- It takes long: keep Passli open and approve each Face ID request. If it doesn't finish, close Passli and open it again. It continues where it stopped.` },
  { id: "pair-browser", title: "Pair a new browser", answers: "Use Passli in another browser or on another computer.", text: `Pairing connects a browser with your account. You do it once for each browser. [Here is every screen in pictures](setup-pictures#pair-your-computer).
1. On the computer open passli.app and click "Log in with your mobile app".
2. Check the "Device name". You will see it in your list of devices, so choose a name you recognize. Click "OK".
3. A QR code appears. On your phone open Passli, unlock it, and tap Scan QR code, the symbol at the top right of Home.
4. Point the phone at the code. Check what the phone asks, then approve with Face ID.
![passli.app before you log in. "Log in with your mobile app" is framed.](log-in.webp =620x374)
![The next page: the box with the device name, here Chrome on my desk. "OK" is framed.](pair-name.webp =620x288)
![Then the QR code appears, with the time left. The code in this picture is made up and does nothing.](pair-code.webp =620x396)
![The top of Home on the phone: menu, account name, lock, and the QR code symbol at the right.](phone-top.webp =390x86)
![The phone asks: Pair a new device? The device name, the address and the network follow. Below are "No" and "Yes".](approve-pairing.webp =300x373)
The computer goes on by itself, and you are logged in. In Chrome you can now [add the extension](extension). If it was there before the scan, that one approval has set it up too.
Does an AI control that browser? Then see [Let an AI sign in to websites](ai-browser). Passli takes every browser that you pair like this for a person's: see [You or an AI](person-or-ai).
## In the browser of the iPhone itself
There is no code to scan. Give the device a name and tap "OK". The Passli app opens. Approve there and go back to the browser.
## What can go wrong
- "This request expired.": the code works for 5 minutes. Click "Start a new request".
- "Pairing expired" on the phone: the code is too old. Start a new request on the computer, then scan again.
- The phone warns that the computer is on another network: that is normal if one uses mobile data. If you didn't start this yourself, refuse.
Approve only a code that you asked for. Whoever shows you a code gets into your account with it.
On a computer that isn't yours, read [Somebody else's computer](other-computer) first.` },
  { id: "extension", title: "The Chrome extension", answers: "Install the extension and set it up.", text: `With the extension, Passli saves and uses your passkeys and passwords at websites. It works in Chrome on a computer. [Here is every screen in pictures](setup-pictures#add-the-chrome-extension).
1. In Chrome, [pair your browser](pair-browser) with passli.app and stay logged in.
2. Right after pairing, a box offers "Add Passli to Chrome". Click it, and add the extension in the Chrome Web Store.
3. Back on passli.app, find the box "Set up Passli in this browser". Click "Set up".
4. Approve on your phone with Face ID.
5. When it says "Passli is ready in this browser.", you are done. Reload the sites that were already open.
![The box on passli.app that offers the extension. "Add Passli to Chrome" is framed.](extension-add.webp =620x221)
![The box "Set up Passli in this browser" on passli.app. "Set up" is framed.](extension-set-up.webp =620x250)
Stay logged in to passli.app. You can close its tab. Keep it open only for crypto apps, and for sites that ask you to sign something.
## With one scan
On a computer that isn't paired yet, add the extension first. passli.app then opens by itself. Log in there with the QR code: one Face ID pairs the browser and sets up the extension. Don't want that? Untick "Also set up the Passli extension in this browser" above the code.
## The box isn't there
- To install: open the [Chrome Web Store](https://chromewebstore.google.com) and search for Passli.
- To set up: open Passwords on passli.app. The box is there too, for as long as the extension needs it.
## What can go wrong
- Nothing arrives on the phone: click "Show a code instead" and scan the code.
- "The last setup didn't finish": click "Remove and set up again".
- "The Passli extension is turned off": it is disabled in your account. Enable it on [Paired devices and apps](devices).
- "The Passli extension is not answering": reload the page and try again.
- "Sign in to Passli first": open passli.app, log in, then try again.` },
  { id: "sign-in", title: "Log in to the website", answers: "How to log in or sign in to passli.app, and log out.", text: `Open passli.app. A new browser must be [paired](pair-browser) first. After that there are two ways to log in.
## With your phone
1. Click "Log in with your mobile app".
2. Scan the code with Passli on your phone and approve with Face ID.
You can have the request sent instead: click "Send a request to my phone instead", choose your user, then approve on the phone. The link is there only in a browser that knows you.
## With a passkey
Click "Log in with a passkey". This works once you have made a passkey for passli.app itself. A new account has none. To make one, see [Passkeys for Passli login](login-passkeys).
![The login page of passli.app. "Log in with a passkey" is framed.](log-in-passkey.webp =620x332)
## Log out
Click the logout icon at the top right. The browser stays paired, so the next login is short. To take the browser off your account, use [Unpair](unpair).
## What can go wrong
- "Account locked": unlock Passli on your phone, then try again.
- No passkey window appears: reload the page and try again, or log in with your phone.` },
  { id: "home", title: "Home", answers: "What the first page shows.", page: "Home", text: `New here? See [Set up Passli in pictures](setup-pictures).
Home gives an overview: recent sign-ins at sites, active devices, saved passkeys, crypto balance and what needs attention. "Refresh" updates it.
## On the website
The menu is on the left. Type part of a page's name in "Search menu" to find it. On most pages you select a row in the list and then press a button above it. Click the Passli logo to come back to Home.
## In the phone app
- The menu is at the top left.
- The padlock and the QR scanner are at the top right, on every page.
- On the other pages, tap the Passli logo to go Home.
- Your name is in the middle. Tap it if you have more than one user on this phone.
- Requests that wait for your answer are on Home too: see [Answer a request on your phone](approve-request).` },
  { id: "tour", title: "How to use Passli", answers: "The short tour in the phone app.", page: "How to use Passli", text: `A short tour of the phone app: the scanner, the padlock, your name, the menu, your logins, Feedback and the levels. You saw it when you made your account. To see it again, open the menu and tap How to use Passli. "Skip" ends it at any time.` },
  { id: "manual", title: "About this manual", answers: "How to search the manual, send a page to somebody, or give it to an AI.", page: "User manual", text: `Open User manual in the menu, or passli.app/manual in any browser. Nobody needs to log in to read it.
- **Search:** type a few words on the contents page, such as lost phone. You get every page and chapter that has all of them. "Cancel" shows the full manual again.
- **Send a page:** press "Copy link" on it. In the browser, each heading has its own link too.
- **For an AI:** give it the address passli.app/manual/contents.txt. It lists every page as plain text. An AI that is connected to Passli has the manual already: just ask it.
- **For programmers:** how a program uses Passli is in the [API documentation](https://passli.app/developers), not here.
- **Tell us what to improve:** press "Feedback" at the end of the page. In the browser you must be logged in to Passli; otherwise the button is grey. Only you and the Passli team see your comment.
![The box on a page of the manual, with a comment typed in. "Send" is framed.](manual-feedback.webp =760x323)
A word in **bold** is what you see on the screen. For anything else than this manual, see [Feedback](feedback).` },
  { id: "cost", title: "What Passli costs", answers: "Price, fees, and which devices it works on: iPhone, Android, computers.", text: `This manual has no price for an account. For anything about price, email support@passli.app.
Crypto has fees: 1 USDC once for sending to a brand-new address, 1 USDC once for your first deposit, 0.05 USDC for each deposit or withdrawal, and trading fees on swaps. A withdrawal can have network fees too. Passli shows the fees before you confirm.
## What it works on
- The phone app is for iPhone and iPad. There is no Android app.
- The website works in a browser on any computer.
- The extension works in Chrome.` }
] };
export {
  all as default
};
