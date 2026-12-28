import sys, gzip, subprocess, multiprocessing as mp
S = sys.argv[1]
sys.path.insert(0, S + '/pylib')
import orjson
ETY = {'af','affix','prefix','pre','suffix','suf','confix','con','compound','com','surf','surface analysis','infix','univerbation','univ','com+','af+','suffix+','prefix+','compound+','blend','back-form','back-formation','bf','clipping','inh','der','bor'}
KEEP = ETY - {'inh','der','bor'}
POS = {'noun','verb','adj','adv','name','suffix','prefix','pron','det','num','intj','prep','conj','interfix','infix','contraction','particle'}
def work(lines):
    out = []
    for l in lines:
        e = orjson.loads(l)
        p = e.get('pos')
        if p not in POS or e.get('lang_code') != 'en': continue
        t = []
        for x in e.get('etymology_templates', []):
            if x['name'] in KEEP and x['args'].get('1') == 'en':
                a = x['args']
                t.append([x['name'], [a.get(str(i), '') for i in range(2, 9) if a.get(str(i))]])
        f = [[x['form'], x.get('tags', [])] for x in e.get('forms', []) if x.get('form') and 'table-tags' not in x.get('tags', []) and 'inflection-template' not in x.get('tags', [])]
        s = []
        for g in e.get('senses', []):
            s.append([g.get('tags', []), [y.get('word') for y in g.get('form_of', [])], [y.get('word') for y in g.get('alt_of', [])]])
        out.append(orjson.dumps([e['word'], p, e.get('etymology_number', 0), t, f, s]) + b'\n')
    return b''.join(out)
def chunks(f, n=4000):
    b = []
    for l in f:
        b.append(l)
        if len(b) == n: yield b; b = []
    if b: yield b
if __name__ == '__main__':
    z = subprocess.Popen(['gzip', '-dc', S + '/wiktionary/english.jsonl.gz'], stdout=subprocess.PIPE, bufsize=1 << 22)
    with mp.Pool(int(sys.argv[2])) as pool, open(S + '/wiktionary/filtered.jsonl', 'wb') as o:
        for r in pool.imap(work, chunks(z.stdout), chunksize=1): o.write(r)
