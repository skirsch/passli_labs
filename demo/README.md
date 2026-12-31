# Northstar: complete site integration demo

Version: 31
Updated: 2026-11-11

> **Native cutover:** real-mode startup now requires the public identity configuration and RP cookie-key paths described in [native Northstar](../docs/native_northstar.md). The native account page replaces the Direct login/unlink flow below. The older flow documentation describes the walkthrough and legacy test fixtures.

Northstar is a fictional site with an actual server-side account/linking model.
The default service mode uses real Passli Direct authentication. Registration requests name, phone and email with Passli consent and authorized device delivery. Login and linking request no profile data. It uses a site-specific public subject and verifies the signed assertion
and current provider authorization before a Passli session can access projects.

**[Real demo](https://demo.passli.app)** ·
**[Guided walkthrough](https://demo.passli.app/walkthrough/)** ·
**[Integration guide](../docs/Passli_site_integration_spec.md)**

The walkthrough is a separate simulated backend with its own cookie and database.
It lets users and implementation assistants inspect every account/approval state
without installing Passli. Simulation controls cannot authenticate the real demo.

## Run locally

Node.js 24.16 or later is required. Production has no npm dependencies; install
the pinned development packages to run QR decoding tests or rebuild the encoder.

```sh
cd demo
npm ci
npm test
DEMO_MODE=walkthrough npm start
```

In PowerShell use `$env:DEMO_MODE='walkthrough'; npm start`.
Open http://127.0.0.1:18766. Walkthrough mode uses simulated approvals and is
clearly labeled. It never contacts a real Passli account. Its installation toggle,
identity selection and provider-failure controls do not exist in real mode.

For real mode, deploy at the registered origin with:

```text
DEMO_MODE=real
DEMO_ORIGIN=https://demo.passli.app
DEMO_DATABASE=/data/demo.sqlite
HOST=0.0.0.0
PORT=18766
```

The real client ID is `demo`; its only callback is
`https://demo.passli.app/auth/passli/callback`. A different deployment requires
its own provider registration and configuration. Real mode is the process default;
do not silently fall back to simulated approval if a provider call fails.

By default, real-mode startup also serves the separate walkthrough on `PORT + 1`.
Route `/walkthrough/` to that listener, stripping the prefix; its browser API calls
retain the `/walkthrough` prefix and use a separate HttpOnly cookie. Set
`DEMO_WALKTHROUGH=0` to disable that optional listener.

## Try the journeys

Start with a passkey: Create an account with a passkey, sign out, then Sign in with a
passkey. In an account made with the demo password, use Add a passkey. The journeys
below use the older Continue with Passli, which is retired and does not work in
browsers paired with Passli recently.

1. **Link an existing account:** Continue with Passli → complete real Passli
   authentication → Link to my existing account → sign in to the fictional
   Northstar account → enter any email address with password `demo`, confirm the named target and complete → fresh Passli approval.
2. **Register:** unbound Passli login → Create new account → explicit creation →
   fresh approval → Jordan's separate account. No full account exists before
   registration and binding complete.
3. **Returning login:** sign out of Northstar, then Continue with Passli. An
   identity with one linked account opens it directly, including from another
   browser after real proof. Multiple linked accounts appear in Choose your
   account; select one to access its own projects and saved notes.
4. **Link from settings:** ordinary fictional Northstar login → Settings →
   Link Passli → fresh Passli proof → linked. The settings button starts the
   transaction immediately, without another site confirmation screen. After linking,
   that single button becomes Unlink Passli. Settings never shows both actions.
   The same identity can still link to additional authenticated Northstar accounts.
5. **Unlink:** Settings → Unlink Passli → immediately open Passli for fresh
   Passli unlink signature at LoA 4 or higher. No old site password is requested.
   Projects remain; Passli-established sessions end. A
   later unbound Passli login returns to the chooser.
6. **Suspension:** change your real Passli session state under its supported
   policy, then return to Northstar. Protected APIs must deny access while
   suspended. Same-association revalidation can resume within the original
   deadline; termination, revocation or provider failure ends the site session.
   Walkthrough mode offers separate controls to explore these states locally.

## Code map

| File | Responsibility |
| --- | --- |
| `public/app.js`, `public/style.css` | Compact site UI, account screens and always-visible Passli sign-in |
| `server.mjs` | HTTP, origin/CSRF checks, cookie rotation, SQLite persistence, real callbacks and unique global bindings |
| `model.mjs` | Explicit setup/link/register/unlink/session state transitions |
| `pii.mjs` | Origin-bound disclosure validation, exact approved fields and delivery-token checks |
| `passli.mjs` | S256 PKCE, signed assertion verification and live provider authorization; single-use verified TLS requests |
| `edge-worker.mjs` | Demo-only edge forwarding to a configured HTTPS origin; with the secret `EDGE_KEY` it also says who visits |
| `test/` | HTTP journeys, denial cases, concurrency, persistence and protocol checks |

## Reference boundaries

Passli authentication is real in the hosted real mode. **Northstar's own accounts,
passwords and projects are fictional.** The filled-in `demo` is deliberately
public and proves control only within this demo's isolated fictional account
space. Replace that local-login fixture with your site's real authentication/MFA;
never reuse it to protect customer data. No actual Passli passwords, recovery
material or private keys are requested by Northstar. Registration receives only the name, phone and email approved in Passli; the walkthrough uses a fictional shared profile.

Bindings are stored on the server until the account expires, unique by verified subject for this fixed
issuer/client, and resolved only after proof verification. Each initial visitor
gets an isolated fictional workspace; a returning real identity resolves its
existing workspace. Authentication rotates the opaque cookie and ends that
workspace's prior browser session. This demo has one active site session per
workspace; production sites should use their normal per-device session store.

Unlink requires a fresh first-class Passli `unlink` request, a site-identity user
signature and a verified provider assurance attestation at LoA 4 or higher. The
site verifies operation, origin, account, exact binding, subject, nonce and expiry
before atomic removal. Ordinary login tokens and old site credentials cannot
authorize unlink. Cancellation/failure retains the link; dependent site sessions
end only after verified unlink. See `unlink.mjs` and the compatibility reference.

Continue with Passli is always visible, including without a browser extension.
A phone-app user explicitly starts the same-tab Direct flow; normal provider
verification and account setup/linking still apply. No extension discovery or
stored installation flag controls the real login button, and merely rendering
it never starts authentication. The installation control is a walkthrough-only
simulation and is hidden in real mode.

The Direct profile is provider-token compatibility authentication. It is not
the unfinished protected threshold-login target. Real browser/phone acceptance
and synthetic HTTP verification are reported separately in release evidence.

## Temporary demo accounts

Enter any email address with password `demo` to represent an existing site account.
The address is normalized and displayed at named linking confirmation; no mailbox
is verified and no email is sent. This public credential is a demo fixture only.

Each account and its local Passli binding is forgotten 30 minutes after account
creation. Activity and repeated logins never extend that deadline. Expiry denies
protected access immediately and a background sweep removes stored account data
and bindings within 15 seconds, even without browser activity. Existing records
use their original workspace creation time when migrating to this policy. A later
Passli login starts unbound setup again. Other accounts retain their own fixed
deadlines. The real Passli account and provider-side history are unaffected.

Registration uses `request_pii=true`. The backend verifies the signed assertion, completes the provider grant and stages the origin-bound `piiRelease` for at most its original 120-second lifetime. `/api/pii-challenge` exposes only the public challenge; `/api/pii-release` verifies the delivery token, approved fields and live provider authorization before atomic account creation and binding. CORS allows only Passli web origins. Cancellation and expiry discard the pending release. Email is profile data, never proof of an existing account or permission to merge.

## Delete an account

Settings includes **Delete my Account**. An unlinked account goes to a final
explicit deletion confirmation. A linked account first approves unlinking in
Passli at LoA 4 or higher, then returns to confirm deletion. The account remains
until that final click. After a Passli session ends on unlink, a restricted,
one-use confirmation capability lasts at most 60 seconds and grants no project
access. Cancelling this last step keeps the account, now unlinked. Deletion
removes the selected account and shared PII, clears its bindings and session,
and rotates the cookie/CSRF token. Other demo accounts and the real Passli
account remain. A later Passli login starts unbound setup.

## Account notes and returning-login context

The home page includes Notes with a Save note button (up to 2,000 characters).
Notes are saved on the server with the authenticated Northstar account, rather
than with a browser or login session. Signing out and returning by ordinary login
or the same linked Passli identity restores that account's note, including from
another browser. Different accounts keep separate notes. A save is bound to the
current account/session and rejects a stale account ID; notes are returned only
with current authorization. They are rendered as text, never HTML.

The note is removed with account deletion or the fixed expiry 30 minutes after
account creation. Saving, activity and repeated logins never extend this deadline.
Idle cleanup uses the existing 15-second sweep. Unsaved edits stay in page memory
through focus refreshes for the same account, and are cleared on logout/account
switch. The field does not use browser local storage.


## Returning from cancellation

A Passli error/cancel callback redirects to the site UI, including after the
approval transaction expires or cleanup has removed it. A matching current
transaction returns to account settings with the Passli link unchanged. A stale,
replayed or different-browser return cannot cancel a newer transaction, redeem
a code, unlink, or restore authorization. Authentication proof deadlines and the
30-minute account lifetime still apply; cancellation navigation does not extend
either deadline. Cancellation is not rendered as a raw JSON authentication error.


## Expired approval and callback

If approval arrives after the original deadline, show "Your request timed out.
Please try again." The provider hides the expired form and offers Return to site.
Expired callbacks navigate to the site with a readable message instead of raw
JSON. Do not redeem a code, mutate a link, restore a session or consume a newer
request for a stale/foreign callback. Expiry and returning after a timeout are
not an explicit Cancel. Keep the original request/account deadlines unchanged.

## Disabled devices and suspension

Visible Passli sessions poll authorization, and the server rechecks the provider before protected actions. Missing association or unavailable authorization denies access. Suspension clears protected content while retaining the bounded account linkage.

For a disabled device, open the Passli mobile app and tap **Disabled devices**. Review the list, select the devices to restore, and press **Re-enable selected**. Browser recovery does not send repeated approval pushes. The provider must verify this explicit phone operation at the required assurance before the original eligible site session can resume. Recovery never extends the original 30-minute account deadline.

See the [deployment acceptance checklist](../docs/disabled_devices_deployment_test_suite.md). The published reference is demo0.1.15 with API592/mobile726 or later compatible releases; physical-phone acceptance is separate from automated checks.


## Card checkout (local candidate)

Open **Cart**, use the compact **+** and **−** buttons on the left below Quantity
to add or remove $50 items, then choose **Checkout with Passli**.
The pending same-tab correction navigates to a Passli-served review of the exact
USD total/maximum and saved name, CreditCard and Address records. A password-based
merchant customer first links Passli explicitly from the cart. The link button
reads "Link your Passli account for faster checkout"; approval, cancellation or
expiry returns to the same cart. Linked accounts see Checkout with Passli.
Checkout authorization preserves the merchant account/session and must use one
of its currently linked Passli identities. It shares a masked
card reference and the displayed shipping address, then Northstar shows a separate
**Purchase** confirmation. No card is charged; a real processor integration is
outside this demonstration. These checkout changes require the corresponding
Passli API and web candidate. The same-tab/name correction is not yet deployed.

Passli applies its device payment policy to cumulative authorized amounts. An
approved amount counts even if the final Purchase is abandoned. A successful
over-limit approval resets the existing allowance. The walkthrough uses fictional
My AMEX / My home records and a simulated $100 allowance with LoA 2 within the
allowance and LoA 4 over it. The page reports cumulative completed purchases and
the verified required/achieved LoA separately.

`checkout.mjs` owns prices, cart revisions, final consumption and independent
verification of the pairwise user signature and Passli attestation. No PAN or CVV
is sent to or stored by the demo. Cart/order data expires with the account.


The selected name and address are delivered directly from the authorized device to
`/api/checkout-release`; Passli signs a versioned SHA-256 commitment and masked
card reference. The site checks the exact signed commitment, live provider
session, current cart and fixed expiry before accepting it. Plaintext name/address,
PAN and CVV do not enter Passli signing requests. A retry finishes the same
approved order without an additional signature/spending reservation. Continue
checkout on Cart resumes a pending approval or approved purchase review.

New orders use checkout version 3. The versioned address commitment includes the
selected Person record ID, full recipient name, Email record ID/value and Phone
record ID/value. Missing or changed shipping/contact values reject delivery.
Passli labels each slot and preselects its scoped saved default before explicit
approval. The Demo shows the approved email and phone at final Purchase.
Pending version 1/2 orders retain their original compatibility and expiry.
Checkout-specific provider authority never creates a merchant identity link.


## Release status

Demo022 is deployed with the single Link/Unlink action; see `docs/releases/demo022_single_link_button.md`. The full checkout candidate is Demo023, paired with API609/app753, and remains subject to exact production approval. Record and source checkpoints do not imply deployment.

## Demo home (0.1.26)

The origin root selects a demo. Hotel and airline check-in have sites of their own (`/hotel/` and
`/airlines/` lead there), TV login is at `/tv/`,
Northstar at `/northstar/`, Schwab mutual authentication is `/schwab/`,
and Wells Fargo-inspired Bank Wire is `/wire/`. Each has Passli Demo Home navigation.

Run `node --test demo/test/*.test.mjs` from the repository root.

## Check-in and TV login by QR code

The check-in signs and `/tv/` (TV Demo) use one kind of request: the phone's camera opens a QR
code in Passli, and the request lists what is asked for. `createScanDesk` in
`native-runtime/packages/scan-request-company.mjs` does the ticket, the encryption and the check of
the signature, as it would for any website.

- **Check-in** (`check-in.mjs`): Quillmere Hotel at `demo-hotel.passli.app` and Demo Airlines at
  `demo-airlines.passli.app`. The code is the same for both; a company is only data. Each has its own
  host name, so each has its own passkeys and passwords, as real companies do.
  - The page is a sign. Its QR code is `https://passli.app/s#<host>`: it never changes, holds nothing
    about a guest, and could be printed. `/.well-known/passli-sign.json` names the company, the
    sentence and the page for everybody else; https://passli.app/make-a-sign makes the code from it.
  - Each scan makes its own request at `/.well-known/passli-request`. With a passkey for this site the
    guest approves once. The company gets the information and a signature over this request and exactly
    this information, finds the reservation by the passkey's account, and the phone opens
    `/checked-in/` with a code that works once and for five minutes.
  - With a saved user name and password for this site, the same approval sends them first. The site
    checks them, with one try for each scan, and only then takes the new passkey with the information.
  - Everybody else comes to the ordinary page, `/check-in/`.
  - Beside the sign: "Save a demo login" (a made-up user name and a random password; the site takes no
    others), "Create a passkey" and "Delete the passkey".
  - On the internet, `edge-worker.mjs` sends each host name to `/at/<company>/` here. On a computer
    open `http://demo-hotel.localhost:<port>/`.
- The TV and bank demos (`scan.mjs`) read Passli's public time-stamp keys from `https://api.passli.app/api/official-key`.
- The other QR codes have the form `passli:s/...`, which opens the app on every phone that has it.
- **TV:** the page has its own small account, for the browser that shows it: "Create a passkey"
  makes it with an ordinary WebAuthn registration, "Delete the passkey" deletes it and tells
  the password manager with `PublicKeyCredential.signalUnknownCredential`, where the browser has
  that. A scan logs in with that passkey and never makes one. `/tv/login/` is for a phone that
  can't log in inside the app.
- `DEMO_ADDRESS_HEADER` names the header in which the web server in front gives the visitor's
  address, for example `X-Real-IP`. Set it only if that server always overwrites the header.
  Without it, networks are unknown, and a TV login never shows "This TV is not on your network."
  Behind a CDN the header must carry the visitor's address, not the CDN's: otherwise strangers
  count as one network, or one home as two. On demo.passli.app, `edge-worker.mjs` sends the address
  in `X-Passli-Visitor` with the secret `EDGE_KEY` in `X-Passli-Edge-Key`. The web server gives the
  demo `X-Real-IP` only if that key is right, and otherwise removes the header, so networks are
  unknown. Never put the key in this repository.
  Check it after setting it, from the `demo` folder:
  1. In the web server's settings, see that it always overwrites the header for the demo.
  2. Same network: `node scripts/check-networks.mjs https://demo.passli.app` says `same`.
     `unknown` means that the header isn't set or isn't named right, or that this computer
     changed between IPv4 and IPv6 during the check: then run it again.
  3. Two networks: `node scripts/check-networks.mjs https://demo.passli.app --tv` prints a
     command. Run it within a minute on a computer elsewhere. It says `different`. If it says
     `unknown`, one of them has an IPv6 address and the other an IPv4 one: those can't be
     compared, so try another computer.
  4. A visitor's own header counts for nothing: step 2 with `--forge X-Real-IP`, or the name of
     your header, still says `same`.
  5. With an iPhone: scan `/tv/` once on the same Wi-Fi, where no line about the network shows,
     and once with the phone's Wi-Fi off: "This TV is not on your network."

  A phone with a VPN or iCloud Private Relay is on another network by its address, also at home.
- Everything is only in memory and deleted after 30 minutes at most.
- On a local address a phone can't answer. The tests play the phone.

The older TV login with Sign in with Passli and remembered TVs is gone. The rows in its
tables (`demo_tvs`, `demo_tv_phones`, `demo_tv_requests`) still end at their own time.

## Schwab and Bank Wire by request

Both use the same request as the TV, in `scan.mjs`. There is no login and no account.

- **Schwab:** the customer scans the code on the page. The phone shows the web address that Passli
  checked and a two-digit code, and the agent must say the same code: that is how the bank proves
  itself. One Face ID signs a text with that code: that is how the customer does. A new scan has a new
  code. The code helps against a mix-up; a scammer who is on both calls could pass it on. The demo
  places no call.
- **Wire:** $1,000 to OpenAI with fictional numbers, or another amount. A scan is always signed at
  Level 3, with Face ID. In a browser with the Passli extension there is also a button: it sends an
  AuthZ 2.0 request with `"signer": "personal"`, at Level 1 below $1,000 and Level 3 from there. The
  user's own settings may ask for more. `checkPersonalSignature` checks the answer on the server, for
  the exact request, once, within five minutes. A new amount ends the old request.
- A real bank compares the key of the signature with the one that the customer registered. The demos
  only show it.
- No money moves. Everything is only in memory and deleted after 30 minutes at most.

The older version with Sign in with Passli is gone. The rows in its table (`demo_suite`) still end at
their own time, within 30 minutes.
