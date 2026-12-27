#!/usr/bin/env node
/**
 * Meowkit index builder — no media downloads.
 *
 * Walks a generated set of cat queries against GIPHY's public search pages,
 * keeps id + title + tags + CDN urls + source, dedupes, and writes a paged
 * index: data/meta.json + data/items-<n>.json (about 1000 per page).
 *
 * The app hotlinks GIPHY's CDN (it serves access-control-allow-origin: *),
 * so copy, canvas resize, share and packs all work without us storing media.
 *
 * Usage: node scripts/index.mjs [--target 10000] [--queries 400] [--titles 1500]
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const args = process.argv.slice(2);
const argOf = (k, d) => { const i = args.indexOf('--' + k); return i > -1 ? args[i + 1] : d; };
const TARGET = parseInt(argOf('target', '10000'), 10);
const MAXQ = parseInt(argOf('queries', '400'), 10);
const TITLES = parseInt(argOf('titles', '1500'), 10);
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const COLLECTIONS = [
  { id: 'happy', name: 'Happy', blurb: 'Pure joy, tiny celebrations.' },
  { id: 'funny', name: 'Funny', blurb: 'Derp, chaos and perfect timing.' },
  { id: 'love', name: 'Love', blurb: 'Hearts, cuddles and slow blinks.' },
  { id: 'sad', name: 'Sad', blurb: 'For the small and big feelings.' },
  { id: 'angry', name: 'Angry', blurb: 'Grumpy, hissy, absolutely done.' },
  { id: 'sleepy', name: 'Sleepy', blurb: 'Naps, yawns and Monday mornings.' },
  { id: 'confused', name: 'Confused', blurb: 'Head tilt, zero answers.' },
  { id: 'hype', name: 'Hype', blurb: 'Dancing, zoomies, let us go.' },
  { id: 'reaction', name: 'Reactions', blurb: 'Yes, no, ok and everything else.' },
  { id: 'cute', name: 'Cute', blurb: 'Kittens, bleps and little paws.' },
  { id: 'memes', name: 'Meme cats', blurb: 'The ones with text on them.' },
  { id: 'desi', name: 'Desi cats', blurb: 'Indian cat memes, in our language.' },
];

// mood -> seed terms. The generator crosses these with modifiers below.
const SEEDS = {
  happy: ['happy', 'joy', 'yay', 'celebrate', 'good mood', 'smile', 'excited', 'cheer', 'proud', 'winning', 'sunshine'],
  funny: ['funny', 'derp', 'silly', 'fail', 'lol', 'weird', 'chaos', 'goofy', 'cringe', 'oops', 'nope', 'bruh'],
  love: ['love', 'heart', 'kiss', 'cuddle', 'hug', 'crush', 'valentine', 'affection'],
  sad: ['sad', 'cry', 'tears', 'alone', 'miss you', 'sorry', 'upset', 'depressed'],
  angry: ['angry', 'mad', 'grumpy', 'rage', 'hiss', 'annoyed', 'furious', 'done'],
  sleepy: ['sleepy', 'sleep', 'tired', 'nap', 'yawn', 'bed', 'morning', 'monday'],
  confused: ['confused', 'what', 'huh', 'thinking', 'wait', 'unsure', 'really', 'idk'],
  hype: ['dance', 'dancing', 'party', 'vibing', 'zoomies', 'lets go', 'hype', 'energy'],
  reaction: ['reaction', 'yes', 'no', 'ok', 'thumbs up', 'please', 'thanks', 'shrug', 'same', 'literally', 'mood', 'hi', 'bye', 'sorry'],
  cute: ['cute', 'kitten', 'kitty', 'blep', 'paws', 'tiny', 'fluffy', 'purr'],
  memes: ['meme', 'text meme', 'meme face', 'caption', 'shitpost'],
  desi: ['desi', 'indian', 'bhai', 'arrey', 'yaar', 'mummy', 'exam', 'office', 'chai', 'shaadi', 'jugaad', 'bollywood', 'namaste', 'biryani', 'traffic'],
};
const MODS = ['cat', 'cat meme', 'cat reaction', 'cat sticker', 'cat gif', 'kitten', 'kitty', 'cat face', 'funny cat', 'cat vibes', 'chonky cat', 'orange cat', 'black cat', 'cute cat', 'cat moment'];

function buildQueries() {
  const out = [];
  for (const [mood, seeds] of Object.entries(SEEDS)) {
    for (const s of seeds) {
      for (const m of MODS) {
        out.push({ q: `${s} ${m}`, mood });
      }
    }
  }
  // deterministic shuffle so a partial run spreads across moods
  for (let i = out.length - 1; i > 0; i--) {
    const j = (i * 2654435761) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.slice(0, MAXQ);
}

const SYN = {
  happy: ['happy', 'joy', 'yay', 'smile', 'celebrate', 'cheer', 'excited', 'good'],
  funny: ['funny', 'lol', 'laugh', 'derp', 'silly', 'fail', 'chaos', 'meme', 'weird', 'goofy'],
  love: ['love', 'heart', 'kiss', 'cuddle', 'hug', 'crush', 'valentine', 'sweet'],
  sad: ['sad', 'cry', 'tears', 'alone', 'miss', 'sorry', 'upset'],
  angry: ['angry', 'mad', 'rage', 'grumpy', 'hiss', 'annoyed', 'furious', 'done'],
  sleepy: ['sleepy', 'sleep', 'tired', 'nap', 'yawn', 'bed', 'morning', 'monday'],
  confused: ['confused', 'what', 'huh', 'thinking', 'wait', 'unsure', 'really', 'idk'],
  hype: ['dance', 'dancing', 'excited', 'party', 'vibing', 'zoomies', 'hype', 'energy'],
  reaction: ['reaction', 'yes', 'no', 'ok', 'thumbs', 'please', 'thanks', 'shrug', 'hey'],
  cute: ['cute', 'kitten', 'kitty', 'blep', 'paw', 'tiny', 'fluffy', 'purr'],
  desi: ['desi', 'india', 'indian', 'bhai', 'arrey', 'yaar', 'mummy', 'exam', 'office', 'chai', 'shaadi', 'jugaad', 'bollywood'],
};
const STOP = new Set(['gif', 'by', 'find', 'share', 'on', 'giphy', 'the', 'and', 'a', 'an', 'of', 'to', 'for', 'with', 'cat', 'cats', 'sticker', 'stickers']);

function tagsFor(q, mood) {
  const tags = new Set([mood]);
  for (const w of q.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)) {
    if (!w || STOP.has(w) || w.length < 2) continue;
    tags.add(w);
    for (const [col, syns] of Object.entries(SYN)) if (syns.includes(w)) tags.add(col);
  }
  return [...tags].slice(0, 12);
}

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA } });
      if (res.status === 429 || res.status >= 500) { await sleep(1200 * (i + 1)); continue; }
      if (!res.ok) return null;
      return res;
    } catch { await sleep(600 * (i + 1)); }
  }
  return null;
}

async function ids(q) {
  const slug = q.trim().toLowerCase().replace(/\s+/g, '-');
  const res = await get(`https://giphy.com/search/${encodeURIComponent(slug)}`);
  if (!res) return [];
  const html = await res.text();
  const out = new Set();
  const re = /media\d?\.giphy\.com\/media\/v1\.[^/"\\]+\/([A-Za-z0-9]{6,})\//g;
  let m;
  while ((m = re.exec(html))) out.add(m[1]);
  return [...out];
}

async function oembed(id) {
  const res = await get(`https://giphy.com/services/oembed?url=${encodeURIComponent('https://giphy.com/gifs/' + id)}&format=json`);
  if (!res) return null;
  try { return await res.json(); } catch { return null; }
}

function cleanTitle(t) {
  return (t || '').replace(/\s*-\s*Find\s*&\s*Share on GIPHY\s*$/i, '')
    .replace(/\s+GIF by .*$/i, '').replace(/\s*GIF\s*$/i, '').replace(/\s+/g, ' ').trim();
}

async function flush(items) {
  const all = [...items.values()];
  const PER = 1000;
  const pages = [];
  for (let i = 0; i < all.length; i += PER) {
    pages.push(`items-${pages.length}.json`);
    await fs.writeFile(path.join(ROOT, 'data', pages[pages.length - 1]), JSON.stringify(all.slice(i, i + PER)));
  }
  const counts = {};
  for (const it of all) counts[it.c] = (counts[it.c] || 0) + 1;
  await fs.writeFile(path.join(ROOT, 'data', 'meta.json'), JSON.stringify({
    generatedAt: new Date().toISOString(),
    total: all.length,
    perPage: PER,
    pages,
    collections: COLLECTIONS.map((c) => ({ ...c, count: counts[c.id] || 0 })).filter((c) => c.count > 0),
  }));
  return { pages, total: all.length };
}

async function main() {
  await fs.mkdir(path.join(ROOT, 'data'), { recursive: true });
  const items = new Map();          // id -> item
  // resume from an existing index
  try {
    const meta = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'meta.json'), 'utf8'));
    for (const pg of meta.pages || []) {
      const arr = JSON.parse(await fs.readFile(path.join(ROOT, 'data', pg), 'utf8'));
      for (const it of arr) items.set(it.id, it);
    }
    if (items.size) console.log('resumed with', items.size);
  } catch {}
  const queries = buildQueries();
  let done = new Set();
  try { done = new Set(JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'queries.json'), 'utf8'))); } catch {}
  const todo = queries.filter((x) => !done.has(x.q));
  console.log('queries', queries.length, 'left', todo.length);

  for (const { q, mood } of todo) {
    if (items.size >= TARGET) break;
    const list = await ids(q);
    for (const id of list) {
      if (items.has(id)) {
        const it = items.get(id);
        if (!it.tags.includes(mood)) it.tags.push(mood);
        continue;
      }
      items.set(id, {
        id,
        t: ((COLLECTIONS.find((c) => c.id === mood) || {}).name || 'Cat') + ' cat', // replaced by the real title when we fetch one
        c: mood,
        tags: tagsFor(q, mood),
        q,
        by: 'GIPHY',
        u: `https://giphy.com/gifs/${id}`,
        s: `https://media.giphy.com/media/${id}/200w.webp`,
        f: `https://media.giphy.com/media/${id}/giphy.webp`,
      });
    }
    console.log(`"${q}" (${mood}) -> +${list.length}, total ${items.size}`);
    done.add(q);
    if (items.size % 250 < list.length || items.size >= TARGET) {
      await flush(items);
      await fs.writeFile(path.join(ROOT, 'data', 'queries.json'), JSON.stringify([...done]));
    }
    if (items.size >= TARGET) break;
  }

  // real titles for the first slice; the rest get a readable generated title
  const all = [...items.values()];
  let n = 0;
  for (const it of all) {
    if (n >= TITLES) break;
    const oe = await oembed(it.id);
    if (oe) {
      it.t = cleanTitle(oe.title) || '';
      if (oe.author_name) it.by = oe.author_name;
    }
    n++;
    if (n % 100 === 0) console.log('titles', n);
  }
  for (const it of all) if (!it.t) it.t = ((COLLECTIONS.find((c) => c.id === it.c) || {}).name || 'Cat') + ' cat';

  const { pages, total } = await flush(items);
  console.log('wrote', pages.length, 'pages,', total, 'items');
}

main().catch((e) => { console.error(e); process.exit(1); });
