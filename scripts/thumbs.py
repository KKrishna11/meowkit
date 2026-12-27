#!/usr/bin/env python3
"""Download 200w thumbnails for the merged index so contact sheets can be drawn.

Resumable: skips ids that already have a file. Thumbs live in /workspace/meowkit/thumbs.
Usage: python3 scripts/thumbs.py [--budget 100] [--threads 12]
"""
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = '/workspace/meowkit'
TH = os.path.join(ROOT, 'thumbs')
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/122.0 Safari/537.36')


def main():
    args = sys.argv[1:]
    budget = int(args[args.index('--budget') + 1]) if '--budget' in args else 100
    threads = int(args[args.index('--threads') + 1]) if '--threads' in args else 12
    src = args[args.index('--index') + 1] if '--index' in args else os.path.join(ROOT, 'data', 'index-v2.json')
    os.makedirs(TH, exist_ok=True)
    items = json.load(open(src))
    todo = [it for it in items if not os.path.exists(os.path.join(TH, it['id'] + '.webp'))]
    print('items %d, missing thumbs %d' % (len(items), len(todo)), flush=True)
    start = time.time()
    ok = bad = 0

    def get(it):
        url = it.get('s') or ('https://media.giphy.com/media/%s/200w.webp' % it['id'])
        try:
            req = urllib.request.Request(url, headers={'user-agent': UA})
            with urllib.request.urlopen(req, timeout=20) as r:
                b = r.read()
            if len(b) < 200:
                return False
            with open(os.path.join(TH, it['id'] + '.webp'), 'wb') as f:
                f.write(b)
            return True
        except Exception:
            return False

    with ThreadPoolExecutor(max_workers=threads) as pool:
        for it, good in zip(todo, pool.map(get, todo)):
            if good:
                ok += 1
            else:
                bad += 1
            if (ok + bad) % 500 == 0:
                print('  %d done (%d ok, %d failed), %.0fs' % (ok + bad, ok, bad, time.time() - start), flush=True)
            if time.time() - start > budget:
                break
    print('done: %d ok, %d failed, %.0fs' % (ok, bad, time.time() - start))


if __name__ == '__main__':
    main()
