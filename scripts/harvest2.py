#!/usr/bin/env python3
"""Meowkit harvest v2 — GIPHY search pages, id + title in one request.

Each search page carries about 25 gifs, and every <img> on it has the gif id in
its src and GIPHY's own title in its alt. So one request per query yields 25
titled candidates, no per-id oEmbed round trip.

A candidate is kept only if its own title names a cat (or a named meme cat).
Nothing is invented: the title is GIPHY's, the mood comes from the query family
that found it, the tags come from the query and the title words.

Resumable: state lives in data/harvest-items.json (id -> item) and
data/harvest-queries.json (queries already walked).

Usage: python3 scripts/harvest2.py [--budget 600] [--target 12000] [--threads 4]
"""
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = '/workspace/meowkit'
DATA = os.path.join(ROOT, 'data')
ITEMS_F = os.path.join(DATA, 'harvest-items.json')
DONE_F = os.path.join(DATA, 'harvest-queries.json')
UA = ('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/122.0 Safari/537.36')

MOODS = ['happy', 'funny', 'love', 'sad', 'angry', 'sleepy', 'confused', 'hype',
         'reaction', 'cute', 'memes', 'food', 'travel', 'money', 'goals', 'jokes']

# mood -> seed phrases. Crossed with MODS below.
SEEDS = {
    'happy': ['happy', 'joy', 'yay', 'celebrate', 'good mood', 'smile', 'excited', 'cheer', 'proud', 'winning', 'sunshine', 'weekend'],
    'funny': ['funny', 'derp', 'silly', 'fail', 'lol', 'weird', 'chaos', 'goofy', 'cringe', 'oops', 'nope', 'bruh', 'awkward', 'confused'],
    'love': ['love', 'heart', 'kiss', 'cuddle', 'hug', 'crush', 'valentine', 'affection', 'missing you', 'romantic'],
    'sad': ['sad', 'cry', 'tears', 'alone', 'miss you', 'sorry', 'upset', 'depressed', 'heartbroken', 'lonely'],
    'angry': ['angry', 'mad', 'grumpy', 'rage', 'hiss', 'annoyed', 'furious', 'done', 'judging', 'side eye'],
    'sleepy': ['sleepy', 'sleep', 'tired', 'nap', 'yawn', 'bed', 'morning', 'monday', 'eepy', 'lazy', 'cozy'],
    'confused': ['confused', 'what', 'huh', 'thinking', 'wait', 'unsure', 'really', 'idk', 'no idea', 'blink'],
    'hype': ['dance', 'dancing', 'party', 'vibing', 'zoomies', 'lets go', 'hype', 'energy', 'excited', 'birthday', 'congrats'],
    'reaction': ['reaction', 'yes', 'no', 'ok', 'thumbs up', 'please', 'thanks', 'shrug', 'same', 'literally', 'mood', 'hi', 'bye', 'sorry', 'nod', 'wave'],
    'cute': ['cute', 'kitten', 'kitty', 'blep', 'paws', 'tiny', 'fluffy', 'purr', 'baby', 'adorable', 'smol', 'sweet'],
    'memes': ['meme', 'text meme', 'meme face', 'caption', 'shitpost', 'screaming', 'bonk', 'sus', 'based', 'cursed'],
    'food': ['food', 'pizza', 'sushi', 'ramen', 'burger', 'snack', 'hungry', 'eating', 'chicken', 'fish', 'milk', 'treat', 'chocolate', 'noodles', 'biryani', 'coffee', 'chai'],
    'travel': ['travel', 'trip', 'vacation', 'airport', 'suitcase', 'passport', 'beach', 'road trip', 'flight', 'holiday', 'hotel', 'tourist'],
    'money': ['money', 'cash', 'rich', 'broke', 'budget', 'salary', 'payday', 'shopping', 'expensive', 'bills', 'rent', 'tax'],
    'goals': ['goals', 'gym', 'workout', 'study', 'exam', 'deadline', 'office', 'work', 'focus', 'productivity', 'monday work', 'motivation', 'grind'],
    'jokes': ['joke', 'pun', 'laugh', 'lmao', 'haha', 'silly joke', 'dad joke', 'comedy', 'hehe', 'giggle'],
}
MODS = ['cat', 'cat meme', 'cat reaction', 'cat sticker', 'cat gif', 'kitten', 'kitty',
        'cat face', 'funny cat', 'cat vibes', 'chonky cat', 'orange cat', 'black cat',
        'cute cat', 'cat moment', 'white cat', 'tabby cat', 'sleepy cat']

BREEDS = ['maine coon', 'ragdoll', 'bengal', 'siamese', 'persian', 'sphynx', 'scottish fold',
          'british shorthair', 'russian blue', 'calico', 'tuxedo', 'tortoiseshell', 'tabby',
          'munchkin', 'siberian', 'abyssinian', 'birman', 'norwegian forest', 'devon rex',
          'manx', 'burmese', 'chartreux', 'exotic shorthair', 'american shorthair']
