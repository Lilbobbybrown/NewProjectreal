# Classroom — ClassPass2-style starter

A responsive, dark-themed student dashboard frontend.

## Run it
Open `index.html` in a browser, or enable GitHub Pages:
1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**, then save.
4. Wait for GitHub Pages to publish the site.

## Included
- Home dashboard, clock, class countdown, daily quests and stats
- Editable personal schedule
- Browser-local demo chat
- Tic-tac-toe and memory match
- Pet Kingdom adoption and training demo
- Saved entertainment links
- Responsive desktop and mobile navigation

## Important limitations
This is a static frontend starter. Schedule, coins, XP, pet data, saved links, and demo chat are stored in the current browser using local storage. They do not sync between devices or users. There is no real account system, shared chat, multiplayer service, moderation/admin system, or server database yet. Those features require a secure backend and authentication. Never put API keys, passwords, or private tokens in this public repository.

The browser title is **Home - Classroom**.


## School account setup (Google Sheets + Apps Script)

The account system uses a private Google spreadsheet and a small Apps Script web app. The spreadsheet must stay **Restricted**; do not publish or share it publicly.

1. Open the **Classpass2 Data** spreadsheet, then **Extensions → Apps Script**.
2. Add a script file named `Code.gs` and paste the contents of `google-apps-script/Code.gs`.
3. Add an HTML file named `Bridge` and paste `google-apps-script/Bridge.html`.
4. Save, select `setupAuthTables` in the function list, and run it once. Approve the Google permissions prompt.
5. Deploy → New deployment → Web app. Set **Execute as: Me** and **Who has access: Anyone**. This is only the account-service bridge; the spreadsheet itself remains Restricted. Do not reuse the old public read-only script.
6. Copy the deployment URL ending in `/exec` into `config.js` as the value of `window.CLASSROOM_AUTH_URL`.
7. Commit the updated `config.js` and reload the website.

The frontend talks to Apps Script through a hidden iframe bridge, avoiding a direct cross-origin fetch. Passwords are never stored in plaintext; the script stores salted PBKDF2-HMAC-SHA-256 verifiers. Verification and recovery codes expire after 15 minutes, and sessions expire after 7 days.

**Before inviting anyone:** test registration, email verification, sign-in, sign-out, and password recovery with a school account. This is an initial implementation, not a substitute for a professional security review. Keep the spreadsheet Restricted and never put passwords, verification codes, or session tokens in the repository.
