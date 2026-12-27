#!/usr/bin/env python3
"""Contact sheets for the meowkit eyeball pass, v2.

Draws only the items that are NEW since the last published index (so the sheets
cover what nobody has looked at yet), mood by mood, using the thumbnails already
on disk. 13 columns at 96px, 14 rows per sheet.

usage: python3 scripts/sheets3.py [--all]
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

BASE = '/workspace/meowkit'
TH = BASE + '/thumbs'
OUT = BASE + '/sheets'
CELL, COLS, ROWS, PAD = 96, 13, 14, 2
os.makedirs(OUT, exist_ok=True)

items = json.load(open(BASE + '/data/index-v2.json'))
live = []
for i in range(6):
    p = '/tmp/live-meowkit-%d.json' % i
    if os.path.exists(p):
        live += json.load(open(p))
old = {x['id'] for x in live}
allflag = '--all' in sys.argv

by_mood = {}
for it in items:
    if not allflag and it['id'] in old:
        continue
    by_mood.setdefault(it['c'], []).append(it)

font = ImageFont.load_default()
per = ROWS * COLS
total = 0
for mood in sorted(by_mood):
    sel = by_mood[mood]
    for ci in range(0, len(sel), per):
        chunk = sel[ci:ci + per]
        rows = (len(chunk) + COLS - 1) // COLS
        sheet = Image.new('RGB', (COLS * (CELL + PAD), rows * (CELL + PAD)), (255, 247, 239))
        d = ImageDraw.Draw(sheet)
        mapping = []
        for k, it in enumerate(chunk):
            x = (k % COLS) * (CELL + PAD)
            y = (k // COLS) * (CELL + PAD)
            p = os.path.join(TH, it['id'] + '.webp')
            if os.path.exists(p):
                try:
                    im = Image.open(p).convert('RGB')
                    im.thumbnail((CELL, CELL))
                    sheet.paste(im, (x + (CELL - im.width) // 2, y + (CELL - im.height) // 2))
                except Exception:
                    pass
            d.text((x + 2, y + 2), str(k), fill=(200, 0, 0))
            mapping.append({'n': k, 'id': it['id'], 't': it['t']})
        name = '%s/new-%s-%d' % (OUT, mood, ci // per)
        sheet.save(name + '.png')
        json.dump(mapping, open(name + '.json', 'w'))
        total += 1
        print(name + '.png', len(chunk))
print('sheets', total, 'items', sum(len(v) for v in by_mood.values()))
