# ApnaTube: for whoever builds next

Owner: Pritesh Vijay Kabra. Live: https://apnatube.vercel.app. A push to `main` goes live, so show him first and ask.

## The idea
A personal YouTube library. Only what the owner chose is here, and it ends. Familiar like YouTube, never a downgrade, but calm.

## Rules that came from his feedback
- Black and white app, pictures in full colour. Light lettering, never heavy bold. One type scale of 7 sizes, 3 weights and 3 corners, set once at the top of `style.css` (`--t1` to `--t7`). Never write a size anywhere else: `tests/app.py` fails if one appears.
- One job, one size, on every page (he asked twice for bigger, so the whole list went up a step): big heading 32, empty page and username 26, top line 21, a line under a heading, section names and whatever you type 19, names, rows, buttons and messages 17, second lines 15, tabs and badges 13. `JOBS` in `tests/app.py` checks it.
- No popup forms. Adding and settings are pages, menus open beside the button, names and counts change in place. Deleting asks first in the menu that is already open (`askDelete()`), then still has Undo.
- No scrollbars, and no scroll on a page that fits.
- A swipe moves through the collection: video, playlist, video. A playlist is one stop. It works anywhere below the video (`.below`, `#p-queue`), never on it: that part is YouTube's.
- While watching, the whole collection is listed in order and numbered (`numbered()`), the one playing marked and on top, and "3 of 8" between the arrows. Five dots and "Next in" were there before: nobody could tell where they were. The list scrolls by itself, the page does not.
- A playlist is added as one (default) or as single videos (`each`). The collection remembers the source (`from`: what was in it then), so "Check for new videos" works for both, a deleted one never returns, and Home shows only its next one.
- Mobile first. Must work in iPhone Safari, as a Home Screen app, on Android, as an installed app and in a Mac tab.
- Words promise something to look forward to, never a limit. "Only what you choose" and "Watch what you came for" were turned down: they work against what makes people want to watch.
- Simple words, no em dashes. No AI, nothing paid, no secret in the code.
- Repeat is one quiet button, one tap a step: off, once, collection, a count, always. It exists for chanting (Hanuman Chalisa 11 times, a mantra 108 times). Only full plays count, it reads "4 of 11", never 0, and it ends quietly.
- Every page has one top line (`bar()`), a path that always reads one way: ApnaTube > Collections, logo > Movies. The logo is always in the same corner. The steps before this page open when tapped, so there is no back arrow. Me is always in the top right corner (`gear()`), after a page's own buttons: settings before logging in, my initial after. It is one door for account and settings, because both answer "what is mine". While it is open the same button is a cross, and closes it back to exactly where he was, a video included. Escape does the same. On phones the logo stands for the name inside, so the collection's name gets the room.
- A computer is not a stretched phone (his words: it "doesn't feel great"). From 960 wide: a menu on the left with the logo on top and the collections listed below, one left edge for page names and videos, playlists in columns. A page of one column (Add, settings, My page) is in the middle, like sign up: at the left it left half the screen blank. The top line there is only the page's name (the menu shows the way), Home has no filter (the menu lists the collections), and a card is one size on every page (`--cols`).
- Same relationship, same look and behaviour. Chosen is always filled with ink. A name with an arrow always opens. A card always has the three dots with the same menu. On someone's page it has a plus instead, a tick once it is mine, and both open Add: where it goes is always asked, never decided. The menu is there too.
- The small player never covers a main button (`room()`, `.under`), and no message ever lies on YouTube's player.
- Words on screen are simple and positive: what people can do, not what goes wrong. Every sentence starts on its own line (`lines()`), so no word of the next one is left alone at a line's end.
- Nothing in the app may contradict anything else in it. Before a release, read every sentence side by side: what is true with an account, what is true without one, videos and playlists both.
- One word for one thing: always "delete", never "remove"; "add" for a video, "save" only for a backup, a picture or a passcode. "Add to Movies", then "Added to Movies".
- A phone on its side: the video fills the screen with the logo and settings beside it. No lock and no brightness slider, though he wants both: YouTube forbids blocking any part of its player or changing its picture, and no website can change a phone's brightness. A lock was live for a short time and taken out for that.
- Nothing on screen that he has to ask about. A weekly watching time was taken out for that, and nothing counts minutes.
- The + is the one place to add: a link or a new collection. Two boxes like sign up's (link, collection) and one button, always in the same place: a test measures it. The collection box is filled already. The row below it is one choice, "New collection" first and then his own, the chosen one filled. A small "New" inside the box was tried and he thought the option was gone. A name without a link makes an empty collection. Read from top to bottom: link, collection, what was found or why it cannot be added, button. What is found has a place of its own height (`.under`). Pressed too early it says what is missing and puts the cursor there. After adding, the collection opens with the new one in it. Its message has Undo and a cross, like every message that can be undone. A collection name stops at 40 characters (`NAMED`). The owner always decides where a link goes, with the same buttons as the filter on Home. Chosen first: the collection they came from, then the one they added to last.
- "Play next video by itself" (`db.manual`) is one setting for the whole app, on purpose, not one per collection: a playlist always flows, and Repeat already stops a chant quietly. He had to ask what "Autoplay" meant, so that word is gone.
- Settings has "Reset everything", for a blank slate here and in the account; username and passcode stay. "Delete" is for one thing, "reset" for all of it.
- Nothing is cut, covered or past the edge. `tests/app.py` measures every page on six screens with the longest names.

