# Meowkit

Cat stickers and memes, collected by mood. Search it, copy it, send it, or take a whole mood as a WhatsApp sticker pack.

Live: **https://kkrishna11.github.io/meowkit/**

## What is in here

```
index.html            landing page
app.html              the collection app (search, copy, download, share, packs)
support.html          tip jar page
config.js             the only file you edit: tip link + counts backend
data.json             the generated catalogue (id, title, mood, kind, tags, credit)
media/s/*.webp        512x512 stickers, the file that gets copied/downloaded/packed
media/t/*.webp        240px thumbnails for the grid
assets/               css, js, fonts, logo
scripts/ingest.mjs    the content pipeline (rerun this for fresh cats)
```

## Run it locally

Any static server works; `fetch` needs http, not file://.

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

## Refresh the content

```bash
node scripts/ingest.mjs --target 260 --per-query 26
```

It pulls cat stickers and memes from GIPHY's public search pages, converts them to 512px webp (animated stays animated), dedupes by perceptual hash, tags them by mood, and rewrites `data.json`. It is resumable: stop it any time, run it again and it carries on from what is already in `data.json` and `/tmp/meowkit-raw`.

Needs Node 18+ and ImageMagick 7 (`magick`) on PATH.

Add your own sources by adding rows to `QUERIES` at the top of the script, or drop your own images into `media/` and add rows to `data.json`.

## Live counts

`assets/js/counts.js` is the only file that knows where counts live. Right now it uses a free hosted key-value store (kvdb.io, no account, open CORS). To move to your own API, set this in `config.js`:

```js
counts: { mode: 'rest', base: 'https://your-api.example.com', pollSeconds: 12 }
```

and implement two endpoints:

```
GET  /counts                  -> { "<sticker id>": { "l": 12, "d": 40 }, ... }
POST /counts/<id>/like
POST /counts/<id>/download
POST /counts/<id>/pack
```

Nothing else in the front end changes. A Cloudflare Worker with KV, a Supabase edge function or a tiny Node service all fit behind that shape.

## Tip jar

Set the link in `config.js`:

```js
support: { url: 'https://razorpay.me/@you', label: 'Buy me a coffee' }
```

For India a Razorpay payment page or a UPI link is the practical route; for international tips, Buy Me a Coffee or Ko-fi. Leave `url` empty and the buttons still work: they point at `support.html`, which explains the options and stays usable.

## Sticker packs

Each mood downloads as a `.wastickers` file, built in the browser from the same webp files. It is a plain zip with the stickers, `title.txt`, `author.txt` and a `tray.webp`. On Android a sticker app imports it into WhatsApp in one tap. iOS has no browser-to-WhatsApp pack import; the app says so and offers save-and-send instead.

## Credit

Sticker images come from GIPHY's public library. Every item keeps its creator credit and a link back to the original. If you are a creator and want something removed, open an issue and it goes.
