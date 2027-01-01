// Pages of the user manual, as on https://passli.app/manual.
import { askYourAi, setUpSteps, signInSteps } from "../passli-ai-steps.mjs";
import { default as ownComputer } from "./ai-own-computer.mjs";
const pagesThatWait = [];
const all = { id: "ais", title: "Using Passli with AI", about: "Let an AI use Passli, as far as you want.", pages: [
  { id: "what-ai-can-do", title: "What an AI can and cannot do with Passli", answers: "Start here: the two ways, and a page for each AI.", text: `Ask the AI you already use how Passli works, or let it do things in Passli for you. You choose how much it may do. For anything more, your phone asks.
## Two ways
- **An AI in a chat:** [connect it](connect-ai). It can then work with what you keep in Passli.
- **An AI with a browser of its own:** [set Passli up there](ai-set-up). It can then [sign in to websites](ai-browser).
Each takes one scan and one Face ID. An AI can have both.
## Which page is for you
| You use or want | Page |
| ChatGPT | [Passli in ChatGPT](chatgpt) |
| Claude or Claude Code | [Passli in Claude](claude) |
| Grok or Grok Bot | [Passli in Grok](grok) |
| Another AI | [Connect your AI](connect-ai) |
| The connection on your own computer | [Our cloud or your own computer](ai-cloud-or-own), [Passli's MCP server on your computer](ai-own-computer) |
| The AI works with your key for GitHub or another service | [Let an AI use an API key](ai-api-key) |
| The AI sends or swaps crypto | [Let an AI send and swap crypto](ai-crypto) |
| Change what an AI may do | [Limit what an AI may do](authorizations) |
| Sites should know that it is an AI | [You or an AI](person-or-ai) |
| The AI should go | [Disconnect an AI](disconnect-ai) |
## A connected AI can, as far as you allow
- explain how Passli works;
- list, add, rename, change, disable, enable and delete passwords, secrets and API keys, and set their level. It can read the first two;
- use an API key through Passli without seeing it;
- list, rename, disable, enable and delete passkeys, and set their level;
- make and manage SSH keys;
- read authenticator codes, and rename, disable, enable and delete them;
- read, add, change and delete personal information and [contacts](contacts), without their pictures;
- see what changed in your account and undo it;
- change many items at once;
- log out, disable or remove a device;
- see and change Preferences, authorizations, profiles, sites and friends;
- see your logs, and your crypto balances and history;
- [send and swap crypto](ai-crypto), once you turn that on;
- ask for your personal signature on a text or document.
## It cannot
- sign in to a website for you. An AI with its own browser can: see [Let an AI sign in to websites](ai-browser);
- pair a device, or import a crypto key;
- read or write messages;
- delete your account;
- get a private key or your Recovery PIN, or restore an account.
For what it cannot do, it can tell you the page and the steps.` },
  { id: "connect-ai", title: "Connect your AI", answers: "Use Passli from ChatGPT, Claude, Grok or another AI.", page: "Connect your AI", ai: "You are connected already. The user can also ask you to disconnect (passli_disconnect).", text: `These steps are the same for every AI. What is special in yours: [ChatGPT](chatgpt), [Claude](claude), [Grok](grok).
1. Open Connect your AI in the menu and choose your AI. The page shows where to click in it.
2. In your AI, add a connector with this address: https://mcp.passli.app/mcp
3. Passli's page opens: "Step 1 of 2". Under "What this AI may do" choose one of the four choices below. Then press "Continue" at the bottom.
4. "Step 2 of 2" shows a QR code. Scan it with Passli on your phone. If you are on that phone, press "Open Passli" instead. Check what the phone shows, and approve with Face ID.
5. Try it: see below.
## What to choose
![Step 1 of 2 on Passli's page, with the four choices, Cancel and Continue. Nothing yet is chosen.](connect-ai.webp =620x802)
- "Nothing yet": the AI asks you for each thing when it needs it. This is chosen already, and a good start.
- "All access, read only": it can look up everything in Passli, also which sites you use, without changing anything there. We recommend this one if you want to be asked less.
- "All access, no restrictions": it can do everything the connection offers. It also sees which sites you use.
- "Let me choose": you tick what it may do, and with which data.
For all but the first, "Access Level" says up to which [level](levels) it does that without asking. Level 2 is chosen already. At Level 3 it never asks for what you allowed. "This connection ends" sets an end. You can change all of it later on [Authorizations](authorizations).
## Try it
Turn Passli on in the chat and ask. Some AIs offer these to click.
- How many passwords do I have?
- How many passkeys do I have?
- What was the last site where I used Passli?
With "Nothing yet" your phone asks once for each. Allowing the list of passwords also lets this chat read those at Level 1.
With "All access" it doesn't ask for the third. A filled-in password doesn't prove that you logged in.
## Can it read my passwords?
Only if you allow it. With "Nothing yet" your phone asks first. With "All access, read only" at Level 2 it can read the passwords and secrets at Level 1 and 2 without asking. For those at Level 3 your phone asks. To keep one from every AI without a question, set it to [Level 3](change-levels) and don't give the AI Level 3.
## Good to know
- What Passli answers goes to the company that runs your AI.
- An AI never sees an API key, a private key or your Recovery PIN.
## What can go wrong
- You chose something wrong: press "Back" under the code. What you chose is still there, and the code of an earlier choice stops working when you change it.
- "The time is over." or "Your phone did not approve this in time. Nothing was approved.": press "Get a new QR code" and scan again.
- "This page is over. Connect again from your AI app.": start again in your AI.
- The AI doesn't use Passli: turn the connector on in that chat.` },
  { id: "chatgpt", title: "Passli in ChatGPT", answers: "Add it, and use it in a chat.", page: "Connect your AI", ai: "You are connected already. Adding Passli to ChatGPT is done by the user, in ChatGPT.", text: `Add Passli on chatgpt.com in a browser. OpenAI says that Business, Enterprise and Edu can do this. It doesn't say so of Free, Go, Plus and Pro: if you don't see "Add custom MCP server", your plan may not have it.
1. Open chatgpt.com/plugins, press the plus button and choose "Add custom MCP server".
2. Name it Passli and paste this as the server URL: https://mcp.passli.app/mcp. For authentication choose OAuth, if it asks.
3. Tick "I understand and want to continue" and press "Create as a plugin". Then install the plugin and connect it.
4. Passli's page opens. The rest is the same for every AI: see [Connect your AI](connect-ai).
![The page Connect your AI with ChatGPT chosen: the steps to add Passli there.](connect-chatgpt.webp =760x521)
## In a chat
Start a new chat on chatgpt.com, type @ and choose Passli. If ChatGPT stops using it, choose it again in your next message.
## Special in ChatGPT
- **It asks too.** Before it changes something, ChatGPT asks in the chat. That is its own question. Passli's comes on your phone.
- **In a browser only.** OpenAI doesn't offer connectors of your own in its phone app.
- **You may be named as the developer,** because you added it.
- **At a company,** an admin may have to allow it first.
- **Something new in Passli is missing?** Open Passli in ChatGPT's settings and refresh it.` },
  { id: "claude", title: "Passli in Claude", answers: "Add it on claude.ai, and use it in Claude Code.", page: "Connect your AI", ai: "You are connected already. Adding Passli to Claude is done by the user, in Claude.", text: `Every plan can add Passli. The Free plan can have one connector of your own. On Team and Enterprise an owner adds Passli first, under Organization settings, Connectors; you then start at step 3.
1. On passli.app open Connect your AI, choose Claude and press "Open Claude". The name and address are filled in.
2. In Claude press "Continue", leave the options as they are, and press "Add".
3. Press "Connect". Passli's page opens. The rest is the same for every AI: see [Connect your AI](connect-ai).
![The page Connect your AI with Claude chosen: its steps and the address to copy.](connect-your-ai.webp =760x873)
## In a chat
Press +, then Connectors, and turn Passli on. Add it once, on claude.ai or in the desktop app. Then it is in the phone app too.
## Claude Code
Are you logged in there with the same Claude account? Then Passli is there already: type /mcp to see it. Otherwise add it:
1. In a terminal: claude mcp add --transport http --scope user passli https://mcp.passli.app/mcp
2. In Claude Code type /mcp, choose passli and sign in. Passli's page opens.
Claude Code can then work with your [API keys](ai-api-key) without seeing them. No key has to be in a file of your project.
## Special in Claude
- **It asks too.** Claude has its own question before it uses a connector. If you always allow that, your phone still asks for what you didn't allow in Passli.
- **Something new in Passli is missing?** Remove Passli in Claude and connect it again. Then start a new chat.` },
  { id: "grok", title: "Passli in Grok", answers: "Let Grok Bot sign in to websites.", page: "Connect your AI", ai: "For your own browser, read ai-set-up and then ai-browser.", text: `Do you use Grok in a chat? Then [connect it](connect-ai). The steps below are for Grok Bot.
Grok Bot has a computer of its own, with Chrome. Passli works in that browser, also with passkeys: Grok Bot has signed in to Amazon with one by itself.
1. Tell Grok Bot: “${askYourAi}”.
2. It sends you a QR code. Scan it with Passli and approve with Face ID.
3. Ask it for something at a website where you have a login in Passli.
![The sentence to tell an AI with its own browser, on the page Connect your AI. The button that copies it is framed.](connect-grok.webp =760x197)
More about it: [Let your AI set up Passli](ai-set-up) and [Let an AI sign in to websites](ai-browser).
## Special in Grok Bot
- **Its computer sleeps** when it isn't used. Wake it in the Grok app before you scan.
- **All your Bots share it.** Each of them can use Passli in that browser.
- **It hands a passkey to you?** Tell it: click the passkey button yourself, and then Approve in Passli's window.
- **A window named Security key request comes up?** That is Grok's, not Passli's. Close it.
- **Passli is gone after an update or reset of its computer?** Tell it the sentence of step 1 again.
- **1Password is connected there too?** Grok may use it first. Disconnect it if you want Passli alone.
## Questions, API keys and codes
For these, connect Grok or Grok Bot as well: [Connect your AI](connect-ai). Choose yours on that page, because their steps differ.` },
  ...ownComputer,
  ...pagesThatWait,
  { id: "ai-set-up", title: "Let your AI set up Passli", answers: "Tell an AI with its own browser, such as Grok Bot, to install Passli there.", page: "Connect your AI", ai: setUpSteps, text: `Some AIs have a browser of their own, such as [Grok Bot](grok). Such an AI can set Passli up there by itself.
1. Tell it: “${askYourAi}”.
2. It sends you a picture of a QR code. Scan it with Passli and approve with Face ID. Are you reading the chat on that phone? Tap the link instead.
3. That one approval covers its browser and the Passli extension there. If your phone asks once more, for the extension, approve that too.
4. The AI tells you when it is ready, and at which level its browser works.
Approve only a code that you asked for. The code works for 5 minutes. If it runs out, ask for a new one.
What it can do then, and how to limit it: [Let an AI sign in to websites](ai-browser).
If the computer of the AI sleeps, wake it in the AI's own app first.
## By hand
1. In the browser that the AI controls, install the Passli extension and open passli.app.
2. Click "Log in with your mobile app", and scan the QR code with your phone.
3. Approve with Face ID. That sets up the extension too. If Home still shows the box "Set up Passli in this browser", press "Set up": your phone then asks once more.` },
  { id: "ai-browser", title: "Let an AI sign in to websites", answers: "What an AI with Passli in its browser can do, and how to limit it.", page: "Authorizations", ai: signInSteps, text: `First Passli has to be in the browser that the AI controls: see [Let your AI set up Passli](ai-set-up). An AI that only chats can't do this.
Then ask the AI for something at a website. It clicks the site's passkey button, or "Fill with Passli", and "Approve" in Passli's window. Above Level 1, your phone or security key is asked. See [Will Passli ask me?](will-passli-ask)
It must stay logged in to passli.app there. Its tab can be closed. If it is logged out, the AI sends you a new QR code.
## Limit it
This browser may do what your own browsers may. We recommend to limit it: on Authorizations press the pencil beside the browser.
![The form for a browser: what it may do, its level, and who uses it.](browser-limit.webp =860x502)
It counts as a person's browser until you mark it as an AI's: see [You or an AI](person-or-ai).
## What can go wrong
If a site shows a passkey error and Passli's window never opened, look first whether passli.app is logged in there. Then open the site in a new tab.` },
  { id: "ai-api-key", title: "Let an AI use an API key", answers: "Example with GitHub: the AI works with your key and never sees it.", page: "API keys", ai: "Use a key with passli_request: Passli adds it and you never see it. List the names with passli_list (api-keys). For more than one chat, ask with passli_ask for a permanent one.", text: `Some services, such as GitHub, give you a key for programs. Save it in Passli, and your AI can use it without seeing it. This is not about SSH keys for GitHub: for those see [Set up SSH cloud agent](ssh-setup).
## Once: save the key
1. At GitHub, make a token. Give it only the rights you need: Passli can't limit what a key may do there.
2. In Passli open API keys and press "Add". Choose GitHub, and paste the token.
3. Leave "Only on mobile app" off. When it is on, no AI can use the key.
4. Press "Save".
![The form Add keys, with the list to choose the service from.](api-key-form.webp =760x420)
Press its three dots and "Test" to see whether GitHub accepts it.
## Then: ask your AI
1. [Connect your AI](connect-ai) if you haven't.
2. Tell it, for example: Use my GitHub key in Passli to list my open pull requests.
3. Your phone asks whether this chat may use the key. Approve with Face ID.
The chat can then use the key again without asking, until the chat ends.
## For longer than one chat
Open Authorizations, press the three dots in the line with the key, then "Make permanent". It then counts for all your connected AIs, also later ones, until you end it.
## End it
Tell the AI to end the chat, or press the trash can in its line on Authorizations. To stop the key itself, delete it at GitHub.
## A service that isn't in the list
Choose "Custom..." and add a pair named URL with the service's address. Passli sends the key only there.` },
  { id: "ai-crypto", title: "Let an AI send and swap crypto", answers: "Turn it on for one AI, with limits per day and in total.", page: "Authorizations", ai: "Use passli_crypto. status says whether it is on and what is left. If it is off, only the user can turn it on: tell them these steps. trading_key takes the exact eth_signTypedData_v4 request of the trading program, with requestedAddress and connectedAccount, and nothing else is signed; collect takes the payment authorization that the website gave. Both ask the phone unless status says alsoUnvalued: true. Then the phone still asks at a limit of $0, above the level of the AI and, for collect, above the limits.", text: `Crypto is off for every AI until you turn it on, also for one with All access.
## Turn it on
1. Open Authorizations on the website and find "Crypto by AIs".
2. Press the switch beside the AI. It shows on once you have approved.
3. Enter a limit per day and a limit in total, in dollars. Or tick "No limit".
4. Press "Turn on" and approve on your phone.
![The section Crypto by AIs with the form for Claude: a limit per day, a limit in total and the level. The button Turn on is framed.](ai-crypto.webp =860x859)
## What it does then
Within the limits it sends and swaps without asking you. Above them your phone asks, and says why. A payment that you approve on your phone does not use up the limits. With a limit of $0 your phone asks for every payment.
All chats of the AI share its limits, and so do agents that it makes. A day is any 24 hours. The limit in total never starts again by itself: raise it to give more. A swap counts for all that is sold, plus 2%.
Choose "Only these" under Recipients to list who it may pay without asking. Your phone asks for everyone else. If someone on the list changes their address, it asks again. Swaps and keys to trade with are not affected.
What Passli can't put a dollar value on asks your phone, unless you tick "Also pay what Passli can't put a dollar value on". Your limits can't count these payments. They include a key that lets a program trade for you: it goes on after you turn the switch off, until you remove it at the exchange. A payment that a website may already collect isn't called back either.
## Stop it
Turn the switch off. It works at once, and nothing asks. What was already sent can't be called back.
## Good to know
Whoever controls the AI can spend what is left of its limits. An AI can be fooled by a website or a message, so give it no more than you can afford to lose. It never gets a private key.` },
  { id: "authorizations", title: "Limit what an AI or browser may do", answers: "See, limit, change or end what an AI, a browser or a phone may do.", page: "Authorizations", ai: "See, change, disable, enable or end what AI apps and chats may do (passli_account, topic authorizations). One for chosen items can be disabled, enabled or ended, not changed. More than now, the phone decides. For this chat: passli_ask asks for more, passli_chat_end ends it.", text: `The page Authorizations shows what each browser, extension, phone and AI of yours may do.
- An AI can do nothing that is not listed here.
- A browser, extension or phone can do everything until you limit it.
Allowing more needs your approval on the phone. Allowing less works at once.
## Change what an AI may do
This replaces what you chose when you connected it.
1. Press the pencil in its line.
2. Choose "Read only", "Ask me for the important things" or "Act as me". "Details" has the exact list and the level.
3. Set "Until" if it should end by itself. Press "Save".
![The page Authorizations with two browsers, a phone and two AIs. Below them is Crypto by AIs. The pencil of the AI is framed.](authorizations.webp =860x1127)
![The form for the AI: what it may do, until when, and when it ends if unused.](authorization-edit.webp =860x489)
The trash can revokes it: that ends it. The three dots have the rest: "Disable" stops it for now, "Enable" turns it on again and "Renew" gives it more time.
## For one chat, or for good
What you approved in a chat is "Ephemeral": it ends with that chat. "Permanent" counts for all your connected AIs, also later ones, until you end it. These are behind the three dots of its line:
- "Make permanent" needs Face ID.
- "End with its chat" makes a permanent one end with its chat.
- "Keep out of all AIs" stops one AI from using the permanent ones.
- "End agent" ends an AI and everything it may do.
## Limit a browser or phone
1. Press the pencil in its line.
2. Choose "Everything", "Fill passwords only", "Read only" or "Only what I choose".
3. For a browser, choose its level: up to there it doesn't ask for passwords and passkeys. See [Will Passli ask me?](will-passli-ask). "Used by" says who uses it: see [You or an AI](person-or-ai).
4. Press "Save".
![The form for a browser: what it may do, its level, and who uses it.](browser-limit.webp =860x502)
A limit is a good idea for a shared computer, and for a browser that an AI controls.` },
  { id: "person-or-ai", title: "Is it you or an AI that uses a browser?", answers: "What counts as an AI at sites, and how to mark a browser that an AI uses.", page: "Authorizations", ai: "You always count as an AI. You cannot mark a browser: tell the user the steps. Whether to do it is their choice.", text: `Some sites want to know whether a person or an AI signed something, or want a person to approve it. Passli goes by how something was paired.
- An AI that you connected with [Connect your AI](connect-ai) is always an AI. You can't change that.
- A browser that logged in with the QR code is a person's, and so is its Passli extension. That is so even if an AI controls it, until you mark it.
Without the mark, a site can't tell that an AI drives that browser. Passli doesn't notice it by itself.
## Mark a browser as used by an AI
1. Open Authorizations.
2. Press the pencil beside the browser.
3. Under "Used by" choose "An AI".
4. Press "Save".
![The form for a browser on Authorizations: under "Used by", the choice "An AI" is framed.](used-by-ai.webp =860x304)
It applies at once, also to the extension in that browser. Your phone doesn't ask.
The browser's row on Authorizations then says "Used by an AI". There, and on Paired devices and apps, you find it with the button "AI browsers".
## Change it back
Do the same steps and choose "A person". Your phone asks for Face ID, so an AI can't take the mark off itself.
## What the mark changes
Mostly what happens when a site asks you to sign something, such as a withdrawal. [When Passli asks for passwords and passkeys](will-passli-ask) stays the same, with one change for passkeys: where Passli would ask for your security key, it asks your phone.
When the site wants a person to approve, its request has a [level](levels):
- **Level 1, not marked:** a click on "Approve" in Passli's window is enough. An AI that controls the browser could make that click.
- **Level 2, not marked:** you touch your security key, or approve with Face ID on your phone.
- **Level 3, not marked:** you approve with Face ID on your phone.
- **Marked, at every level:** you approve with Face ID on your phone. A click or a security key is not enough.
If the site names no lower level, such a request is Level 3. If the "Authorization level" of your passkey is higher, that one counts. The same goes for the level of your personal signature, which starts at Level 3. The level that you gave the browser [doesn't matter here](will-passli-ask).
When the site doesn't ask for a person, the level decides as usual. If it asks who signed, a marked browser counts as an AI. With a split passkey, as new ones are, your phone then asks at every level. Otherwise the site hears that it was an AI, unless you approved on your phone.
For a connected AI it is as for a marked browser: when a site wants a person, your phone always asks.
## Is it worth it?
You don't have to mark anything. You can sign in to sites without it.
It is worth it if an AI works in that browser by itself, and you want to approve yourself whenever a site wants a person. It is also the honest answer to a site that asks who signed.
Leave it off if you use the browser yourself, and the AI only now and then.` },
  { id: "disconnect-ai", title: "Disconnect an AI", answers: "Take an AI off your account.", page: "Paired devices and apps", ai: "Disconnect this AI app when the user asks (passli_disconnect).", text: `1. Open Paired devices and apps and press the trash can beside the AI.
2. If it had asked for permanent authorizations, Passli asks whether to end them too. If you keep them, your other AIs can still use them.
3. Remove Passli in the AI's own settings as well.
![The page Paired devices and apps. The trash can beside Claude is framed.](disconnect-ai.webp =760x358)
To stop it only for a while, use "Disable" on [Authorizations](authorizations).` }
] };
export {
  all as default
};
