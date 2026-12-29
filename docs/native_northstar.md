## Three-key update (2026-11-11)

Northstar now registers user, cloud and independent keys. Normal login requires
user + cloud; linking/unlinking and key replacement require all three. The
independent signer is a software prototype. Demo two-key links are retired at
cutover; local accounts, notes and password access remain.

# Native Northstar account integration

Version: 6
Date: 2026-12-27

## Passkeys (demo 0.1.50)

Passkeys are the way to sign in, from Passli or anywhere else. A visitor creates an
account with one, signs in with it, and adds more under Login & security, also to an
account made with the demo password or linked to Passli. `ns_passkeys` keeps them;
they are deleted with their account after 30 minutes. A passkey is added only if the
browser still has the session that asked for it. The code is RP1's, copied from
Passli: `rp-passkeys.mjs` and `rp-passkey-ceremony.mjs`. To update only those two:
`node demo/scripts/sync-native-runtime.mjs <reviewed-passli-worktree> rp-passkeys rp-passkey-ceremony`.

Everything below about Continue with Passli is the older way. It is retired, stays for
accounts already linked, and does not work in browsers paired with Passli recently.

Northstar's real account page uses `passli:identity-operations:v1`: a stable
128-bit site subject and three registered keys (user, cloud and independent). One
Passli identity links to one Northstar account. The walkthrough remains simulated;
TV, Schwab and Bank Wire retain their separate existing integrations.

Continue with Passli first discovers the authenticated site identity. An existing
linked account signs in directly without a chooser. Only an identity without a
Northstar account receives **Link to my existing account** or **Create new account**
after the provider proof returns. No account is created until the same cookie-bound
Northstar browser explicitly chooses Create. Automatic signing uses compact
presentation; actionable consent, errors and mobile approvals remain visible.
Choosing an existing account cancels the unused registration, authenticates the
local account with its fictional password, then starts a fresh signed link bound
to that exact local session. API1051 recognizes Northstar's authoritative cancelled
request receipt so the pending registration cannot block that fresh link.
Returning identities use the current keyless proposal, including after Sign out.

Demo041 synchronizes the vendored runtime from Passli `9463958a`, including current
key slots, policy-ticket scope, registration markers and provider-authorized initial
key registration. The native runtime manifest binds every copied module. Test the
current browser wire formats and the actual provider as well as fictional password
access: the latter did not exercise the obsolete protocol in demo040.

The native page supports fictional password login, linking an existing account,
first-use Passli account creation, returning login, saved notes and unlinking.
Passli-created demo accounts receive a displayed fictional email login, usable
with the public password `demo` after unlinking. This is the existing fictional
Northstar password mechanism, not a Passli recovery bypass. Unsaved note edits
survive state refreshes, and Save captures the draft before rendering busy state.
It does not send users through the old Direct login/unlink continuation. The old
Northstar account API and callback return 410 after native activation, so they
cannot bypass the native verifier. There is no import of old demo associations.
The older checkout/profile-sharing and deletion UI remain in the walkthrough;
they are not implemented on the new native account page and must not be advertised
as native signed operations.

Linking obtains the local account ID from an authenticated Northstar session.
The phone reviews the link operation and account ID, and signs the exact
transaction. Completion validates the required signatures and provider enrollment
certificate, browser context, current policy, nonce, expiry and stored keyset.
The local session is rechecked inside SQLite's transaction. A failed local check
rolls back both the cryptographic receipt and account writes. Unlink requires
approval Level 3 (Face ID on the phone), the required registered signatures, and the exact account/binding. It clears
the keyset and invalidates Passli sessions while retaining notes and password
access. Old receipts cannot restore an unlinked binding. Site expiry still removes
demo accounts and links 30 minutes after creation; activity does not extend it.

## Deployment inputs

Real-mode startup requires:

- `DEMO_ORIGIN=https://demo.passli.app` and the existing persistent `DEMO_DATABASE`.
- `PASSLI_NATIVE_IDENTITY_CONFIG`: absolute path to the shared public native
  configuration, including `https://demo.passli.app` in `sites`. Deploy that same
  site policy to the API hosts for policy tickets and completion confirmation.
- `PASSLI_NATIVE_RP_COOKIE_KEY`: absolute path to a separately generated persistent
  32-byte base64url cookie key, readable only by the service operator.
- Node 24.16+ and `npm ci --omit=dev` inside `demo` (the QR library is now a runtime
  dependency).

Reuse the existing provider enrollment root and ticket key. Never regenerate them
to enable Northstar. Publish compatible API/mobile/browser origin support before
exposing the native page. The dedicated native tables share the demo SQLite file;
other demonstrations and old account tables are not deleted.

The real demo ingress must allow the native handoff's 55-second wait to finish.
Keep `proxy_read_timeout 65s;` in the exact `location ^~ /_integration-demo/`
block when publishing or regenerating Nginx configuration. A 20-second read
timeout produces an HTML 504 before the endpoint returns its JSON waiting result.
This is an idle-read budget for the existing wait, not a retry or polling policy.
Preserve sibling locations and upstream selection; update under the publisher's
ingress lock, run `nginx -t`, and reload the same proxy only after validation.
Verify with a disposable cookie-bound pending handoff: its status wait must return
HTTP 200 JSON after approximately 55 seconds, then cancel that exact request.

## Verification and source synchronization

Run `cd demo && npm test`. Native HTTP tests perform link, login and unlink with
Ed25519, ML-DSA-44, ML-DSA-65 and ML-DSA-87; test state across restart/new browser,
wrong signatures, canceled requests, replay and one-account binding. These use
generated test keys, not physical phone authentication.

`node demo/scripts/sync-native-runtime.mjs <reviewed-passli-worktree>` copies only
the RP verifier/runtime module dependency graph. The committed SHA-256 manifest
and test prevent accidental copy drift. This is source vendoring, not a dependency
on a developer's private repository at runtime. No production private keys belong
in these files. Live browser/phone acceptance follows deployment.
