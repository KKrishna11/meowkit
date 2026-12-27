// Recompute sticker vs meme for every item from the 512px file's transparency.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
const run = promisify(execFile);
const ROOT = '/workspace/meowkit';
const d = JSON.parse(await fs.readFile(ROOT + '/data.json', 'utf8'));
let changed = 0, stickers = 0;
for (const it of d.items) {
  try {
    const { stdout } = await run('magick', [ROOT + `/media/s/${it.id}.webp[0]`, '-alpha', 'extract', '-format', '%[fx:mean]', 'info:']);
    const a = parseFloat(stdout);
    const k = a < 0.995 ? 's' : 'm';
    if (k !== it.k) { it.k = k; changed++; }
    if (k === 's') stickers++;
  } catch {}
}
await fs.writeFile(ROOT + '/data.json', JSON.stringify(d));
console.log('changed', changed, 'stickers', stickers, 'of', d.items.length);
