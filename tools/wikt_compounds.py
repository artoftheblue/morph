import multiprocessing as mp
import re
import subprocess
import sys

S = sys.argv[1]
sys.path.insert(0, S + '/pylib')
import orjson

SUM = re.compile(r"([A-Za-zÀ-ɏ'\-]+)(?: \([^()]*\))? \+ ([A-Za-zÀ-ɏ'\-]+)(?: \([^()]*\))?(?: \+ ([A-Za-zÀ-ɏ'\-]+))?")
KIND = re.compile(r'^English (compound terms|terms (?:prefixed|suffixed) with .+|univerbations|blends|.*doublets)$')


def work(lines):
    out = []
    for line in lines:
        if b'"lang_code": "en"' not in line and b'"lang_code":"en"' not in line:
            continue
        e = orjson.loads(line)
        if e.get('lang_code') != 'en' or not e.get('word'):
            continue
        trees = []
        borrowed = False
        for t in e.get('etymology_templates', []):
            a = t['args']
            if t['name'] in ('inh', 'der', 'bor', 'inh+', 'bor+', 'der+', 'lbor', 'learned borrowing', 'onomatopoeic', 'onom'):
                borrowed = True
            if t['name'] == 'etymon' and a.get('1') == 'en':
                trees.append([a.get(str(i), '') for i in range(2, 9) if a.get(str(i))])
        text = re.sub(r'^Etymology tree\n(?:.*\n)*?(?=[A-Z][^\n]*\+|From )', '', e.get('etymology_text') or '')
        sums = [[x for x in m if x] for m in SUM.findall(text)][:2]
        cats = [c if isinstance(c, str) else c.get('name', '') for c in e.get('categories') or []]
        cats += [c if isinstance(c, str) else c.get('name', '') for s in e.get('senses', []) for c in s.get('categories', [])]
        kinds = sorted({c for c in cats if KIND.match(c)})
        senses = [[s.get('tags', []), (s.get('glosses') or [''])[-1][:120]] for s in e.get('senses', [])][:4]
        if trees or sums or kinds or ' ' in e['word'] or '-' in e['word']:
            out.append(orjson.dumps([e['word'], e.get('pos'), trees, sums, kinds, borrowed, senses if ' ' in e['word'] else []]) + b'\n')
    return b''.join(out)


def chunks(f, n=4000):
    batch = []
    for line in f:
        batch.append(line)
        if len(batch) == n:
            yield batch
            batch = []
    if batch:
        yield batch


if __name__ == '__main__':
    z = subprocess.Popen(['gzip', '-dc', S + '/wiktionary/english.jsonl.gz'], stdout=subprocess.PIPE, bufsize=1 << 22)
    with mp.Pool(int(sys.argv[2])) as pool, open(S + '/wiktionary/compounds.jsonl', 'wb') as o:
        for r in pool.imap(work, chunks(z.stdout), chunksize=1):
            o.write(r)
