// Pages of the user manual, as on https://passli.app/manual.
const all = { id: "servers", title: "SSH and apps of your own", about: "For people who run servers.", pages: [
  { id: "ssh-setup", title: "Set up SSH cloud agent", answers: "Log in to your servers with keys that Passli holds.", page: "Set up SSH cloud agent", text: `The agent is a small program on your computer. It lets ssh use keys from Passli, so no key file lies on your disk. The page is on the website.
1. Make a key: see [Manage SSH cloud agent](ssh-manage#make-a-key).
2. Copy its public key into ~/.ssh/authorized_keys on each server you log in to.
3. Open Set up SSH cloud agent and install the agent for your system: "Windows", "Debian" or "Mac". The page has the download and the command.
4. A QR code appears in the terminal. Scan it with Passli on your phone.
5. The phone shows "Pair SSH on this computer" with your keys. Turn on the ones this computer may use, and approve with Face ID.
6. Use ssh as usual.
![The top of the page Set up SSH cloud agent on a Windows computer, with "Download for Windows".](ssh-setup.webp =760x329)
On Debian and Mac the first ssh in each account asks you to press y to pair.
## When your phone asks
The keys you turned on work at once. For any other key the phone asks the first time. An approval lasts until you end it, unless you choose a time in [Preferences](preferences) under "SSH approvals last".
## A server that uses ssh itself
Install the Debian package there and run sudo passli-ssh-agent setup --system once. Each account on it then pairs by itself, root too.
## What can go wrong
- The phone says to update Passli and you can't yet: use the command shown under the code.
- The downloads don't load: refresh the page.
- A login fails: ssh says why in the terminal. The "Log" tab of [Manage SSH cloud agent](ssh-manage) has it too.` },
  { id: "ssh-manage", title: "Manage SSH cloud agent", answers: "Make, import or delete an SSH key; end a computer's access.", page: "Manage SSH cloud agent", ai: "Make an SSH key (passli_change, add to keys). List, change, replace, disable, enable or delete one, and stop a computer from using it (passli_account, topic ssh).", text: `## Make a key
1. On the tab "Keys" press "Add" and enter a name.
2. Leave the private key empty to make a new one. To import a key you have, paste it: it must be Ed25519.
3. Press "Save".
4. Press the three dots beside the key, then "Copy public key".
![The page Manage SSH cloud agent, tab "Keys", with one key. "Add" is framed.](ssh-keys.webp =860x441)
"Agent forwarding" is off. Turn it on only if you log in from one server to the next: a server you are logged in to can then use the key.
## End a computer's use of a key
Press the three dots beside the key, then "Computers and splitting". Under "Computers that may use this key" press "Remove computer". It ends at once. The computer can ask again.
## Disable or delete a key
To delete it, press the trash can beside it. "Disable" is behind its three dots. You can undo a deletion for 7 days: see [Account changes](changes-undo).
## Agents and Log
- "Agents" shows the computers with the agent. "Remove" ends all approvals of one; your keys stay.
- "Log" shows each use of a key in the last 90 days, and why one was refused.
## What can go wrong
A red warning says that one agent ran twice at the same time: somebody may have copied it. Remove it, and follow the steps in the warning.` },
  { id: "oidc", title: "Configure OIDC provider", answers: 'Add "Sign in with Passli" to Grafana, Nextcloud, GitLab and the like.', page: "Configure OIDC provider", ai: "List the apps, change the addresses of one, or delete one (passli_account, topic sign-in-apps). You cannot add one or make a new secret.", text: `This is for an app that you run yourself and that can use OpenID Connect.
1. In that app add an OpenID Connect provider and copy its redirect URI.
2. In Passli open Configure OIDC provider and press "Add OIDC app".
3. Enter the name and the redirect URI. Choose the least [level](levels) to sign in. Press "Save" and approve on your phone.
4. Copy the issuer URL, client ID and client secret into the app. The secret is shown only once.
![The page Configure OIDC provider with one app. "Add OIDC app" is framed.](oidc.webp =860x293)
Let the app recognize people by sub, not by email.
## Later
- The pencil, "Change redirect URI": when the app moves.
- "New secret", behind the three dots: when the secret is lost. The old one works until the time shown.
- The trash can, "Delete": nobody can sign in with it any more.` },
  { id: "reverse-proxy", title: "Reverse proxy config", answers: "Put a Passli sign-in in front of a server behind Nginx Proxy Manager.", page: "Reverse proxy config", ai: "List them, change, disable, enable or delete one, log everyone out, and read the log (passli_account, topic sign-in-apps). You cannot add or connect one.", text: `People then need Passli to open a site on your own server. A small program on the server, the helper, asks Passli before Nginx Proxy Manager opens the site. It is free, and you need no account anywhere to get it.
## Before you start
- A server with Docker and Nginx Proxy Manager. Nginx Proxy Manager must be in a Docker network of its own, as with its usual compose file.
- Each site already opens over https on the usual port, 443, through a proxy host in Nginx Proxy Manager with an SSL certificate.
- You can use the server's command line as an administrator.
## Add your sites in Passli
1. Press "Add". Enter a name and the hostnames, without https://.
2. Under "Allowed Passli users" enter who may use them, with semicolons between them. Empty lets nobody in.
3. Choose the level and how long a session lasts, and press "Save".
![The lower part of the form for a new entry: allowed users, level and how long a session lasts.](reverse-proxy.webp =860x554)
## Install the helper
Press the three dots beside your entry, then "Install instructions". The page has the lines to copy. Run them on your server.
1. Press "Copy the lines" and run them. They download the helper to /opt/passli-proxy, check that it arrived unchanged, and unpack it. If the check fails, nothing is unpacked. On TrueNAS use a folder in a pool instead of /opt, here and on the other pages: a TrueNAS update empties /opt.
2. Press "Generate installation configuration", then "Copy installation configuration". Passli shows it only once. Whoever has it can ask Passli who may enter, so give it to nobody.
3. Run **cd /opt/passli-proxy && sudo sh setup.sh** and paste the configuration when it asks. It isn't shown as you paste it. At the end you see your sites and how many people may enter.
![The install instructions in Passli, with the lines to copy for the server.](proxy-install.webp =860x735)
More than one entry? Generate a configuration for each, and run the line of step 3 again for each.
## Tell Nginx Proxy Manager
**Until you do this, the site stays open to everyone.** The steps are in [Nginx Proxy Manager with Passli](reverse-proxy-npm). For updates, removing it and problems see [Take care of the helper](reverse-proxy-care).
## Later
The pencil and the trash can beside an entry are "Edit" and "Delete". The rest is behind its three dots.
- "Edit": change who may use the sites. Somebody you take out can stay in until their session ends. Press "Expire sessions" to end it now.
- "Expire sessions": everybody has to log in again.
- "Disable": nobody gets in, and open sessions end. Do this before "Delete".
- "Log", at the top: who logged in, and when.` },
  { id: "reverse-proxy-npm", title: "Nginx Proxy Manager with Passli", answers: "What to click in Nginx Proxy Manager, so that a site asks for Passli.", text: `First [install the helper](reverse-proxy). Until you do this, the site stays open to everyone. Do it for each hostname.
1. In Passli, press "Copy settings for Nginx Proxy Manager". They are the same for every site.
2. In Nginx Proxy Manager open Hosts, then Proxy Hosts. Press the three dots beside the site, then Edit.
3. Under Details, set Access List to Publicly Accessible. Passli decides who gets in, and an access list could let people past it.
4. Under SSL there must be a certificate. Turn on Force SSL.
5. Open the last tab, Advanced. In newer versions it is a gear. Paste the settings into the box, below anything that is there, and press Save.
6. Open the site in a private window. The site must not show. You see a message that you aren't authorized.
7. Open it in a browser where an allowed user is logged in to Passli. The site opens. People log in to Passli first, then open the site.
![Nginx Proxy Manager, the Details tab of a proxy host, with Access List set to Publicly Accessible.](npm-details.webp =540x657)
![Nginx Proxy Manager, the SSL tab of the same proxy host, with a certificate and Force SSL on.](npm-ssl.webp =540x401)
![Nginx Proxy Manager, the last tab, with the settings from Passli pasted into the box.](npm-advanced.webp =540x420)
## Let the helper do it
With many sites, the helper can add the settings itself. This is optional.
1. In Nginx Proxy Manager, make a new user who is an administrator, for this only, without two-factor authentication.
2. On the server, run **cd /opt/passli-proxy && sudo sh setup.sh connect** and enter that user's email address and password. They stay on your server, in a file that only the helper can read.
3. In Passli, press "Refresh". "Configured?" shows a check mark when the settings are in place.
4. Test each site in a private window.` },
  { id: "reverse-proxy-care", title: "Take care of the helper", answers: "Update, go back or remove the reverse proxy helper, what it protects, and what can go wrong.", text: `Commands on this page run on your server, in the helper's folder: first **cd /opt/passli-proxy**.
## Update, go back or remove
- **Update:** copy and run the first lines of "Install instructions" again, then run **sudo sh setup.sh update**. Everybody has to log in to your sites again. Your configuration stays.
- **Go back:** the earlier file is still in /opt/passli-proxy. Unpack it with **sudo tar -xzf** and its name, then run **sudo sh setup.sh update**.
- **Check:** **sudo sh setup.sh check** asks Passli about your sites and shows the answer.
- **Remove:** first take the settings out of each site in Nginx Proxy Manager. **From then on the site is open to everyone.** Then run **sudo sh setup.sh remove**, and choose "Delete" in Passli. If you remove the helper first, the sites stay closed.
## What it protects
- Only what goes through Nginx Proxy Manager. If your site also has a port of its own open, for example 8080, people can go around it. Close that port to the network.
- Every address of the site. Custom Locations in Nginx Proxy Manager with login settings of their own can make a hole, so don't use those.
- If Passli can't be reached, nobody new gets in. People who are already in stay in until their session ends.
## What can go wrong
- **The site opens in a private window without a login.** The settings aren't in that proxy host, or Access List isn't Publicly Accessible. Paste them again and press Save.
- **Error 500 on the site.** The helper isn't running. Run **sudo sh setup.sh update**: it starts the helper, or shows why it doesn't start.
- **The page says that you aren't authorized, although you are allowed.** Log in to Passli in the same browser first. Check the name under "Allowed Passli users" and the level of your browser. The page also comes when the server can't reach Passli: run **sudo sh setup.sh check**.
- **The login goes round in a circle.** Open the site with https and without a port number, and check that the server's clock is right.
- **setup.sh finds no Nginx Proxy Manager, or more than one.** Run it with the container's name: **sudo NPM=name sh setup.sh**.
- **You lost the configuration.** Press "Replace installation configuration" and run setup.sh again with the new one. The old one stops working at once.
- **The helper refuses the Nginx Proxy Manager password.** The user must be an administrator without two-factor authentication.
- "Review NPM configuration": the proxy host has an access list, login settings of its own or a hostname that isn't in Passli. Correct it, or paste the settings yourself.
- "Settings saved, but the helper on your server did not answer. Check that it runs, then press Refresh.": people already in may stay in until the helper answers.` }
] };
export {
  all as default
};
