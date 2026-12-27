# Meowkit

Cat stickers and memes, collected by mood. 5,064 of them. Search, copy one, send it, or take a whole mood as a WhatsApp sticker pack.

Live: **https://kkrishna11.github.io/meowkit/**

## How it works

A static index, not a media library. Nothing lives here but JSON and the site itself.

- `meta.json` holds the total, the moods and the shard list. `cats-0.json` to `cats-5.json` hold the items, roughly 900 each. Every entry is an id, a real GIPHY title, a mood, tags, a thumbnail (`giphy_s.webp`, about 18 KB), the full URL and creator credit.
- The app loads `meta.json` and the first shard, renders, and pulls the next shard as you scroll. A search fetches the rest in the background and searches everything.
- Shards are fetched with the browser's default cache policy, with one cache-busted retry if a request fails. A shard that still fails does not stop the others: the grid fills with what did load and the app says how many pages were missing.
- Images come from GIPHY's CDN, which sends `access-control-allow-origin: *`, so copy, canvas resize, the share sheet and pack building all work without us hosting a byte.
- No accounts, no backend, no analytics, no counters. Nothing on the site writes to a server.

## The index

Every item was checked on its own, not by query. The collector pulled ids from GIPHY's search pages for 810 cat queries; each id's oEmbed title then had to name a cat (cat, kitten, kitty, meow, purr and friends), and a second pass re-checked every kept item through a fresh query. 1,623 of 3,455 candidates survived; merging the verified sets and dropping duplicates gave 5,064.

Per mood: Happy 558, Funny 783, Love 460, Sad 362, Angry 442, Sleepy 504, Confused 454, Hype 346, Reactions 664, Cute 359, Meme cats 132, Desi 0. Desi is empty on purpose: nothing in GIPHY's cat results held up as desi, and an empty mood beats a padded one. Empty moods are not shown in the app.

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

Built in the browser to WhatsApp's published limits: 3 to 30 stickers per pack, every sticker exactly 512x512 WebP under 100 KB, tray icon 96x96 under 50 KB. Each item is drawn to a 512x512 canvas and re-encoded down a quality ladder until it fits, so nothing is dropped for size. A browser cannot re-encode an animation, so pack stickers are stills; the animated originals stay animated on the site.

## Config

```js
support: { upi: 'upi://pay?pa=you@bank&pn=Your%20Name' }
```

One slot, one button on `support.html`. Leave it empty and the page says the link is coming soon instead of showing a button that does nothing.

## Deploy

GitHub Actions, `workflow_dispatch` only: it runs `scripts/csp-host.mjs` and publishes the repo root as the Pages artifact. No build step, no dependencies.

## Credit and terms

Images stay on GIPHY's CDN; every sticker sheet names the creator where GIPHY gives one and links back to the original. Anything that does not allow hotlinking is not indexed. If a creator wants something removed, use the takedown page.
