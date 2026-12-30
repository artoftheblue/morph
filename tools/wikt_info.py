import multiprocessing as mp
import subprocess
import sys

S = sys.argv[1]
sys.path.insert(0, S + '/pylib')
import orjson

SKIP = {'form-of', 'obsolete', 'misspelling', 'nonstandard', 'pronunciation-spelling', 'no-gloss'}
MARK = {'archaic', 'dated', 'rare', 'dialectal', 'historical', 'informal', 'slang', 'colloquial', 'vulgar', 'offensive',
        'derogatory', 'formal', 'literary', 'humorous', 'US', 'UK', 'Australia', 'Scotland', 'figuratively', 'plural-only'}

PHRASES = {w for w in (orjson.loads(l)[0] for l in open(sys.argv[4], 'rb')) if ' ' in w} if len(sys.argv) > 4 else set()


def ipa(sounds):
    out = {}
    for s in sounds:
        x, tags = s.get('ipa'), set(s.get('tags', []))
        if not x or not x.startswith('/'):
            continue
        british, american = tags & {'Received-Pronunciation', 'UK', 'British'}, tags & {'General-American', 'US'}
        if british and american:
            out.setdefault('any', x)
        elif british:
            out.setdefault('uk', x)
        elif american:
            out.setdefault('us', x)
        elif not tags:
            out.setdefault('any', x)
        else:
            out.setdefault('other', x)
    return out


def work(block):
    out = []
    for line in block.split(b'\n'):
        if not line:
            continue
        e = orjson.loads(line)
        if e.get('lang_code') != 'en' or ' ' in e['word'].strip() and e['word'] not in PHRASES:
            continue
        senses = []
        for s in e.get('senses', []):
            tags = set(s.get('tags', []))
            g = s.get('glosses')
            if not g or tags & SKIP:
                continue
            ex = [x['text'] for x in s.get('examples', []) if x.get('text') and x.get('type') == 'example' and 'collocation' not in x.get('tags', []) and len(x['text']) < 110]
            syn = [x['word'] for x in s.get('synonyms', []) if not x.get('tags') and len(x['word']) < 24]
            senses.append([g[-1], g[0] if len(g) > 1 else '', sorted(tags & MARK), ex[:1], syn[:6]])
        syn = [x['word'] for x in e.get('synonyms', []) if len(x['word']) < 24][:6]
        sound = ipa(e.get('sounds', []))
        if senses or sound:
            out.append(orjson.dumps([e['word'], e.get('pos', ''), senses[:8], sound, syn]))
    return b'\n'.join(out) + b'\n' if out else b''


def blocks(f, size=1 << 23):
    rest = b''
    while True:
        b = f.read(size)
        if not b:
            break
        cut = b.rfind(b'\n')
        if cut < 0:
            rest += b
            continue
        yield rest + b[:cut]
        rest = b[cut + 1:]
    if rest:
        yield rest


if __name__ == '__main__':
    src, dst = sys.argv[2:4]
    z = subprocess.Popen(['gzip', '-dc', src], stdout=subprocess.PIPE)
    with mp.Pool(5) as pool, open(dst, 'wb') as o:
        for r in pool.imap(work, blocks(z.stdout)):
            o.write(r)
