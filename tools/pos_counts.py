import collections
import os
import re
import sys

S = sys.argv[1]
KIND = [(re.compile(p), k) for p, k in (
    (r'^(fw-|nil)', ''), (r'^np', ''), (r'^(nn|nr)', 'n'), (r'^(vb|be|do|hv|md)', 'v'), (r'^(jj|ap|od)', 'a'), (r'^(rb|rn|rp|ql|wrb)', 'r'),
    (r'^(in|cc|cs|pp|pn|dt|at|ab|uh|wd|wp|wq|to|ex|cd|\*)', 'x'))]
count = collections.defaultdict(collections.Counter)
folder = f'{S}/brown/brown'
for name in sorted(os.listdir(folder)):
    if not re.match(r'^c[a-r]\d\d$', name):
        continue
    for token in open(f'{folder}/{name}', encoding='latin-1').read().split():
        w, _, tag = token.rpartition('/')
        if not w or '+' in tag:
            continue
        kind = next((k for p, k in KIND if p.match(tag)), '')
        if kind and re.match(r"^[A-Za-z][A-Za-z'-]*$", w):
            count[w.lower()][kind] += 1
with open(f'{S}/brown/pos.tsv', 'w') as out:
    for w in sorted(count):
        out.write(w + '\t' + ' '.join(f'{k}{n}' for k, n in count[w].most_common()) + '\n')
print(len(count))
