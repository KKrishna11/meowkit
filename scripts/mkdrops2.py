#!/usr/bin/env python3
"""Record eyeball-pass drops for the new contact sheets.

stdin: {"new-memes-0": {"3": "a dog", "14": "a person"}, ...}
Cells come from /workspace/meowkit/sheets/<sheet>.json (n -> id/title).
Merges into /workspace/meowkit/drops-v2.json keyed by gif id.
"""
import json
import os
import sys

BASE = '/workspace/meowkit'
OUT = os.path.join(BASE, 'drops-v2.json')

drops = {}
if os.path.exists(OUT):
    drops = {d['id']: d for d in json.load(open(OUT))}

payload = json.load(sys.stdin)
added = 0
for sheet, cells in payload.items():
    mp = os.path.join(BASE, 'sheets', sheet + '.json')
    if not os.path.exists(mp):
        print('no mapping for', sheet)
        continue
    m = {c['n']: c for c in json.load(open(mp))}
    for cell, why in cells.items():
        c = m.get(int(cell))
        if not c:
            print('  bad cell', sheet, cell)
            continue
        if c['id'] not in drops:
            added += 1
        drops[c['id']] = {'id': c['id'], 't': c['t'], 'why': why, 'src': '%s#%s' % (sheet, cell)}
json.dump(list(drops.values()), open(OUT, 'w'), indent=1)
print('recorded %d new, %d total drops' % (added, len(drops)))
