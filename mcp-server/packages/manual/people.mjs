// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "people", title: "Messages and calls", about: "Write to people and call them.", pages: [
  { id: "friends", title: "Friends", answers: "Accept or decline a friend request, send one, and see who your friends are.", page: "Friends", ai: "List the friends and requests; ask, accept, decline, remove (passli_account, topic senders).", text: `Your friends are the people you are linked with on Passli. They can message and call you and share with you. [Contacts](contacts) is something else: your private address book.
## When somebody new wants to reach you
Passli asks you once: "Accept friend request from" and the name. Until you say yes you see only who it is.
1. Tap the notification, or open Friends.
2. Look at the Passli ID, and read a red warning if there is one: the name may only look like somebody you know.
3. Press "Yes" or "No".
![The page Friends: Sam sent a friend request, and "Yes" is framed. Below it are two friends.](friends.webp =760x806)
- "Yes" puts them on your friend list. They can message and call you, share logins and keys with you, and send you crypto.
- "No" puts them on your blocklist. They see that you declined, and nothing more from them reaches you. See [Manage blocklist](blocklist).
Without an answer the question stays, and the same person causes no second notification.
## Add a friend
Press "Add friend", search for the person and press "Send friend request". See [Add friend](add-friend).
"Waiting" shows who hasn't answered yet, and who declined. To take a request back, select the person there and press "Take back".
## Remove a friend
Select the person in "Friends". "Remove" ends it for both: the next time, one of you gets the question again. "Block" also puts them on your blocklist. Both end what you share with each other.` },
  { id: "add-friend", title: "Add friend", answers: "Find somebody on Passli and send a friend request.", page: "Add friend", ai: "You can send a friend request to a whole Passli ID (passli_account, topic senders). You cannot search for people.", text: `1. Open Add friend, or press "Add friend" on the page Friends.
2. Enter at least 3 letters of the Passli ID or the public description, or a shorter ID whole, and press "Search".
3. Look at the Passli ID, and press "Send friend request" beside the person.
![The page Add friend: the search for "rob" found Robin and Robinson. "Send friend request" beside Robinson is framed.](add-friend.webp =760x548)
The button turns into "Request sent", and you get a notification when they answer. Once they say yes, you can [write](messages) to them, [call](calls) them and [share](sharing) with them.
## If they decline
You are told once. You can ask again only after they unblock you.
You can send 50 friend requests a day.` },
  { id: "blocklist", title: "Manage blocklist", answers: "Block somebody, see whom you blocked, and unblock.", page: "Manage blocklist", ai: "List and unblock the blocked people, or block one (passli_account, topic senders).", text: `Nothing from people on this list reaches you: no messages, calls, shares or notifications. If one of them sends you a friend request, they read that you declined.
![The page Manage blocklist with Prize Desk selected. "Unblock" is framed.](blocklist.webp =760x737)
## Block somebody
Enter the Passli ID under "Block somebody", or press "Find a person" there, then press "Block". If they are a friend, that ends, and so does what you share with each other.
"No" to a friend request blocks that person too.
## Unblock
Select one person or several and press "Unblock". They can send you a friend request again.` },
  { id: "sharing", title: "Sharing", answers: "Share a password, API key or secret with a person or a group, see who has what, stop.", page: "Sharing", ai: "You cannot share, accept or stop. Tell the user how. You read what others share with the user like their own items.", text: `Share a saved password with its codes, an API key or a secret with your [friends](friends). There is no end date: they have it until you stop.
## Share something
1. Open Sharing and press "Share". Tick what kind: passwords, API keys, crypto wallets or secrets. Press "Continue".
2. Search by name and tick what you want to share. Press "Continue".
3. Tick groups, friends or both, and press "Continue".
4. Press "Share".
5. On the website: open Passli on your phone, where the request waits for an hour, and press "Look at it".
6. The phone shows a security code for each new person. If it matters, compare it with theirs on a call. Press "Share" and approve with Face ID.
For a single item, press the three dots beside it in Passwords, API keys or Secrets, then "Share". You start at step 3.
Sharing always needs Face ID on your phone (Level 3), also for a new person or item in a group.
They have it once they accept, and so do their AI agents. They can't change it or share it on.
An API key is for their AI agents. Nobody sees the key, and it goes only to the addresses you saved it with.
![The page Sharing, view People: Kim has 3 items, Lee 1 and Robin 2. "Share" is framed.](sharing-people.webp =860x492)
![Step 2 of 4: shop.example and Home Wi-Fi are picked and stand above the search box. "Continue" is framed.](sharing-items.webp =860x563)
![Step 3 of 4: the group Family and three people. Kim is picked, and "Continue" is framed.](sharing-form.webp =860x779)
## Who has what
Press a person, a group or an item to see what belongs to it. Under "Items" is also what others share with you.
## Groups
Press "Groups", then "New group", and give it a name. Open it and press "Add people" and "Add items". Everybody in it can use everything in it, and sees its name, but not who else is in it.
![The group Family with two people and two items.](sharing-group.webp =860x660)
## Stop
Press the trash can beside an item, a person or a group, and then "Stop". Nobody can get it from Passli after that. Deleting the item ends it too.
They may have copied it before. If that matters, change the password at the website too.
![What Kim can use. Under Garage door code Passli asks whether to stop, and "Stop" is framed.](sharing-stop.webp =860x723)
Removing a friend or blocking somebody ends everything between you two.
## Somebody shares with you
1. Open Sharing. The request is at the top. Press "Accept" or "Refuse".
2. The item is then in your Passwords, API keys or Secrets, with a small sign beside its name. "From others" shows only those.
3. Press the three dots beside it: "Reveal", "Copy" or "Code".
![On the phone: Robin shares cinema.example with you. "Accept" is framed.](sharing-offer.webp =390x384)
Its owner sees each use in their Logs. To give it back, press its trash can on the page Sharing.
## Fill in a shared login
In your browser, press "Fill with Passli" on the login page, and again where the website asks for the code. It always needs your click.
AutoFill on the iPhone offers it too.
## Your AI agents
One that may use all your passwords, API keys, secrets or codes may also use those that others share with you. So may a chat that you allow a single shared item.
## What can go wrong
- The owner must open Passli: they changed the item, and their phone has not made your new copy yet.
- "Accept" is asked again: its website changed.
- You added a two-factor code after sharing the password: stop, and share it again.
- Somebody is not in the list: press "Add a friend" below it. They are in the list once they accept your request.
- A person's code is a different one than before: they may have set up their account again. Ask them on a call first.` },
  { id: "shared-wallets", title: "Share a crypto wallet", answers: "Let a friend pay from your crypto wallet within a limit in dollars, or pay from theirs.", page: "Sharing", ai: "You cannot share a wallet, change its limit or answer a payment: tell the user how. From a wallet that a friend shares with the user you can pay, if crypto is on for you: passli_crypto, action status lists it under sharedByFriends, and send with from, the ID of the friend, pays. Your own limits and the limit of the friend both count. If the answer says that it waits or is not known, do not send it again.", text: `Let a friend pay from your wallet, up to a limit in US dollars that you set for them. You can share it only with [friends](friends).
**Payments can't be undone.** Share a wallet only with somebody you trust with the whole limit.
## Share your wallet
1. Open Sharing and press "Share". Tick "Crypto wallets", then the wallet, then the friends.
2. In the last step set "Limit per day" and "Limit in total" for each friend, or tick "No limit". 0 means that your phone asks you every time.
3. Press "Share" and approve with Face ID on your phone.
![The last step: Kim gets $50 a day and $200 in total. "Share" is framed.](wallet-share.webp =390x487)
Your friend sees the wallet's address, all its balances and what is left of the limit. They get no key. They can't swap, share the wallet on or raise the limit. Their AI agents that may use crypto can do and see the same, and the limit counts for all of them together.
In a group, those who are in it now get the wallet, not those who come later.
## See what they spend
"Spending" in Sharing shows each friend's limits, what they spent and what is left. Press one to see the payments, change the limit or stop. You also get a notification for each payment.
![Spending: Kim's row is open, with the payments. "Change limit" is framed.](wallet-spending.webp =1000x557)
- Giving more needs Face ID. Giving less and "Stop sharing" don't, and apply at once. So does removing or blocking the friend. What was already sent can't be called back.
- The limit counts the fee of 1 USDC for a new address too. The total never starts again by itself.
- What Passli can't value is asked too, unless you tick "Also pay what Passli can't put a dollar value on" under "Change limit".
## Above the limit
Nothing is paid until you answer in Sharing, within a day. What you approve doesn't use up the limit.
![Kim wants to pay 80 USDC, over the limit of $50 a day. "Approve" is framed.](wallet-owner.webp =390x208)
## Pay from a friend's wallet
1. In Sharing, under "Wallet of" and your friend's name, press "Pay from it".
2. Enter who gets it, the amount and the purpose, and press "Continue".
3. Check the address and the amount. Press "Pay", or "Ask" if it is over the limit, and approve it.
![The wallet of Robin and the form to pay. "Pay" is framed.](wallet-friend.webp =390x871)
"Not known" under a payment: the answer of the exchange was lost. Look at the recipient's balance before you pay again.` },
  { id: "messages", title: "Messages", answers: "Write to somebody, forward and delete messages.", page: "Messages", text: `Messages are end-to-end encrypted: only the two of you can read them, not Passli.
1. Open Messages and press "Open" beside a friend. Somebody new: use [Add friend](add-friend) first.
2. Write, and press "Send".
![The page Messages with two people. Robin has one new message, and "Open" beside that name is framed.](messages.webp =860x513)
"Delivered" under a message means that it reached them.
## Forward
1. Tap the messages, then press "Forward".
2. Under "To" enter one Passli ID or more, with a semicolon between them. While you type, tap a person in the list to add them.
3. Press "Send".
![A conversation with one message selected and the box "To". Kim is suggested below it, framed.](forward.webp =860x692)
You can forward to friends. If somebody can't get it, Passli says who and why before anything is sent.
They see "Forwarded. Written by" and a name. Whoever forwards a message could have changed the name or the text, so it is no proof. The writer isn't told.
## Delete
Tap the messages and press delete. "Delete all" removes the whole conversation. This can't be undone, and the other person keeps their copy.
## Check that nobody is in between
Press "Security code" and compare the digits with the other person, in person or on a call.
## What can go wrong
- Somebody is on your blocklist: unblock them in [Manage blocklist](blocklist) first.
- "You are not friends any more, so you can't write.": one of you removed or blocked the other. Use [Add friend](add-friend).
- "This message is too long. Send it in parts.": the limit is about 3,500 letters.
- "Your messages are full. Delete some first."
- Passli says that somebody's key is not the one from before: don't write until you have asked the person another way, and tell support@passli.app.` },
  { id: "public-photo", title: "Public profile", answers: "Your Passli ID, photo and description, and what others see of you.", page: "Public profile", ai: "You can change the description (passli_account, topic preferences), not the Passli ID or the photo. Tell the user how.", text: `On the page "Public profile" is what other people can see of you. It is in the menu under "Account management". What websites get is on other pages: [Profiles](profiles) and [Personal information](personal-information).
![The page Public profile: Passli ID, public photo and public description. Below them "What others see".](public-profile.webp =760x1074)
"What others see" shows what somebody gets who looks up your Passli ID, with your photo and without one.
## Passli ID
It can be a short name or your full name, such as Mike or John T. Smith, Jr. Anything but a semicolon is fine, and capital letters don't matter.
Phone only: change it on this page, tap "Save" and approve. On the website you only see it.
## Public description
Write one line, such as your work or city, and press "Save". Everyone who looks you up can read it.
## Public photo
It is optional. You take it with the phone.
1. Tap "Take photo". You cannot choose a saved picture. Without that button, your version of the app cannot take one yet.
2. Follow the directions: look straight ahead, then turn your head to each side. Your phone says them if VoiceOver is on. If you cannot turn your head, move the phone to the other side instead: to your right when you are asked to turn left. If it does not go on, do what the screen says. In version 0.1.821 and later a button comes after ten seconds, with which you take the straight picture yourself or start again.
3. Look at the picture and tap "Save photo", or "Take again".
Only the straight picture is saved, without place and time.
"Remove photo" takes it away, on the phone and on the website. Then people see your initials.
## Who can find you
Anyone with a Passli account, by a part of your Passli ID or public description. They see and can copy your Passli ID, description and photo, and nothing else. See [Find people](find-people).
## Email and phone
They stand below the public part and are private: people who look you up never get them. Websites and people get them only if you approve, unless you made the record public yourself.
You see the default ones of [Personal information](personal-information). Change one and press "Save"; it is changed there too. "All personal information" opens the rest.` },
  { id: "find-people", title: "Find people", answers: "Search for somebody by a part of their Passli ID.", ai: "You cannot search for people. Tell the user how.", text: `Everybody with a Passli ID can be found. The search shows the Passli ID, [photo](public-photo) and public description, never an email address or phone number.
1. Press "Find a person". It is in Manage blocklist and Transfer. [Add friend](add-friend) has the same search.
2. Enter at least 3 letters of the Passli ID or the public description, and press "Search".
3. Press "Choose" beside the person.
![The search for "rob" found Robin and Robinson. "Choose" beside Robin is framed.](find-people.webp =760x445)
"Report" tells Passli about an offensive picture or somebody who pretends to be somebody else.
You can search 30 times an hour and 100 times a day.` },
  { id: "calls", title: "Secure Call", answers: "Call somebody.", page: "Secure Call", text: `End-to-end encrypted voice calls with your friends. Somebody new: use [Add friend](add-friend) first.
1. Open Secure Call.
2. Press "Call" beside a friend.
![The page Secure Call: a list of two friends with "Call" beside each.](secure-call.webp =760x457)
A call that nobody takes ends after 2 minutes.
## Take a call
- iPhone: like any other call.
- Website: press "Answer" while passli.app is open. Press "Enable incoming call alerts" once, so that you notice a call.
The call shows the name with "Verified by Passli".` }
] };
export {
  all as default
};
