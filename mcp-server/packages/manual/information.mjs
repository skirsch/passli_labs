// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "information", title: "Personal information", about: "Your own details, who gets them, and profiles.", pages: [
  { id: "personal-information", title: "Personal information", answers: "Keep names, addresses, cards, passports and other records.", page: "Personal information", ai: "List the kinds of records, read a record or one detail, and add, change or delete one (the pii- tables, or personal for one detail).", text: `On the website and in the phone app, in the menu. Records about you and your family, such as addresses, passports, cards and insurance.
## Start
1. Press "Add record". Choose the "Datatype" Person and enter your name.
2. Turn on "This is me" and press "Save".
## Add more
1. Press "Add record" and choose the "Datatype", such as Email, Passport or Credit Card.
2. Fill in the fields. Those with a star are required.
3. Choose who may see it, and press "Save".
![The page Personal information with three records of Alex Example. "Add record" is framed.](information.webp =860x945)
For a home, car or life policy choose "Insurance policy"; for a health plan choose "Health insurance". A Wi-Fi password goes to [Secrets](secrets).
## Who may see it
- Private: only your devices can read it. The record's name and tags stay readable, so put nothing private there. We recommend Private.
- Friends: friends you approved, and Passli.
- Public: everybody.
## Find, change or delete
Use "Search records". Click a record's name to change or delete it. If you delete a person, the records that belong only to that person go too.
An empty record says "Empty": press "Delete" under it.
## Categories and AI
Most records have a category by themselves: Contact, IDs, Financial, Health or General. You decide which categories an AI may use: see [what an AI may do](authorizations).
Where a record says "No category yet", choose one right there. Until then AI agents can't read it. For many at once, choose "No category" under "Category", then press "Choose for several at once".
## What can go wrong
"Can't be opened": this device can't read the record. It is not empty. Look at it on your phone before you delete it.` },
  { id: "contacts", title: "Contacts", answers: "Your own address book, which your AI can look people up in.", page: "Contacts", ai: "List or find contacts, read, add, change or delete one (the table contacts), with all their emails and phone numbers. If several people have the name, ask the user which one. You cannot see their pictures, and nobody is invited or written to by adding a contact.", text: `Your private address book, not your [friends](friends) on Passli: name, company, emails, phone numbers, picture, notes and, if you like, the person's Passli User ID. To fill it from Outlook, Google or Apple, see [Import and export contacts](contacts-import).
## How is this different from Outlook?
We can't read your data. Your device encrypts each contact, with its name and picture, before it goes to Passli. Microsoft, Google and other email services can read the contacts you keep with them.
The one exception: when you let an AI use Contacts, our connector opens them to find the person, and the AI's company sees what it looks up.
Passli does see how many contacts you have, about how long each is, whether it has a picture and when it changed.
## Add one
1. Press "Add" and fill in at least one box.
2. Press "Save".
## Several emails and phone numbers
1. Click the person, and press "Add" below the phone numbers.
2. Choose what it is, such as "Home phone", and type it.
3. Choose another kind in the box beside it if you like, or "Own word".
4. Press "Save".
With several emails, one is the main email. To choose another, press "Make main" beside it.
![The form for Claire Smith with two emails and three phone numbers. "Add" below them is framed.](contacts-form.webp =860x518)
The list shows the main email, and "+2" if there are two more. Searching finds a person by any of them.
On a phone whose Passli app is not updated yet, the others stand in Notes. They are not lost when you save there; leave those lines as they are.
## Import and export
Bring people from Outlook, Google or Apple, and take them out again: see [Import and export contacts](contacts-import). Contacts holds at most 30,000 people.
## Find, change or delete
Search for any part of a name, company, email, phone number or note. Click a person to see or change everything, or press the trash can to delete them. You can undo a change, a deletion or an import for 7 days: see [Account changes](changes-undo).
![The page Contacts with four made-up people. "Import" is framed.](contacts.webp =860x541)
## Let your AI use it
Give your AI the table Contacts, for example with "Read" only: see [what an AI may do](authorizations). Then you can say: invite Claire Smith to be a tester. It finds her email here and uses your API key for the rest. If there are two Claire Smiths, it asks which one.` },
  { id: "contacts-import", title: "Import and export contacts", answers: "Bring your address book from Outlook, Google or Apple, and take it out again.", text: `Your device reads and writes the file, so its contents go to Passli only encrypted.
## Import
1. Make the file in your other address book, as described below. Only a vCard file (.vcf) can have the pictures in it; a CSV file doesn't.
2. On the page Contacts press "Import", then "Continue", and choose the file. You can choose several vCard files at once.
3. See how many contacts the file has, and how many are new, changed or the same. To keep your own version of the changed ones, clear the box above them.
4. Press the button that says how many it imports. Stay on the page until it is done.
![An import of four people: two are new, one has a new cell phone number and one is the same.](contacts-import.webp =860x334)
## Make the file
With pictures (vCard):
- iCloud: open icloud.com/contacts, select the people, press Share, then Export vCard.
- iPhone: in Apple's Contacts app open Lists, hold your finger on a list and choose Export.
- Mac: in Contacts select the people, then File, Export, Export vCard.
- Classic Outlook for Windows makes a vCard of one person at a time: open the person, then File, Save As. For many people, use Apple's Contacts if they are there too.
Without pictures:
- Google: open contacts.google.com and press Export. Google's files, vCard too, have only links to the pictures, and Passli does not open links. If these people are also on your iPhone or Mac, export them there.
- Outlook on the web, and new Outlook for Windows: open People, then Manage contacts, then Export contacts.
- Classic Outlook for Windows: open File, then Open & Export, then Import/Export. Choose Export to a file, then Comma Separated Values, then your Contacts folder.
Delete the file afterwards: it is not encrypted.
## Good to know
- Importing the same file again adds nobody twice. If an import stops half way, import the file again: it adds the rest.
- You can import a CSV file now and a vCard file later. Passli then adds the missing pictures. A person with a picture keeps it.
- All emails and phone numbers come along, with their kinds if the file has them. One without a kind is shown without one. An address, a birthday and whatever else you wrote and has no box of its own goes to Notes. What programs note for themselves, such as a sort order, is left out.
- Further emails and numbers that an earlier import put in Notes now stand with the others. Nothing you typed yourself is changed, unless it looks exactly like such a line, such as Home phone: 555 0100.
- Notes over 10,000 characters are cut to the first 1,000, and Passli names those people.
- Passli does not follow later changes in Outlook. Import a new file for them.
## Export
Select people, or nobody for all, and press "Export".
- vCard is for Apple and most phones, and takes the pictures along.
- Google CSV has every email and number with its kind.
- Outlook CSV has three emails, and one or two numbers of each kind. Any others go to the notes. Outlook has no place for the kind of an email. A number without a kind is under Other Phone.
Delete the file when you are done: it is not encrypted.` },
  { id: "share-information", title: "Share information with a site", answers: "What a site gets, and how to stop it.", page: "Passkeys and other signing keys", ai: "See what a site gets, or stop sharing with it (passli_account, topic sites). You cannot change single answers.", text: `A site where you sign in with Passli can ask for your name, email or phone number. You decide on each one.
1. The site asks. Passli shows what it wants.
2. For each one choose to share it or "Do not share".
3. Press "Continue".
You can sign in without sharing anything.
## Stop sharing
1. Open Passkeys and other signing keys, tab "Sign in with Passli".
2. Press the pencil beside the site.
3. Under "Information sharing" choose "Deny" and press "Save".
![The form for a site. Under "Information sharing" there is a choice for the name and one for the email.](sharing.webp =860x508)
What the site already has stays there. Ask the site to delete it.` },
  { id: "identity-check", title: "Identity Verification", answers: "Prove who you are with a photo ID.", page: "Identity Verification", text: `You need a photo ID and your phone.
1. In the phone app open Identity Verification. On the website press "Continue on phone" and scan the QR code.
2. Read what happens with your data, and press "Agree and verify".
3. Take a picture of your ID and of your face. For a passport, hold the phone to its chip.
4. The page shows the result. If it isn't there yet, press "Check verification result" later.
![The end of the page in the phone app, after the text about your data. "Agree and verify" is framed.](identity-check.webp =390x135)
## Remove it
Press "Remove ID", then "Confirm ID removal".
## What can go wrong
- "In Review": wait, and look again later.
- The ID is registered to another account of yours: remove it there first. An ID can be in only one account.
- You stopped in the middle: press "Continue verification".` },
  { id: "profiles", title: "Profiles", answers: "Keep separate wallets and site identities in one account, and switch between them.", page: "Profiles", ai: "List, add, change, archive or restore one (passli_account, topic profiles).", text: `With profiles you keep, for example, work and home apart in one account. Most people need only one.
## Make one
1. On the website open Profiles and press "Add".
2. Enter a name and press "Save".
![The form for a new profile: name, description, and whose information it starts with.](profile-form.webp =760x524)
A new profile uses everything from Default until you change something. Security settings are the same for all profiles.
## Switch
Click the profile's name at the top.
## Delete
Press the trash can beside it. It moves to "Archived profiles", where you can restore it. You can't delete Default.` }
] };
export {
  all as default
};
