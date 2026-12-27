#!/usr/bin/env node
/**
 * Meowkit ingest — pulls cat stickers and memes from free public sources,
 * converts them to 512x512 webp (+240px thumbs), dedupes, tags by mood,
 * and writes data.json.
 *
 * Sources: GIPHY public search pages + oEmbed (no API key needed).
 * Requires ImageMagick 7 (`magick`) on PATH.
 *
 * Usage: node scripts/ingest.mjs [--target 260] [--per-query 40] [--only happy,funny]
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const run = promisify(execFile);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const RAW = '/tmp/meowkit-raw';
const args = process.argv.slice(2);
const argOf = (k, d) => { const i = args.indexOf('--' + k); return i > -1 ? args[i + 1] : d; };
const TARGET = parseInt(argOf('target', '260'), 10);
const PER_QUERY = parseInt(argOf('per-query', '30'), 10);
const ONLY = argOf('only', '');

export const COLLECTIONS = [
  { id: 'happy',    name: 'Happy',    blurb: 'Pure joy, tiny celebrations.' },
  { id: 'funny',    name: 'Funny',    blurb: 'Derp, chaos and perfect timing.' },
  { id: 'love',     name: 'Love',     blurb: 'Hearts, cuddles and slow blinks.' },
  { id: 'sad',      name: 'Sad',      blurb: 'For the small and big feelings.' },
  { id: 'angry',    name: 'Angry',    blurb: 'Grumpy, hissy, absolutely done.' },
  { id: 'sleepy',   name: 'Sleepy',   blurb: 'Naps, yawns and Monday mornings.' },
  { id: 'confused', name: 'Confused', blurb: 'Head tilt, zero answers.' },
  { id: 'hype',     name: 'Hype',     blurb: 'Dancing, zoomies, let us go.' },
  { id: 'reaction', name: 'Reactions',blurb: 'Yes, no, ok and everything else.' },
  { id: 'cute',     name: 'Cute',     blurb: 'Kittens, bleps and little paws.' },
  { id: 'memes',    name: 'Meme cats', blurb: 'The ones with text on them.' },
  { id: 'desi',     name: 'Desi cats', blurb: 'Indian cat memes, in our language.' },
];

const QUERIES = [
  ['happy cat', 'happy'], ['cat yay', 'happy'], ['cat celebration', 'happy'], ['cat smile', 'happy'],
  ['funny cat', 'funny'], ['cat derp', 'funny'], ['silly cat', 'funny'], ['cat fail', 'funny'],
  ['cat love', 'love'], ['cat heart', 'love'], ['cat kiss', 'love'], ['cat cuddle', 'love'],
  ['sad cat', 'sad'], ['cat crying', 'sad'], ['cat sad face', 'sad'],
  ['angry cat', 'angry'], ['grumpy cat', 'angry'], ['cat hiss', 'angry'],
  ['sleepy cat', 'sleepy'], ['cat sleeping', 'sleepy'], ['tired cat', 'sleepy'],
  ['confused cat', 'confused'], ['cat what', 'confused'], ['cat thinking', 'confused'],
  ['cat dance', 'hype'], ['cat excited', 'hype'], ['cat party', 'hype'], ['cat vibing', 'hype'],
  ['cat reaction', 'reaction'], ['cat thumbs up', 'reaction'], ['cat no', 'reaction'], ['cat yes', 'reaction'],
  ['cat please', 'reaction'], ['cat ok', 'reaction'],
  ['cute cat', 'cute'], ['kitten', 'cute'], ['cat blep', 'cute'], ['cat paws', 'cute'],
  ['cat sticker', 'cute'], ['cat stickers', 'happy'], ['kawaii cat', 'cute'], ['cat emoji', 'reaction'],
  ['cat meme', 'memes'], ['funny cat meme', 'memes'], ['cat text meme', 'memes'], ['cat memes funny', 'memes'],
  ['cat reaction meme', 'reaction'], ['funny cat reaction', 'reaction'], ['cat omg', 'reaction'], ['cat wait what', 'reaction'],
  ['desi cat meme', 'desi'], ['indian cat meme', 'desi'], ['cat meme india', 'desi'], ['desi cat', 'desi'],
].filter(([, c]) => !ONLY || ONLY.split(',').includes(c));

// interleave by collection so a partial run still fills every mood
const ROUND = (() => {
  const byCol = {};
  for (const [q, c] of QUERIES) (byCol[c] = byCol[c] || []).push([q, c]);
  const out = [];
  let i = 0;
  while (out.length < QUERIES.length) {
    let pushed = false;
    for (const c of Object.keys(byCol)) {
      if (byCol[c][i]) { out.push(byCol[c][i]); pushed = true; }
    }
    if (!pushed) break;
    i++;
  }
  return out;
})();

const SYN = {
  happy: ['happy', 'joy', 'yay', 'smile', 'smiling', 'celebrate', 'celebration', 'cheer', 'good', 'great'],
  funny: ['funny', 'lol', 'laugh', 'laughing', 'derp', 'silly', 'fail', 'chaos', 'meme', 'humor', 'weird'],
  love: ['love', 'heart', 'hearts', 'kiss', 'cuddle', 'hug', 'crush', 'valentine', 'sweet', 'adorable'],
  sad: ['sad', 'cry', 'crying', 'tears', 'alone', 'mood', 'depressed', 'miss', 'sorry', 'upset'],
  angry: ['angry', 'mad', 'rage', 'grumpy', 'hiss', 'annoyed', 'furious', 'done', 'hate', 'fight'],
  sleepy: ['sleepy', 'sleep', 'sleeping', 'tired', 'nap', 'yawn', 'bed', 'morning', 'monday', 'exhausted'],
  confused: ['confused', 'what', 'huh', 'thinking', 'think', 'question', 'unsure', 'wait', 'really', 'idk'],
  hype: ['dance', 'dancing', 'excited', 'party', 'vibing', 'vibe', 'zoomies', 'lets', 'go', 'hype', 'energy'],
  reaction: ['reaction', 'yes', 'no', 'ok', 'okay', 'thumbs', 'please', 'thanks', 'thank', 'nod', 'shrug', 'hey', 'hi'],
  cute: ['cute', 'kitten', 'kitty', 'blep', 'paw', 'paws', 'baby', 'tiny', 'small', 'fluffy', 'purr'],
  desi: ['desi', 'india', 'indian', 'bhai', 'arrey', 'arre', 'yaar', 'mummy', 'papa', 'exam', 'office', 'chai', 'bollywood', 'shaadi', 'jugaad'],
};

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' } });
      if (res.status === 429 || res.status >= 500) { await sleep(1500 * (i + 1)); continue; }
      if (!res.ok) return null;
      return res;
    } catch { await sleep(800 * (i + 1)); }
  }
  return null;
}

async function searchIds(q) {
  const slug = q.trim().toLowerCase().replace(/\s+/g, '-');
  const res = await get(`https://giphy.com/search/${encodeURIComponent(slug)}`);
  if (!res) return [];
  const html = await res.text();
  const ids = new Set();
  const re = /media\d?\.giphy\.com\/media\/v1\.[^/"\\]+\/([A-Za-z0-9]{6,})\//g;
  let m;
  while ((m = re.exec(html))) ids.add(m[1]);
  return [...ids];
}

async function oembed(id) {
  const u = `https://giphy.com/services/oembed?url=${encodeURIComponent('https://giphy.com/gifs/' + id)}&format=json`;
  const res = await get(u);
  if (!res) return null;
  try { return await res.json(); } catch { return null; }
}

async function download(id) {
  const p = path.join(RAW, id + '.gif');
  if (existsSync(p)) return p;
  const res = await get(`https://media.giphy.com/media/${id}/giphy.gif`);
  if (!res) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4000 || buf.length > 8_000_000) return null;
  await fs.writeFile(p, buf);
  return p;
}

async function probe(file) {
  const { stdout } = await run('magick', ['identify', '-ping', '-format', '%n %w %h\n', file]);
  const [frames, w, h] = stdout.trim().split('\n')[0].split(' ').map(Number);
  const alpha = await run('magick', [file + '[0]', '-alpha', 'extract', '-format', '%[fx:mean]', 'info:']);
  return { frames, w, h, alpha: parseFloat(alpha.stdout) };
}

async function convert(file, id, kind) {
  const out = path.join(ROOT, 'media/s', id + '.webp');
  const thumb = path.join(ROOT, 'media/t', id + '.webp');
  const pad = kind === 's' ? ['-background', 'none'] : ['-background', 'white'];
  let animated = false;
  const src = await probe(file);
  if (src.frames > 1) {
    for (const [size, q] of [[512, 55], [384, 42]]) {
      await run('magick', [file, '-coalesce', '-resize', `${size}x${size}`, ...pad, '-gravity', 'center',
        '-extent', `${size}x${size}`, '-quality', String(q), '-define', 'webp:method=4', '-define', 'webp:alpha-compression=1', out]);
      const st = await fs.stat(out);
      if (st.size <= 470_000) { animated = true; break; }
    }
  }
  if (!animated) {
    await run('magick', [file + '[0]', '-resize', '512x512', ...pad, '-gravity', 'center',
      '-extent', '512x512', '-quality', '82', '-define', 'webp:method=4', out]);
  }
  await run('magick', [file + '[0]', '-resize', '240x240', ...pad, '-gravity', 'center',
    '-extent', '240x240', '-quality', '72', '-define', 'webp:method=4', thumb]);
  const st = await fs.stat(out);
  return { animated, bytes: st.size };
}

async function ahash(thumbPath) {
  const { stdout } = await run('magick', [thumbPath, '-resize', '8x8!', '-colorspace', 'Gray', '-depth', '8', 'gray:-'], { encoding: 'buffer' });
  const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout);
  let bits = '';
  const mean = buf.reduce((a, b) => a + b, 0) / buf.length;
  for (const b of buf) bits += b >= mean ? '1' : '0';
  return bits;
}
const hamming = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };

const STOP = new Set(['gif', 'by', 'find', 'share', 'on', 'giphy', 'the', 'and', 'a', 'an', 'of', 'to', 'for', 'with', 'my', 'is', 'it', 'this', 'that', 'cat', 'cats', 'sticker', 'stickers', 'meme', 'memes']);
function cleanTitle(t) {
  if (!t) return '';
  return t.replace(/\s*-\s*Find\s*&\s*Share on GIPHY\s*$/i, '')
    .replace(/\s+GIF by .*$/i, '')
    .replace(/\s+by\s+[^-]+$/i, '')
    .replace(/\s*GIF\s*$/i, '')
    .replace(/\s+/g, ' ').trim();
}
function tagsFor(title, query, collection) {
  const words = (title + ' ' + query).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const tags = new Set([collection]);
  for (const w of words) {
    if (STOP.has(w) || w.length < 2) continue;
    tags.add(w);
    for (const [col, syns] of Object.entries(SYN)) if (syns.includes(w)) tags.add(col);
  }
  return [...tags].slice(0, 12);
}

async function one(id, q, col, taken, seen) {
  if (taken.has(id)) return null;
  taken.add(id);
  const file = await download(id);
  if (!file) return null;
  let info;
  try { info = await probe(file); } catch { return null; }
  if (!info.w || info.w < 140 || info.h < 140) return null;
  const ar = info.w / info.h;
  if (ar > 2.2 || ar < 0.45) return null;
  const kind = info.alpha < 0.995 ? 's' : 'm';
  let conv;
  try { conv = await convert(file, id, kind); } catch { return null; }
  const bits = await ahash(path.join(ROOT, 'media/t', id + '.webp'));
  if (seen.some((s) => hamming(s.bits, bits) <= 6)) return null;
  seen.push({ bits, id });
  const oe = await oembed(id);
  const title = cleanTitle(oe && oe.title) || (col.charAt(0).toUpperCase() + col.slice(1) + ' cat');
  return {
    id, t: title, c: col, k: kind, a: conv.animated ? 1 : 0,
    tags: tagsFor(title, q, col),
    by: (oe && oe.author_name) || 'GIPHY',
    u: `https://giphy.com/gifs/${id}`,
  };
}

async function writeData(items) {
  const order = Object.fromEntries(COLLECTIONS.map((c, i) => [c.id, i]));
  const sorted = [...items].sort((a, b) => (order[a.c] - order[b.c]) || a.t.localeCompare(b.t));
  const counts = {};
  for (const it of sorted) counts[it.c] = (counts[it.c] || 0) + 1;
  const data = {
    generatedAt: new Date().toISOString(),
    total: sorted.length,
    collections: COLLECTIONS.map((c) => ({ ...c, count: counts[c.id] || 0 })).filter((c) => c.count > 0),
    items: sorted.map(({ id, t, c, k, a, tags, by, u }) => ({ id, t, c, k, a, tags, by, u })),
  };
  await fs.writeFile(path.join(ROOT, 'data.json'), JSON.stringify(data));
}

async function main() {
  await fs.mkdir(RAW, { recursive: true });
  const seen = [];              // {bits, id}
  const items = [];
  const taken = new Set();

  // resume: fold in anything already built
  try {
    const prev = JSON.parse(await fs.readFile(path.join(ROOT, 'data.json'), 'utf8'));
    for (const it of prev.items || []) {
      const tp = path.join(ROOT, 'media/t', it.id + '.webp');
      if (!existsSync(tp)) continue;
      items.push(it); taken.add(it.id);
      seen.push({ bits: await ahash(tp), id: it.id });
    }
    if (items.length) console.log('resumed with', items.length, 'items');
  } catch {}

  for (const [q, col] of ROUND) {
    if (items.length >= TARGET) break;
    const ids = await searchIds(q);
    console.log(`query "${q}" (${col}): ${ids.length} ids`);
    let added = 0;
    const queue = ids.filter((id) => !taken.has(id)).slice(0, PER_QUERY * 2);
    for (let i = 0; i < queue.length; i += 3) {
      if (added >= PER_QUERY || items.length >= TARGET) break;
      const batch = queue.slice(i, i + 3).filter((id) => !taken.has(id));
      const results = await Promise.all(batch.map((id) => one(id, q, col, taken, seen)));
      for (const r of results) {
        if (!r) continue;
        items.push(r); added++;
        if (added >= PER_QUERY || items.length >= TARGET) break;
      }
      await writeData(items);
    }
    if (false) for (const id of ids) {
      if (added >= PER_QUERY || items.length >= TARGET) break;
      if (taken.has(id)) continue;
      taken.add(id);
      const file = await download(id);
      if (!file) continue;
      let info;
      try { info = await probe(file); } catch { continue; }
      if (!info.w || info.w < 140 || info.h < 140) continue;
      const ar = info.w / info.h;
      if (ar > 2.2 || ar < 0.45) continue;
      const kind = info.alpha < 0.995 ? 's' : 'm';
      let conv;
      try { conv = await convert(file, id, kind); } catch (e) { continue; }
      const bits = await ahash(path.join(ROOT, 'media/t', id + '.webp'));
      if (seen.some((s) => hamming(s.bits, bits) <= 6)) continue;
      seen.push({ bits, id });
      const oe = await oembed(id);
      const title = cleanTitle(oe && oe.title) || (col.charAt(0).toUpperCase() + col.slice(1) + ' cat');
      items.push({
        id, t: title, c: col, k: kind, a: conv.animated ? 1 : 0,
        tags: tagsFor(title, q, col),
        by: (oe && oe.author_name) || 'GIPHY',
        u: `https://giphy.com/gifs/${id}`,
      });
      added++;
    }
    console.log(`  added ${added}, total ${items.length}`);
    await writeData(items);
  }

  // order items by collection so grid feels curated
  const order = Object.fromEntries(COLLECTIONS.map((c, i) => [c.id, i]));
  items.sort((a, b) => (order[a.c] - order[b.c]) || a.t.localeCompare(b.t));

  await writeData(items);
  console.log('done', items.length, 'items');
}

main().catch((e) => { console.error(e); process.exit(1); });
