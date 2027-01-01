// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "crypto", title: "Crypto", about: "Send, receive and swap.", pages: [
  { id: "transfer", title: "Transfer", answers: "Send, receive, deposit or withdraw crypto.", page: "Transfer", ai: "See the balances, addresses and history (passli_account, topic crypto). To send, use passli_crypto: it works once the user turned crypto on for you.", text: `On the website. A payment can't be undone, so check the name and amount.
## Send
1. Open Transfer and choose "Send".
2. Enter the "Passli ID of receiver", or choose a saved address under "Address book".
3. Choose the asset, the amount and a purpose.
4. Press "Send" and approve.
![The page Transfer with "Send" chosen: the receiver, the assets with their balances, the amount and the purpose.](transfer.webp =760x868)
A brand-new address costs 1 USDC once. Passli asks before.
## Receive
Choose "Receive". Give the sender your Passli ID, or copy an address.
## Deposit
USDC only, over HyperEVM, at least 2 USDC.
1. Choose "Deposit" and send USDC on HyperEVM to the address shown. Another network or asset can be lost.
2. Press "Check for USDC deposit on HyperEVM".
3. Check the fees and press "Transfer USDC to HyperCore for use with Passli".
Each deposit costs 0.05 USDC. Your first one can cost 1 USDC more, so of 2 USDC less than 1 may arrive.
## Withdraw
USDC only, to a HyperEVM address. Choose "Withdraw", enter the address and amount, press "Review withdrawal", check the fees and press "Confirm withdrawal".
## Let an AI do it
See [Let an AI send and swap crypto](ai-crypto).
## See what you have
"Assets and history". Tick an asset to see its history.
## Your choice: when to approve
Payments need Level 3 unless you change it. We recommend to keep that. [Security preferences](security-preferences) also has a limit for each day.` },
  { id: "swap", title: "Swap", answers: "Exchange one crypto asset for another.", page: "Swap", text: `On the website.
1. Open Swap and choose what you give.
2. Enter the amount, or press "All".
3. Choose what you want, press "Swap" and approve.
![The page Swap: what you give, the amount, and what you want for it.](swap.webp =760x610)
Passli sells to USDC and then buys. The minimum is $10. The price can move by up to 1% in each of the two steps, and there are fees. If the second step fails, you keep USDC.` },
  { id: "trade", title: "Trade", answers: "Whether trading works yet.", page: "Trade", text: `Not available yet.` },
  { id: "dapps", title: "Manage dApp connections", answers: "Connect or disconnect a crypto app.", page: "Manage dApp connections", text: `A dApp is a website that works with your crypto wallet.
## Connect
1. Open the dApp in Chrome with the [Passli extension](extension). Keep a tab with passli.app open and logged in.
2. In its list of wallets choose Passli, and approve. Connect only to a dApp you trust.
![The page Manage dApp connections with one connected site and "Delete" beside it.](dapps.webp =960x310)
## Disconnect
Open Manage dApp connections and press "Delete" in its row.` },
  { id: "link-wallet", title: "Link crypto wallet", answers: "Use another wallet to sign for crypto apps.", page: "Link crypto wallet", text: `On the website. A wallet you have elsewhere can then sign what a dApp asks.
1. Open Link crypto wallet.
2. Choose the wallet under "Available wallets". With WalletConnect, scan the code with the wallet's app.
3. Press "Test" to see that it works.
"Disconnect" ends it. Look in the wallet's app too: it may still list Passli.` }
] };
export {
  all as default
};