## Profiles
- Someone new lands on one page (`landing.js`): one line, a short film, one button, and Log in. No menu and no icons until he has started (`fresh()`): three buttons, a menu and a person icon at once confused people. "Get started" opens Sign up, and "Skip for now" is there. What was saved without an account goes into it. A link to someone's page opens straight to the videos.
- Words everyone knows: Sign up, Log in, Log out, Username, Passcode, Account. Not "profile".
- The film is drawn by the app (CSS), so it starts at once, needs no player and follows light and dark. Its class names must never match the player's (`.film-count`, not `.count`).
- The owner of the database can set a new passcode for someone in Supabase, but can never know who is asking. So the app offers no such thing, and says nothing about it.
- Nothing of the device is asked for: no email, no phone number, no Face ID. He turned those down: nobody trusts a new site with them.
- **One rule: knowing something never opens a profile.** A personal question was built and taken out, because people close to you know the answer. A profile opens with its passcode, or its access code, which the app makes and gives as a picture. The code sets a new passcode, works once, and a new one comes with it. **A device that is logged in is the third proof** (`code`, `passcode` in the function): it shows the same code again and sets a new passcode without the old one. He walked into the loop himself: passcode forgotten, new passcode wants the old one, access code wants the passcode. OWASP advises asking for the old one, because of a device left open; but the access code does not change with the passcode, so whoever has the picture gets the account back. A new code comes only after it was used or when asked for (`fresh`), and the one before works 7 more days (`before`, `before_until`). He asked whether changing it is needed at all: with every passcode it was not, it only made saved pictures useless. The code is kept hashed, and encrypted with a key only the function has (`sealed`). Only deleting asks for the passcode.
- Account pages are steps (`step()`), like X: one question, one box, one button, no menu, only the logo and the cross. Each answer is checked by the server before the next is asked. Sign up: username (`free`, taken ones get three free ideas), passcode, picture. Forgot passcode: username (`who`), access code (`check`), new passcode on its own page. Log in stays one page, so a phone fills in both at once. A passcode is typed once, with Show, not twice. Heading, username and button are in the same place on every step (`.room`): a test measures it. Help for a box is right under it (Forgot passcode?), then the main button, then other ways to go. On a phone the button is as low as on Add.
- The access code picture: Share and Save side by side, always, each with its icon. "Continue" is under them from the start: one screen, never a second one after saving. It is named "ApnaTube access code name.png" and carries the full address, so a phone finds it by search and opens the link.
- Passcode rule: 8 or more characters (`PASS`, page and server), and the server refuses the ones everybody tries first (`EASY`, only there). NIST SP 800-63B-4 and GOV.UK both advise against a forced mix. His first rule asked for a capital, a small letter, a number and a symbol; ticks, bars and three sentences were built to explain it and all felt weird, because the rule was the problem. The rule is the line under the heading (`RULE`), like every instruction, and nothing appears while typing. Tries are limited, so nobody can guess at speed.
- Inside a collection that is shown, every video and playlist is shown until it is turned off (`hide: true`, `clean_items` leaves it out). A private collection hides all of it, whatever they say.
- Every collection starts private. `pub: true` shows it on apnatube.vercel.app/@name. The database builds that page itself (`shown`), from names, videos and playlists only. Progress, counts and private names never leave the profile.
- Signing out waits until everything is saved, then leaves the device clean. Another person's sign-in never takes in this library (`OF`).
- Addresses: /@name, /signin, /signup, /profile (`vercel.json`). `index.html` names its files from the root (`/app.js`), so an address with a slash at the end works too.

