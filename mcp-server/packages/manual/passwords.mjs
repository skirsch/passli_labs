// Pages of the user manual, as on https://passli.app/manual.
import { items } from "./items.mjs";
const all = { id: "passwords", title: "Passwords and codes", about: "Your saved logins and two-factor codes.", pages: [
  { id: "passwords", title: "Passwords", answers: "Add, see, change, copy or delete a saved login.", page: "Passwords", ai: items + " Read one with passli_read, for a task or when the user asks to see it. To fill it in at a website: see ai-browser.", text: `To fill logins in at websites, see [Fill in a password](fill-logins).
## Add a login
Mostly you don't have to: the [extension](save-logins) saves it when you sign in at a site. By hand:
1. Press "Add".
2. Enter the website, username and password. "Generate" makes a strong password. "Notes" is for anything else about it, such as a customer number.
3. Choose the level, or leave it, and press "Save".
![The page Passwords with four logins. "Add" is framed.](passwords-add.webp =860x846)
![The form for a new login: website, username, password, notes and level. "Save" is framed.](password-form.webp =860x573)
## See or copy a password
Press the three dots beside the login, then "Reveal" or "Copy". A password and its notes show for 30 seconds. Copying on a computer leaves it in the clipboard.
On the website "Reveal" asks at the login's own level, and at Level 2 at least. "Copy" asks at the login's own level, so one at Level 1 is copied without a question. In the phone app both need Face ID. You can change the levels: see [Change an approval level](change-levels).
![The page Passwords in the phone app. The three dots of one login are open and "Reveal" is framed.](password-phone.webp =390x848)
## Change a password
1. Change it at the website first. Passli can't do that for you.
2. Here press the pencil beside the login, enter the new password and press "Save". The notes stay.
For a strong one do it the other way round: press the pencil, then "Generate" and "Save", and enter that password at the website.
## Change the notes
Press the pencil, then "Show notes", which asks as "Reveal" does. Change them, up to 2,000 characters, and press "Save". The password stays. An emptied box deletes them.
![Edit of a login. The box "Notes" is framed.](password-notes.webp =860x511)
## Turn one off for a while
Press the three dots beside the login, then "Disable": it is not filled in at any website, by you or an AI. "Enable" turns it on again.
## Delete
Press the trash can beside it, or tick several and press "Delete". You can undo this for 7 days: see [Account changes](changes-undo).
## What can go wrong
- "Needs update": an older login. It fills in only after you press "Update" in the box "Update these logins". Check first that the website shown is right.
- A login is missing: it may be in another [profile](profiles). The page shows those of the profile you are in.
- The notes are gone after "Update" in Chrome: an older extension drops them. For 7 days they are in [Account changes](changes-undo).
- Passli doesn't save logins for a site: look under "Sites Passli doesn't save logins for" and press "Save logins again".` },
  { id: "import-passwords", title: "Move to Passli", answers: "Import from 1Password, Bitwarden, LastPass, Chrome, Edge, Apple Passwords or RoboForm.", page: "Import", text: `Your old password manager saves everything in a file. Passli reads that file. This works only on the website, on a computer.
1. On passli.app open "Import" and press the name of your old password manager.
2. Follow the steps there to get the file. If there are two kinds of file, the page says which one has more in it.
3. Press "Choose file", or drop the file on the page.
4. Look at the list. Untick what you don't want. Search for one by name or website: Passli says what happens to it and why. For cards and identities choose whose they are: yours, or another person's. If the file doesn't say, you must choose.
5. Choose a level and press the import button.
6. Delete the file, also from the trash. Anyone who has it can read all your passwords.
7. Use Passli for a few weeks. Then delete your old account.
![The page Import with the steps for Bitwarden. "Choose file" is framed.](import-choose.webp =760x724)
![What is in the file: passwords, one-time codes, cards, notes, and what can't come along. The import button is framed.](import-review.webp =760x1251)
## When a login has another password in Passli
Choose for all or for single ones:
- "Keep both": the one from the file is added with "(imported)" in its name.
- "Keep what is in Passli": the one from the file is not taken.
- "Use the one from the file": its password, notes and name take the place of yours, even when it has no notes. You can undo it for 7 days: see [Account changes](changes-undo).
![Two logins differ. The three choices are framed.](import-conflict.webp =760x1289)
## Where everything goes
- Logins: Passwords, in the profile you are in.
- Setup keys of two-factor codes: TOTP codes. Passli's servers get these keys, because they make the codes.
- Cards, addresses and identities: Personal information. Medical records and health insurance are there under Health, other insurance under Financial.
- Wi-Fi networks: Secrets, with a QR code to join.
- Notes, and what has no place of its own: Secrets, with the tag "Imported".
## What can't come along
- Passkeys: sign in at each site and add a new one there.
- Attached files: save them on your computer.
- Chrome, Edge and most CSV files have only passwords. Enter your cards and addresses under Personal information.
The result page lists each item that you must add yourself.
## RoboForm: two files
RoboForm's CSV file has no identities, cards or bank accounts. Its program on your computer saves them as a web page:
1. In RoboForm choose RoboForm (Mac: File), then "Print List", then "Identities".
2. Save the page as a file.
3. Import the CSV file first. Then import this file the same way. Delete both.
## What can go wrong
- You can't find a login after the import: choose the same file again and search for it. It may have another name, or be on the Secrets page because it has no website or password.
- The import stopped halfway: import the same file again. What is saved already is skipped.
- A login has "(imported)" in its name: you kept both. Delete the wrong one.
- "Same login under another name": website, user name and password are the same, as for two brands of one company. Both are kept unless you leave one out.
- "This file is protected with a password": export again and choose the kind without encryption.` },
  { id: "authenticator-codes", title: "TOTP codes", answers: "Two-factor codes: add one, show the code, delete it.", page: "TOTP codes", ai: "List them, read the current code (passli_read with totp), and rename, disable, enable or delete one. You cannot add one.", text: `These are the 6-digit codes that many sites ask for after the password. Passli takes the place of an authenticator app.
## Add one
1. At the website turn on two-factor sign-in with an authenticator app. It shows a QR code.
2. In Passli open TOTP codes, press "Scan QR code" and scan it.
3. Enter the code from Passli at the website.
![The page TOTP codes with three sites. "Scan QR code" is framed.](codes.webp =760x661)
Can't scan? Press "Add", type the name and setup key, and press "Save".
Save the recovery codes that the website gives you, for example in [Secrets](secrets).
## Use a code
Press "Show codes" and approve. Tap a code to copy it. They lock again after 5 minutes. To use one at a website or on iPhone, see [Use a two-factor code](use-codes).
## Delete one
1. First turn two-factor sign-in off at the website. Otherwise you may be locked out there.
2. Here select the code, press "Delete" and confirm.
You can undo this for 7 days.` }
] };
export {
  all as default
};
