# ApnaTube: for whoever builds next

Owner: Pritesh Vijay Kabra. Live: https://apnatube.vercel.app. A push to `main` goes live, so show him first and ask.

## The idea
A personal YouTube library. Only what the owner chose is here, and it ends. Familiar like YouTube, never a downgrade, but calm.

## Rules that came from his feedback
- Black and white app, pictures in full colour. Light lettering, never heavy bold.
- No popup forms. Adding and settings are pages, menus open beside the button, names and counts change in place. Deleting asks first in the menu that is already open (`askDelete()`), then still has Undo.
- No scrollbars, and no scroll on a page that fits.
- A swipe moves through the collection: video, playlist, video. A playlist is one stop.
- Mobile first. Must work in iPhone Safari, as a Home Screen app, on Android, as an installed app and in a Mac tab.
- Words promise something to look forward to, never a limit. "Only what you choose" and "Watch what you came for" were turned down: they work against what makes people want to watch.
- Simple words, no em dashes. No login, no AI, nothing paid, no keys.
- Repeat is one quiet button, one tap a step: off, once, collection, a count, always. It exists for chanting (Hanuman Chalisa 11 times, a mantra 108 times). Only full plays count, it reads "4 of 11", never 0, and it ends quietly.
- Every page has one top line (`bar()`), a path that always reads one way: ApnaTube > Collections, logo > Movies. The logo is always in the same corner. The steps before this page open when tapped, so there is no back arrow. Settings is always in the top right corner (`gear()`), after a page's own three dots. While Settings is open the same button is a cross, and closes it back to exactly where he was, a video included. Escape does the same. On phones the logo stands for the name inside, so the collection's name gets the room.
- A computer is not a stretched phone (his words: it "doesn't feel great"). From 960 wide: a menu on the left with the logo on top and the collections listed below, one left edge for everything, playlists in columns. The top line there is only the page's name (the menu shows the way), Home has no filter (the menu lists the collections), and a card is one size on every page (`--cols`).
- Same relationship, same look and behaviour. Chosen is always filled with ink. A name with an arrow always opens. A card always has the three dots with the same menu.
- Words on screen are simple and positive: what people can do, not what goes wrong. Every sentence starts on its own line (`lines()`), so no word of the next one is left alone at a line's end.
- One word for one thing: always "delete", never "remove". "Add to Movies", then "Added to Movies".
- A phone on its side: the video fills the screen with the logo and settings beside it. No lock and no brightness slider, though he wants both: YouTube forbids blocking any part of its player or changing its picture, and no website can change a phone's brightness. A lock was live for a short time and taken out for that.
- Nothing on screen that he has to ask about. A weekly watching time was taken out for that, and nothing counts minutes.
- The + is the one place to add: a link or a new collection. The owner always decides where a link goes, with the same buttons as the filter on Home. Chosen first: the collection they came from, then the one they added to last.
- Settings has "Delete everything", for a fresh start on this device.
- Nothing is cut, covered or past the edge. `tests/app.py` measures every page on six screens with the longest names.

## How it is built
Plain HTML, CSS and JavaScript. No build step. `app.js` has every screen, `visits.js` the visitor count, `sw.js` offline use, `vercel.json` the security headers.
- Saved in `localStorage` under `apnatube.v1`. Never rename it: people would lose their library.
- **Two parts that never mix** (`blank()`): collections and videos could be shared one day. `seen`, `at`, `habit` and `last` are private and must never be shared.
- `stamp()` runs in every save: it dates each collection (`made`, `changed`) and notes deletions in `gone`, ready for syncing two devices.
- The feed is `feed()`. One playlist gives only its next video.
- YouTube's rules: nothing may lie on top of its player, no part of it may be blocked or changed (developer policies, III.I), and it is never smaller than 200 by 200.
- Without a key YouTube gives at most 200 videos of a playlist, and no private lists.
- The visitor count sends a page kind, never a video, a collection or a link.
- Logo: a stack of videos with a play sign in the front card (his choice over a Hindi letter). Banner: "The best of YouTube, curated by you", "ApnaTube", "You'll love what's next". Black, with one line of colour for the videos.

## Before every release
1. `node release.mjs 2` (next number), or people get a mix of old and new files.
2. `python3 tests/app.py`: every flow, on Safari's and Chrome's engines. YouTube is a stand-in there, so also play a real video on a phone.
3. If `og.png` changes, raise its `?v=` in `index.html`, or WhatsApp keeps the old one.

## Later, not now
1. Share a collection by link, without a server: the list travels in the link after the `#`.
2. Optional sign-in for syncing and a profile. 3. Favourite people and their public collections.
Rules agreed for then: Home stays the owner's own, everything is private until made public, no likes, comments or follower counts.
