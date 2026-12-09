# Classroom — ClassPass2-style starter

A responsive, dark-themed student dashboard hosted as a static GitHub Pages site.

## Run it

Open `index.html`, or enable GitHub Pages:
1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**, then save.

## Included

- Home dashboard, clock, class countdown, daily quests and stats
- Editable personal schedule
- Browser-local demo chat
- Tic-tac-toe and memory match
- Pet Kingdom adoption and training demo
- Saved entertainment links
- Responsive desktop and mobile navigation

## How data is stored

This build has **no login page, no account service, and no Google Sheets connection**. The schedule, coins, XP, pets, links, quests, and preview chat are stored in the visitor's browser with `localStorage`.

That means:
- Data stays in that browser on that device.
- It does not automatically sync to another device or another visitor.
- Clearing browser site data can erase the saved information.
- The repository stores the website's source code and public files; it is not a live database that the website can safely write to.

Do not put passwords, private messages, email addresses, or other personal user information in this public repository. A shared multi-user database and real-time chat would need a separate backend service with proper access controls.

The browser title is **Home - Classroom**.