## How it is built
Plain HTML, CSS and JavaScript. No build step. `app.js` has every screen, `landing.js` the first page, `profile.js` profiles, saving on every device and someone's page, `visits.js` the visitor count, `sw.js` offline use, `vercel.json` the security headers.
- Saved in `localStorage` under `apnatube.v1`. Never rename it: people would lose their library.
- **Two parts that never mix** (`blank()`): collections and videos could be shared one day. `seen`, `at`, `habit` and `last` are private and must never be shared.
- `stamp()` runs in every save: it dates each collection (`made`, `changed`) and notes deletions in `gone`, for bringing two devices together.
- `profile.js` saves on every device: `exchange()` loads, brings both together with the same three-way `merge()` two tabs use, and saves with the version it started from. If another device was faster, the server sends that one back and it goes round again.
- `supabase/` is the server, in the shared project `webapps-backend` (Mumbai, free plan). Sankalp lives there too: everything of ApnaTube is in the schema `apnatube` or starts with `apnatube_`. Never touch the rest. Tables are closed to everyone; the few doors are functions. `supabase/functions/apnatube` decides who may try to sign in and how often.
- Reports of a page land in `apnatube.reports`. To take a page down: `update apnatube.profiles set hidden = true where username = '...'`.
- The key in `profile.js` is the public one, made to be seen. The secret one is only on the server.
- The feed is `feed()`. One playlist gives only its next video.
- Some owners keep a playlist or video on YouTube only (Stanford's CS109 list does): oEmbed answers 401 and the player finds nothing, though YouTube itself shows it. The app says so (`cannot()`), because people see it there and wonder.
- YouTube's rules: nothing may lie on top of its player, no part of it may be blocked or changed (developer policies, III.I), and it is never smaller than 200 by 200.
- Without a key YouTube gives at most 200 videos of a playlist, and no private lists.
- The visitor count sends a page kind, never a video, a collection or a link.
- Logo: a stack of videos with a play sign in the front card (his choice over a Hindi letter). Banner: "The best of YouTube, curated by you", "ApnaTube", "You'll love what's next". Black, with one line of colour for the videos.
- `merge()` and `blend()` bring two versions together, video by video: additions from both sides stay, a deletion on either side counts, the same video or the same new collection name is there once. Before, the newer copy of a collection won, and a video added on the other device was lost. `undoable()` uses the same `merge()`, so Undo never takes back what came in meanwhile. A change here must pass `node tests/devices.mjs` (random histories on two and three devices).

## Before every release
0. Write what changed in `CHANGELOG.md`, in his simple words: what people can do now, and what was turned down and why.
1. `node release.mjs 2` (next number), or people get a mix of old and new files.
2. `node tests/devices.mjs`, then `python3 tests/app.py`: every flow, on Safari's and Chrome's engines. YouTube is a stand-in there, so also play a real video on a phone.
3. If `og.png` changes, raise its `?v=` in `index.html`, or WhatsApp keeps the old one.

## Later, not now
Favourite people and their pages. A link preview for each page.
Agreed for then: Home stays the owner's own, everything is private until shown, no likes, comments or follower counts.