ACTIONS = ['jumping', 'sneezing', 'eating', 'sleeping', 'loafing', 'kneading', 'drinking',
           'hunting', 'hiding', 'stretching', 'yawning', 'scratching', 'chirping', 'trilling',
           'biting', 'hissing', 'purring', 'blinking', 'licking', 'climbing', 'falling',
           'sliding', 'running', 'sitting', 'staring', 'head tilt', 'blep', 'mlem', 'bap']
OBJECTS = ['box', 'laptop', 'keyboard', 'christmas', 'halloween', 'birthday', 'rain',
           'snow', 'water', 'mirror', 'window', 'couch', 'blanket', 'plant', 'book',
           'phone', 'cup', 'bowl', 'bag', 'yarn', 'balloon', 'cake', 'candle', 'gift']
NAMED = ['grumpy cat', 'pusheen', 'smudge the cat', 'polite cat', 'screaming cat',
         'thurston waffles', 'bongo cat', 'cat vibing', 'woman yelling at cat',
         'nyan cat', 'lil bub', 'nala cat', 'chipi chipi cat', 'hehe cat', 'bingus',
         'sad cat dance', 'cat no banana', 'long cat', 'business cat', 'keyboard cat',
         'narwhal cat', 'stray cat', 'vibing cat', 'dancing cat', 'singing cat',
         'el gato', 'gato meme', 'neko cat', 'kedi', 'kucing lucu', 'chat mignon']
EXTRA = ['cat', 'cats', 'cat sticker', 'cat stickers', 'cat gif', 'cat memes', 'kitten',
         'kittens', 'kitty', 'meow', 'purr', 'feline', 'cat compilation', 'cat fail',
         'cat funny video', 'cat tiktok', 'cat reel', 'cat whatsapp sticker',
         'sticker pack cat', 'transparent cat sticker', 'cat emoji', 'anime cat',
         'cartoon cat', 'cat drawing', 'cat illustration', 'cat png', 'cat wallpaper']

BREED_WORDS = ['tabby', 'calico', 'tortoiseshell', 'tuxedo cat', 'maine coon',
               'ragdoll', 'siamese', 'sphynx', 'bengal cat', 'munchkin cat',
               'persian cat', 'scottish fold', 'british shorthair', 'russian blue',
               'manx', 'birman', 'burmese', 'abyssinian', 'siberian cat']
CAT_WORDS = ['cat', 'cats', 'kitten', 'kittens', 'kitty', 'kitties', 'meow', 'meows',
             'purr', 'purring', 'feline', 'puss', 'pussycat', 'mew', 'mewing', 'neko',
             'gato', 'gata', 'chat', 'chatte', 'kedi', 'kucing', 'katt', 'katze',
             'poes', 'miau', 'miaou', 'miao', 'kot', 'kotek', 'kissa', 'pisica', 'mačka']
NAMED_WORDS = ['grumpy cat', 'pusheen', 'smudge', 'polite cat', 'screaming cat',
               'thurston', 'bongo cat', 'nyan', 'lil bub', 'nala cat', 'chipi',
               'bingus', 'hehe cat', 'long cat', 'business cat', 'keyboard cat',
               'vibing cat', 'sad cat', 'el gato', 'gato']
DOG_WORDS = ['dog', 'dogs', 'puppy', 'puppies', 'pup', 'corgi', 'husky', 'pug',
             'retriever', 'bulldog', 'chihuahua', 'shiba', 'labrador', 'beagle',
             'dachshund', 'poodle', 'terrier', 'dalmatian', 'woof', 'bark', 'doggo',
             'puppo', 'rottweiler', 'doberman', 'spaniel', 'schnauzer', 'maltese']
STOP = {'gif', 'gifs', 'by', 'find', 'share', 'on', 'giphy', 'the', 'and', 'a', 'an',
        'of', 'to', 'for', 'with', 'sticker', 'stickers', 'video', 'hd', 'clips',
        'clip', 'discover', 'explore'}


def words(s):
    return re.findall(r"[a-z0-9']+", (s or '').lower())


def has_word(title, word):
    if ' ' in word:
        return word in title
    return re.search(r'(?<![a-z])' + re.escape(word) + r'(?![a-z])', title) is not None


def build_queries():
    out = []
    seen = set()

    def add(q, mood):
        q = ' '.join(q.split()).lower()
        if q and q not in seen:
            seen.add(q)
            out.append((q, mood))

    for mood, seeds in SEEDS.items():
        for s in seeds:
            for m in MODS:
                add('%s %s' % (s, m), mood)
    for b in BREEDS:
        for m in ('cat', 'kitten', 'cat sticker', 'cat gif', 'cat meme'):
            add('%s %s' % (b, m), 'cute')
    for a in ACTIONS:
        for m in ('cat', 'kitten', 'cat sticker'):
            add('%s %s' % (a, m), 'funny')
    for o in OBJECTS:
        for m in ('cat', 'kitten', 'cat meme'):
            add('%s %s' % (o, m), 'memes')
    for n in NAMED:
        for suffix in ('', ' gif', ' sticker', ' meme'):
            add(n + suffix, 'memes')
    for e in EXTRA:
        add(e, 'cute')
    # subject x subject, so the new collections are not just one word wide
    for s, mood in (('pizza', 'food'), ('sushi', 'food'), ('noodles', 'food'),
                    ('cake', 'food'), ('ice cream', 'food'), ('treat', 'food'),
                    ('airport', 'travel'), ('beach', 'travel'), ('suitcase', 'travel'),
                    ('road trip', 'travel'), ('vacation', 'travel'),
                    ('money', 'money'), ('shopping', 'money'), ('broke', 'money'),
                    ('gym', 'goals'), ('study', 'goals'), ('exam', 'goals'),
                    ('office', 'goals'), ('deadline', 'goals'),
                    ('pun', 'jokes'), ('joke', 'jokes'), ('laughing', 'jokes')):
        for m in ('cat', 'kitten', 'kitty', 'cat sticker', 'cat gif', 'cat meme', 'cat reaction'):
            add('%s %s' % (s, m), mood)
            add('cat %s %s' % (s, m.split()[-1]) if m != 'cat' else 'cat %s' % s, mood)
    random.Random(7).shuffle(out)
    return out


