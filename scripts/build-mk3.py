#!/usr/bin/env python3
"""Build the publishable meowkit bundle from the verified index.

Reads data/index-v2.json (title-verified) and removes every id recorded in the
eyeball pass (drops-v2.json). Writes cats-<n>.json shards at 800 per page and a
meta.json whose per-collection counts come from the surviving items. items-<n>.json
is written alongside so scripts/packs.mjs can build packs.json from the same pool.

Usage: python3 scripts/build-mk3.py [outdir]
"""
import json
import os
import sys
import collections

ROOT = '/workspace/meowkit'
ORDER = ['happy', 'funny', 'love', 'sad', 'angry', 'sleepy', 'confused', 'hype',
         'reaction', 'cute', 'memes', 'food', 'travel', 'money', 'goals', 'jokes', 'desi']
NAMES = {
    'happy': ('Happy', 'Pure joy, tiny celebrations.'),
    'funny': ('Funny', 'Derp, chaos and perfect timing.'),
    'love': ('Love', 'Hearts, cuddles and slow blinks.'),
    'sad': ('Sad', 'For the small and big feelings.'),
    'angry': ('Angry', 'Grumpy, hissy, absolutely done.'),
    'sleepy': ('Sleepy', 'Naps, yawns and Monday mornings.'),
    'confused': ('Confused', 'Head tilt, zero answers.'),
    'hype': ('Hype', 'Dancing, zoomies, let us go.'),
    'reaction': ('Reactions', 'Yes, no, ok and everything else.'),
    'cute': ('Cute', 'Kittens, bleps and little paws.'),
    'memes': ('Meme cats', 'The ones with text on them.'),
    'food': ('Food', 'Eating, snacking, begging at the table.'),
    'travel': ('Travel', 'Trips, carriers, window seats.'),
    'money': ('Money', 'Payday, broke, send funds.'),
    'goals': ('Goals', 'Grind, win, look rich doing it.'),
    'jokes': ('Jokes', 'Laugh, troll, chaos in the group chat.'),
    'desi': ('Desi cats', 'Indian cat memes, in our language.'),
}
PER = 800


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else '/downloads/deploy-mk3'
    os.makedirs(out, exist_ok=True)

    idx = json.load(open(os.path.join(ROOT, 'data', 'index-v2.json')))
    drop_ids = {x['id'] for x in json.load(open(os.path.join(ROOT, 'drops-v2.json')))}
    old_drops = {x['id'] for x in json.load(open(os.path.join(ROOT, 'drops.json')))}
    drop_ids |= old_drops

    seen = set()
    kept = []
    hits = 0
    for it in idx:
        i = it.get('id')
        if not i or i in seen:
            continue
        seen.add(i)
        if i in drop_ids:
            hits += 1
            continue
        kept.append(it)

    for f in os.listdir(out):
        if f.endswith('.json'):
            os.remove(os.path.join(out, f))

    pages = []
    for n in range(0, len(kept), PER):
        chunk = kept[n:n + PER]
        name = 'cats-%d.json' % len(pages)
        json.dump(chunk, open(os.path.join(out, name), 'w'), separators=(',', ':'))
        json.dump(chunk, open(os.path.join(out, 'items-%d.json' % len(pages)), 'w'), separators=(',', ':'))
        pages.append(name)

    by = collections.defaultdict(list)
    for it in kept:
        by[it['c']].append(it)

    cols = []
    for cid in ORDER:
        items = by.get(cid, [])
        if not items:
            continue          # a mood with nothing verified never ships an empty tab
        thumbs = [x['s'] for x in items[:4]]
        cols.append({'id': cid, 'name': NAMES[cid][0], 'blurb': NAMES[cid][1],
                     'count': len(items), 'thumbs': thumbs, 'cover': thumbs[0]})

    meta = {'generatedAt': '2026-12-27', 'total': len(kept), 'perPage': PER,
            'pages': pages, 'collections': cols}
    json.dump(meta, open(os.path.join(out, 'meta.json'), 'w'), separators=(',', ':'))

    print('index %d, dropped by eyeball %d, kept %d, pages %d'
          % (len(idx), hits, len(kept), len(pages)))
    for c in cols:
        print('  %-9s %d' % (c['id'], c['count']))
    print('sum', sum(c['count'] for c in cols))


if __name__ == '__main__':
    main()
