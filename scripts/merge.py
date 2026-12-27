#!/usr/bin/env python3
"""Rebuild the merged meowkit index from the live index, the earlier harvested
collections and the new harvest pool. Title gate only; the eyeball pass runs on
top of this and drops ids that are recorded in drops.json.

Usage: python3 scripts/merge.py [--out data/index-v2.json]
"""
import collections
import importlib.util
import json
import os
import sys

ROOT = '/workspace/meowkit'
DATA = os.path.join(ROOT, 'data')
spec = importlib.util.spec_from_file_location('h', os.path.join(ROOT, 'scripts', 'harvest2.py'))
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)

ORDER = ['happy', 'funny', 'love', 'sad', 'angry', 'sleepy', 'confused', 'hype',
         'reaction', 'cute', 'memes', 'food', 'travel', 'money', 'goals', 'jokes', 'desi']


def load_live():
    live = []
    for i in range(6):
        p = '/tmp/live-meowkit-%d.json' % i
        if os.path.exists(p):
            live += json.load(open(p))
    return live


def main():
    out = DATA + '/index-v2.json'
    if '--out' in sys.argv:
        out = sys.argv[sys.argv.index('--out') + 1]
    drops = {x['id']: x for x in json.load(open(os.path.join(ROOT, 'drops.json')))}
    merged = {x['id']: x for x in load_live() if x['id'] not in drops}
    base = len(merged)

    rejected = []
    for it in json.load(open(os.path.join(DATA, 'new-items.json'))):
        if it['id'] in merged or it['id'] in drops:
            continue
        if not h.title_ok(it['t']):
            rejected.append({'id': it['id'], 't': it['t'], 'src': 'new-items'})
            continue
        merged[it['id']] = it

    added = 0
    for gid, it in json.load(open(os.path.join(DATA, 'harvest-items.json'))).items():
        if gid in merged or gid in drops:
            continue
        merged[gid] = it
        added += 1

    counts = collections.Counter(v['c'] for v in merged.values())
    json.dump(list(merged.values()), open(out, 'w'))
    json.dump(rejected, open(os.path.join(DATA, 'title-rejected.json'), 'w'), indent=1)
    print('base %d, harvest added %d, title-rejected %d, total %d'
          % (base, added, len(rejected), len(merged)))
    for k in ORDER:
        print('  %-9s %d' % (k, counts.get(k, 0)))
    print('sum', sum(counts.values()))


if __name__ == '__main__':
    main()