def fetch(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'user-agent': UA,
                                                       'accept-language': 'en-US,en;q=0.9'})
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.read().decode('utf-8', 'ignore')
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504):
                time.sleep(1.5 * (i + 1))
                continue
            return None
        except Exception:
            time.sleep(0.8 * (i + 1))
    return None


def parse(html):
    """(id, giphy title) pairs, in page order, from the img tags."""
    out = []
    for tag in re.findall(r'<img[^>]*>', html):
        alt = re.search(r'alt="([^"]*)"', tag)
        src = re.search(r'src="([^"]*)"', tag)
        if not (alt and src):
            continue
        m = re.search(r'/media/v1\.[^/]+/([A-Za-z0-9]{6,})/', src.group(1))
        if not m:
            continue
        t = alt.group(1).replace('&amp;', '&').replace('&#39;', "'").replace('&quot;', '"')
        t = re.sub(r'\s+GIF\b.*$', '', t).strip()
        t = re.sub(r'\s*-\s*Find\s*&\s*Share on GIPHY\s*$', '', t).strip()
        if t and t.lower() != 'giphy logo':
            out.append((m.group(1), t))
    return out


def title_ok(title):
    low = title.lower()
    if any(has_word(low, w) for w in NAMED_WORDS):
        return True
    if any(has_word(low, w) for w in CAT_WORDS):
        return True
    if any(has_word(low, w) for w in BREED_WORDS):
        return True
    return False


def tags_for(q, mood, title):
    tags = [mood]
    for w in words(q) + words(title):
        if len(w) < 3 or w in STOP or w in tags:
            continue
        tags.append(w)
        if len(tags) >= 12:
            break
    return tags


def main():
    args = sys.argv[1:]

    def arg(name, default):
        return type(default)(args[args.index('--' + name) + 1]) if '--' + name in args else default

    budget = arg('budget', 600)
    target = arg('target', 12000)
    threads = arg('threads', 4)
    start = time.time()

    items = {}
    if os.path.exists(ITEMS_F):
        with open(ITEMS_F) as f:
            items = json.load(f)
    done = set()
    if os.path.exists(DONE_F):
        with open(DONE_F) as f:
            done = set(json.load(f))

    queries = [(q, m) for q, m in build_queries() if q not in done]
    print('items %d, queries left %d' % (len(items), len(queries)), flush=True)
    if not queries:
        return

    def work(qm):
        q, mood = qm
        slug = re.sub(r'\s+', '-', q)
        html = fetch('https://giphy.com/search/' + urllib.parse.quote(slug))
        time.sleep(random.uniform(0.1, 0.35))
        if html is None:
            return q, mood, None
        return q, mood, parse(html)

    added = kept = 0
    batch = []
    with ThreadPoolExecutor(max_workers=threads) as pool:
        for q, mood, pairs in pool.map(work, queries):
            if pairs is None:
                continue
            batch.append(q)
            for gid, title in pairs:
                if gid in items or not title_ok(title):
                    continue
                items[gid] = {
                    'id': gid, 't': title, 'c': mood, 'tags': tags_for(q, mood, title),
                    'q': q, 'by': 'GIPHY',
                    'u': 'https://giphy.com/gifs/' + gid,
                    's': 'https://media.giphy.com/media/%s/200w.webp' % gid,
                    'f': 'https://media.giphy.com/media/%s/giphy.webp' % gid,
                }
                added += 1
            done.add(q)
            kept += 1
            if kept % 50 == 0:
                with open(ITEMS_F, 'w') as f:
                    json.dump(items, f)
                with open(DONE_F, 'w') as f:
                    json.dump(sorted(done), f)
                print('  %d queries, %d kept, items %d, %.0fs'
                      % (kept, added, len(items), time.time() - start), flush=True)
            if len(items) >= target or time.time() - start > budget:
                break

    with open(ITEMS_F, 'w') as f:
        json.dump(items, f)
    with open(DONE_F, 'w') as f:
        json.dump(sorted(done), f)
    print('done: %d queries walked, %d new items, %d total harvest items, %.0fs'
          % (kept, added, len(items), time.time() - start))


if __name__ == '__main__':
    main()
