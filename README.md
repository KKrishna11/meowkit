# Meowkit

Cat stickers and memes, collected by mood. Search 9,500+ of them, copy one, send it, or take a whole mood as a WhatsApp sticker pack.

Live: **https://kkrishna11.github.io/meowkit/**

## How it works

The site is a static index, not a media library.

- `scripts/index.mjs` walks a few thousand generated cat queries against GIPHY's public search pages, collects ids, and writes a paged index: `data/meta.json` plus `data/items-N.json` (1,000 per shard). Each entry is id, title, mood, tags, source page, thumbnail URL, full URL and credit. No images are stored.
- The app loads `meta.json` and the first shard, renders instantly, and loads the next shard when you scroll near the bottom. A search pulls the remaining shards in the background and searches everything.
- Images come straight from GIPHY's CDN. It sends `access-control-allow-origin: *`, so copy-to-clipboard, canvas resize, the share sheet and pack building all work without us hosting a byte.
- Sticker packs are built in the browser and follow WhatsApp's published limits: 3 to 30 stickers per pack, every sticker exactly 512x512 WebP under 100 KB (static) and a 96x96 tray icon under 50 KB. Each item is drawn to a 512x512 canvas and re-encoded down a quality ladder until it fits, so nothing is dropped for size. Big moods split into numbered packs of 30. A browser cannot re-encode an animation, so pack stickers ship as stills; the animated originals stay animated on the site. Source: WhatsApp's sticker FAQ and their open-source sticker app (`Limits.swift`).

## Files

```
index.html            landing page
app.html              the collection app
support.html          tip jar page
config.js             the only file you edit: tip link + counts backend
data/meta.json        totals, moods, shard list
data/items-N.json     the index shards
assets/               css, js, fonts, logo
scripts/index.mjs     build or refresh the index
scripts/ingest.mjs    older pipeline that also downloaded media (kept for reference)
scripts/reclassify.mjs  sticker vs meme pass for downloaded media
```

## Refresh the index

```bash
node scripts/index.mjs --target 10000 --queries 1500 --titles 300
```

Resumable: it keeps `data/queries.json` so a stopped run continues where it left off, and it writes shards as it goes. Node 18+, no dependencies.

Titles come from GIPHY's oEmbed for the first `--titles` entries (slower, real names); the rest get a mood-based title and are found through their tags. Raise `--titles` when you have time to spend.

## Live counts

`assets/js/counts.js` is the only file that knows where counts live. Right now: a free hosted key-value store (kvdb.io, no account, open CORS). To move to your own API, set in `config.js`:

```js
counts: { mode: 'rest', base: 'https://your-api.example.com', pollSeconds: 12 }
```

and implement:

```
GET  /counts                 -> { "<sticker id>": { "l": 12, "d": 40 }, ... }
POST /counts/<id>/like
POST /counts/<id>/download
POST /counts/<id>/pack
```

Nothing else in the front end changes.

## Tip jar

```js
support: { url: 'https://razorpay.me/@you', label: 'Buy me a coffee' }
```

India: a Razorpay payment page or a UPI link. International: Buy Me a Coffee or Ko-fi. Leave `url` empty and the buttons still work — they point at `support.html`, which explains the options and stays usable.

## Deploy

The repo has a small Action that unpacks an uploaded `*.zip` at the root and commits it. So a refresh is: rebuild the index, zip, upload, done. GitHub Pages serves `main` / root.

## Credit and terms

Images stay on GIPHY's CDN, each card links back to the original and names the creator where GIPHY gives one. Anything that does not allow hotlinking is not indexed. If a creator wants something removed, open an issue.

## Desi cats

Not shipped yet. GIPHY has no real Indian cat meme collection — the queries return Bollywood clips, not cats — and Reddit blocks this build environment, so there was no honest free-to-share source. Rather than pad the mood with unrelated cats, it is left out until a real source is found.
