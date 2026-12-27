# Meowkit

Cat stickers and memes, collected by mood. 4,487 of them, every one looked at. Search, copy one, send it, or take a whole mood as a WhatsApp sticker pack.

Live: **https://kkrishna11.github.io/meowkit/**

## How it works

A static index, not a media library. Nothing lives here but JSON and the site itself.

- `meta.json` holds the total, the moods and the shard list. `cats-0.json` to `cats-5.json` hold the items, 800 each and 487 in the last. Every entry is an id, a real GIPHY title, a mood, tags, a thumbnail (`giphy_s.webp`, about 18 KB), the full URL and creator credit.
- The app loads `meta.json` and the first shard, renders, and pulls the next shard as you scroll. A search fetches the rest in the background and searches everything.
- Shards are fetched with the browser's default cache policy, with one cache-busted retry if a request fails. A shard that still fails does not stop the others: the grid fills with what did load and the app says how many pages were missing.
- Images come from GIPHY's CDN, which sends `access-control-allow-origin: *`, so copy, canvas resize, the share sheet and pack building all work without us hosting a byte.
- No accounts, no backend, no analytics, no counters. Nothing on the site writes to a server.

## The index

Every item was checked on its own, not by query. The collector pulled ids from GIPHY's search pages for 810 cat queries; each id's oEmbed title then had to name a cat (cat, kitten, kitty, meow, purr and friends), and a second pass re-checked every kept item through a fresh query. That gave 5,064.

Then every tile was looked at, mood by mood, across 32 contact sheets covering the whole index. 577 came out: a dog sitting in the cat grid, a person with no cat in the frame, a blank black frame, a room, a graphic with no animal in it. A title gate cannot catch a gif titled as a cat that is not one; only looking does. 5,064 minus 577 leaves 4,487.

Per mood: Happy 511, Funny 704, Love 378, Sad 312, Angry 397, Sleepy 472, Confused 418, Hype 287, Reactions 590, Cute 302, Meme cats 116, Desi 0. Desi is empty on purpose: nothing in GIPHY's cat results held up as desi, and an empty mood beats a padded one. Empty moods are not shown in the app.

## Files

```
index.html            landing page
app.html              the collection app
support.html          tip jar page
privacy.html          legal pages: privacy, terms, disclaimer, takedown
config.js             the one file you edit: tip link
lib.js                data loading, copy, download, share, pack building
app.js                the grid, the sheet, the pack tray
land.js               landing page covers and tilt
style.css             everything visual
meta.json             total, moods, shard list
cats-N.json           the index shards
packs.json            the curated pack sets
scripts/csp-host.mjs  deploy-time CSP host injection (no-op without a counts host)
.github/workflows/pages.yml  publishes the repo root to Pages
```

## Packs

Twelve ready-made packs, 7 to 9 stickers each, plus your own. Built in the browser to WhatsApp's published limits: 3 to 30 stickers per pack, every sticker exactly 512x512 WebP under 100 KB, tray icon 96x96 under 50 KB. Each item is drawn to a 512x512 canvas and re-encoded down a quality ladder until it fits, so nothing is dropped for size. A browser cannot re-encode an animation, so pack stickers are stills; the animated originals stay animated on the site.

## Config

```js
support: { upi: 'upi://pay?pa=you@bank&pn=Your%20Name' }
```

One slot, one button on `support.html`. Leave it empty and the page says the link is coming soon instead of showing a button that does nothing.

## Deploy

GitHub Actions: every push to main publishes, and the run can also be started by hand. It runs `scripts/csp-host.mjs` and publishes the repo root as the Pages artifact. No build step, no dependencies.

## Credit and terms

Images stay on GIPHY's CDN; every sticker sheet names the creator where GIPHY gives one and links back to the original. Anything that does not allow hotlinking is not indexed. If a creator wants something removed, use the takedown page.
