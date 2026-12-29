import collections
import gc
import os
import json
import re
import sys

SRC, IRREGULAR, OUT = sys.argv[1:4]
sys.path.insert(0, f'{SRC}/pylib')
from rapidfuzz.distance import Indel

TOKEN = re.compile(r"^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'\-]*$")
ITEM = re.compile(r"^-?[A-Za-zÀ-ɏ'][A-Za-zÀ-ɏ'\-]*$")
BRITISH = {'UK', 'Commonwealth', 'British', 'Australia', 'Ireland', 'New-Zealand', 'Canada'}
DEAD = {'obsolete', 'misspelling', 'nonstandard', 'pronunciation-spelling'}
OFFENSIVE = {'slur', 'ethnic'}
WEAK = {'archaic', 'obsolete', 'nonstandard', 'dialectal', 'alternative', 'dated', 'misspelling', 'proscribed',
        'pronunciation-spelling', 'humorous', 'hypercorrect', 'rare', 'colloquial', 'informal', 'slang', 'uncommon',
        'poetic', 'eye-dialect', 'error-unknown-tag', 'abbreviation', 'Internet', 'Scotland', 'Northumbria',
        'African-American-Vernacular', 'Southern-US', 'Early-Modern', 'suppletive', 'in-compounds', 'jocular'}
SKIP_FORM = {'archaic', 'dialectal', 'colloquial', 'obsolete', 'misspelling', 'nonstandard', 'pronunciation-spelling', 'eye-dialect', 'error-unknown-tag'}
POS = {'noun': 'n', 'name': 'n', 'verb': 'v', 'adj': 'a', 'adv': 'r'}
TAGS = {'NN': 'n', 'VB': 'v', 'JJ': 'a', 'RB': 'r', 'minor': 'x'}
FULL = {'af', 'affix', 'surf', 'surface analysis', 'af+', 'compound', 'com', 'com+', 'compound+', 'univ', 'univerbation'}
FADED = {'archaic', 'obsolete', 'dialectal', 'nonce-word', 'rare'}
CLOSED = {
    'be': {'s3': ['is', 'am', 'are'], 'ing': ['being'], 'ed': ['was', 'were'], 'en': ['been']},
    'have': {'s3': ['has'], 'ing': ['having'], 'ed': ['had'], 'en': ['had']},
    'do': {'s3': ['does'], 'ing': ['doing'], 'ed': ['did'], 'en': ['done']},
    'can': {'s3': ['cans'], 'ing': ['canning'], 'ed': ['could', 'canned'], 'en': ['canned']},
    'will': {'s3': ['wills'], 'ing': ['willing'], 'ed': ['would', 'willed'], 'en': ['willed']},
    'may': {'ed': ['might']},
    'shall': {'ed': ['should']},
    'must': {}, 'ought': {}, 'might': {}, 'could': {}, 'would': {}, 'should': {},
}
CONTRACTIONS = {
    "-n't": "do does did is are was were has have had would could should must might need ought dare",
    "-'ll": "I you he she it we they that there who what this",
    "-'ve": "I you we they would could should might must who",
    "-'re": "you we they who what there",
    "-'d": "I you he she it we they who that there",
    "-'m": "I",
    "+'s": "it he she that there who what where when how here let one",
}
IRREGULAR_CONTRACTIONS = {"can't": ['can', "-n't"], "won't": ['will', "-n't"], "shan't": ['shall', "-n't"]}
WHOLE = set('''study student studio chicken unit union history punish testimony burger candidate legacy ambulance ben don
    peter pete tony clothes station company testify fabulous minister ministry corner number summer winter master sister
    brother father mother daughter butter letter matter better river finger dinner paper power tower flower shower
    pepper bitter clever never ever over under after'''.split())
FIXED = {
    'nevertheless': ['never', 'the', 'less'], 'nonetheless': ['none', 'the', 'less'], 'website': ['web', 'site'],
    'neighborhood': ['neighbor', '-hood'], 'neighbourhood': ['neighbour', '-hood'], 'mankind': ['man', 'kind'],
    'grandson': ['grand', 'son'], 'handful': ['hand', '-ful'], 'thanksgiving': ['thanks', 'giving'],
    'drunken': ['drunk', '-en'], 'studious': ['study', '-ous'], 'unity': ['unite', '-ity'], 'nowadays': ['now', 'a', 'days'],
}
SLUR = re.compile(r'(?<!s)nigg(?:er|a(?!rd))|faggot|\bkike|\bchink(?:y|ie)s?\b', re.I)
PREFIX_FORMS = {
    'in': 'im il ir en em', 'co': 'con com col cor', 'a': 'ad ac af ag al an ap ar as at ab abs', 'e': 'ex ef ec em en',
    'o': 'ob oc of op', 'su': 'sub suc suf sug sup sus sur', 'sy': 'syn sym syl sys', 'syn': 'sym syl sys', 'intra': 'intro',
    'im': 'in il ir', 'di': 'dis dif', 'dis': 'dif di',
}
SUFFIX_FORMS = {
    'ant': 'ent', 'ent': 'ant', 'ance': 'ence ancy ency', 'ence': 'ance ency ancy', 'ory': 'ary ery ry', 'ary': 'ory ery',
    'able': 'ible ble', 'ible': 'able', 'ious': 'eous uous ous', 'ous': 'ious eous uous', 'ion': 'ation ition tion sion',
    'ity': 'ety ty', 'ty': 'ity', 'er': 'or ar', 'or': 'er our', 'ar': 'er', 'al': 'ial ual', 'ical': 'ic', 'an': 'ian ean',
    'ize': 'ise', 'ise': 'ize', 'cy': 'ancy ency acy',
}
GRAMMATICAL = {'-ing': '+ing', '-ed': '+ed', '-est': '+est'}
MAKING = {'-ification', '-fication', '-ication', '-cation'}
DOUBLED = {
    ('-ate', '-ation'): (1, ['-ion']), ('-ate', '-ator'): (1, ['-or']), ('-able', '-ability'): (1, ['-ity']), ('-ible', '-ibility'): (1, ['-ity']),
    ('-ic', '-icity'): (1, ['-ity']), ('-ism', '-istic'): (0, ['-ist', '-ic']), ('-ent', '-ence'): (0, ['-ence']), ('-ent', '-ency'): (0, ['-ency']),
    ('-ant', '-ance'): (0, ['-ance']), ('-ant', '-ancy'): (0, ['-ancy']),
}


def norm(s):
    return s.replace('’', "'")


def read_frequency():
    freq = {}
    for line in open(f'{SRC}/freq/en_full.txt', encoding='utf-8'):
        w, c = line.rsplit(' ', 1)
        if int(c) < 3:
            break
        freq[w] = int(c)
    return freq


def clean_item(x):
    x = re.sub(r'<[^>]*>', '', x)
    x = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', x)
    x = norm(x.split('#')[0].strip().lstrip('*'))
    return x if ITEM.match(x) else None


def template_items(name, args):
    items = [clean_item(a) for a in args]
    if name in ('surf', 'surface analysis') and args and args[0].startswith('+'):
        items = items[1:]
    if len(items) < 2 or None in items:
        return None
    bare = [x.strip('-') for x in items]
    if name in FULL:
        return items
    if name in ('suffix', 'suf', 'suffix+'):
        return items[:1] + ['-' + x for x in bare[1:]]
    if name in ('prefix', 'pre', 'prefix+'):
        return [x + '-' for x in bare[:-1]] + items[-1:]
    if name in ('confix', 'con'):
        middle = items[1:-1]
        return [bare[0] + '-'] + middle + ['-' + bare[-1]]
    return None


def similar(items, word):
    joined = ''.join(x.strip('-+^') for x in items).lower()
    w = word.lower().replace('-', '')
    joined = joined.replace('-', '')
    return Indel.normalized_similarity(joined, w)


def plausible(items, word):
    if len(items) < 2 or any(x == word for x in items):
        return False
    return similar(items, word) >= 0.7


def common(a, b):
    n = 0
    while n < min(len(a), len(b)) and a[n] == b[n]:
        n += 1
    return n


def surface(w, items, lex):
    low, out, start, end = w.lower(), list(items), 0, len(w)
    i = 0
    while i < len(out) - 1 and out[i].endswith('-'):
        p, nxt = out[i][:-1], out[i + 1].strip('-^')
        found = None
        for v in sorted([p] + PREFIX_FORMS.get(p, '').split(), key=len, reverse=True):
            if low.startswith(v, start) and common(low[start + len(v):], nxt) >= min(2, len(nxt)):
                found = v
                break
        if not found:
            if not low.startswith(p, start):
                break
            found = p
        out[i] = found + '-'
        start += len(found)
        i += 1
    prefixes = i
    j = len(out) - 1
    while j > prefixes and out[j][0] == '-':
        x = out[j][1:]
        options = [x] + sorted(SUFFIX_FORMS.get(x, '').split(), key=len, reverse=True)
        found = next((v for v in options if low.endswith(v, start, end)), None)
        if not found:
            break
        out[j] = '-' + found
        end -= len(found)
        j -= 1
    roots = [n for n, x in enumerate(out) if x[0] == '^']
    if prefixes and len(roots) == 1 and roots[0] == len(out) - 1 and prefixes == len(out) - 1:
        middle, root = low[start:], out[-1][1:].lower()
        if middle not in (root, root + 's') and len(middle) > 2 and common(middle, root) >= 2:
            out[-1] = '^' + middle
    if len(out) == 2 and len(roots) == 2:
        a, b = (x[1:].lower() for x in out)
        if low.startswith(a) and low[len(a):] != b and low[len(a):] in lex and common(low[len(a):], b) >= 2:
            out[1] = '^' + low[len(a):]
        elif low.endswith(b) and low[:-len(b)] != a and low[:-len(b)] in lex and common(low, a) >= 2:
            out[0] = '^' + low[:-len(b)]
    if out[-1][0] == '-' and end == len(low) - len(out[-1]) + 1:
        stem = low[:end]
        if stem.endswith(('ing', 'ed', 's')) and stem in lex and stem != low:
            return [stem, out[-1]]
    return out


def grammatical(items):
    return [items[0]] + [GRAMMATICAL.get(x, x) for x in items[1:]]


class Lex:
    def __init__(self):
        self.pos = []
        self.forms = {}
        self.segs = []
        self.alt_of = []
        self.linked = set()
        self.offensive = True


def read_wiktionary():
    lex, dead, form_of = {}, set(), collections.defaultdict(list)
    affixes = set()
    for line in open(f'{SRC}/wiktionary/filtered.jsonl', encoding='utf-8'):
        w, p, _, templates, forms, senses = json.loads(line)
        w = norm(w)
        if p in ('suffix', 'prefix', 'infix', 'interfix'):
            if ITEM.match(w.strip('-') or '-'):
                affixes.add(w)
            continue
        if not TOKEN.match(w) or w.endswith('-'):
            continue
        for s in senses:
            if set(s[0]) & BRITISH and 'alt-of' in s[0]:
                s[0] = [t for t in s[0] if t != 'nonstandard']
        live = [s for s in senses if not set(s[0]) & DEAD and 'form-of' not in s[0]]
        for tags, targets, _ in senses:
            if 'form-of' in tags:
                form_of[w] += [norm(t) for t in targets if t]
        if not live:
            dead.add(w)
            continue
        e = lex.setdefault(w, Lex())
        c = POS.get(p, 'x')
        weak = all(set(s[0]) & {'rare', 'archaic', 'dialectal', 'informal', 'slang', 'dated', 'nonce-word'} for s in live)
        e.pos.append((weak, c))
        if not all(set(s[0]) & OFFENSIVE for s in live):
            e.offensive = False
        for s in live:
            e.alt_of += [norm(t) for t in s[2] if t]
        for name, args in templates:
            items = template_items(name, args)
            if items:
                items = grammatical(items)
                if items not in e.segs and plausible(items, w):
                    e.segs.append(items)
        if all(set(s[0]) & FADED for s in live):
            continue
        table = e.forms.setdefault(c, collections.defaultdict(list))
        no_compare = all('not-comparable' in s[0] for s in live)
        for f, tags in forms:
            f, t = norm(f), set(tags)
            if 'alternative' in t and not t & SKIP_FORM and TOKEN.match(f):
                e.linked.add(f)
            if t & SKIP_FORM or f in ('-', '?', '—'):
                continue
            key = None
            if c == 'n' and t - WEAK == {'plural'}:
                key = 'pl'
            elif c == 'v':
                core = t - WEAK
                if core == {'present', 'singular', 'third-person'}:
                    key = 's3'
                elif core == {'participle', 'present'}:
                    key = 'ing'
                elif core == {'past'}:
                    key = 'ed'
                elif core == {'participle', 'past'}:
                    key = 'en'
            elif c in 'ar' and not no_compare:
                core = t - WEAK
                if core == {'comparative'}:
                    key = 'er'
                elif core == {'superlative'}:
                    key = 'est'
            if not key:
                continue
            if key in ('er', 'est') and f in (f'more {w}', f'most {w}'):
                f = '*'
            if f != '*' and (not TOKEN.match(f) or f.endswith('-')):
                continue
            bucket = (bool(t & WEAK), f)
            if f not in [x[1] for x in table[key]]:
                table[key].append(bucket)
    for w in [w for w, e in lex.items() if e.offensive or SLUR.search(w) or w.endswith('èd')]:
        del lex[w]
    return lex, dead, form_of, affixes


def read_irregular(lex, freq):
    for line in open(IRREGULAR, encoding='utf-8'):
        line = line.split('#')[0].strip()
        if not line:
            continue
        cells = line.split()
        if len(cells) < 3 or cells[0] not in lex or 'v' not in lex[cells[0]].forms:
            continue
        w, past, part = cells[0], cells[1], cells[2]
        table = lex[w].forms['v']
        for key, cell in (('ed', past), ('en', part)):
            have = [x[1] for x in table[key]]
            first = [norm(x) for x in cell.split('/')]
            table[key] = [(False, x) for x in first + [h for h in have if h not in first and freq.get(h, 0) >= 50 and not h.endswith('ed')]]


def read_morpholex():
    rows, free = {}, set()
    for line in open(f'{SRC}/morpholex/words.tsv', encoding='utf-8'):
        w, pos, segm = line.rstrip('\n').split('\t')[:3]
        w = norm(w)
        if 'encl' in pos.split('|') or not TOKEN.match(w):
            continue
        items = []
        neo = re.search('[aeo]log', w.lower())
        for pre, root, suf in re.findall(r'<([^<>(){}]+)<|\(([^()<>{}]+)\)|>([^<>(){}]+)>', segm):
            items.append(pre + '-' if pre else ('^^' if root == 'log' and neo else '^') + root if root else '-' + suf)
        if not items:
            continue
        rows.setdefault(w, (pos.split('|'), items))
        if len(items) == 1 and items[0][1:].lower() == w.lower():
            free.add(w.lower())
    return rows, free


def ordered(pairs):
    out = []
    for weak, f in sorted(pairs, key=lambda x: x[0]):
        if f not in out:
            out.append(f)
    return out


def read_function():
    out = {}
    for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'function-words.txt'), encoding='utf-8'):
        kind, words = line.strip().split('|')
        for w in words.split():
            out[w] = kind
    return out


FUNCTION = read_function()


def main():
    freq = read_frequency()
    lex, dead, form_of, affixes = read_wiktionary()
    read_irregular(lex, freq)
    for w, table in CLOSED.items():
        lex[w].forms['v'] = {k: [(False, f) for f in v] for k, v in table.items()}
    for ending, words in CONTRACTIONS.items():
        for w in words.split():
            IRREGULAR_CONTRACTIONS[w + ending[1:]] = [w, ending]
    for w, seg in IRREGULAR_CONTRACTIONS.items():
        e = lex.setdefault(w, Lex())
        e.pos = e.pos or [(False, 'x')]
        e.segs = [seg]
    for w in FUNCTION:
        lex.setdefault(w, Lex())
    mrows, mfree = read_morpholex()
    by_lower = collections.defaultdict(list)
    for w in lex:
        by_lower[w.lower()].append(w)

    forms_of = collections.defaultdict(list)
    for w, e in lex.items():
        for c, table in e.forms.items():
            for key, values in table.items():
                for _, f in values:
                    if f != '*' and f != w:
                        forms_of[f].append((w, key, c))

    mlex = {}
    for w, (pos, items) in mrows.items():
        targets = [w] if w in lex else by_lower.get(w.lower(), [])
        if w.isupper() and len(w) > 1:
            targets = [t for t in targets if t[:1].isupper()] or targets
        if targets:
            for t in targets:
                mlex.setdefault(t, (pos, items))
        elif w not in dead and w not in forms_of and w.lower() not in forms_of and w.capitalize() not in forms_of \
                and w.lower() not in dead and w.capitalize() not in dead:
            name = w.capitalize() if w.isupper() and len(w) > 1 else w
            e = lex.setdefault(name, Lex())
            table = {'NN': 'n', 'VB': 'v', 'JJ': 'a', 'RB': 'r'}
            e.pos = [(False, table.get(p, 'x')) for p in pos]
            for _, c in e.pos:
                e.forms.setdefault(c, collections.defaultdict(list))
            by_lower[name.lower()].append(name)
            mlex.setdefault(name, (pos, items))

    def resolve(x, inside):
        if x[0] in '-+' or x.endswith('-'):
            return GRAMMATICAL.get(x, x)
        r = x.lstrip('^')
        if x[:2] == '^^':
            return x[1:]
        if r == 'un':
            return '^un' if x[0] == '^' else 'un-'
        if x[0] == '^':
            options = [o for o in by_lower.get(r.lower(), []) if inside[:1].isupper() or not o[:1].isupper()]
            if r not in lex and options:
                r = max(options, key=lambda o: o[:1].isupper())
            if r in lex:
                stem = os_prefix(inside.lower(), r.lower())
                if stem < len(r) - 1:
                    for o in sorted(variants.get(r, ())):
                        if os_prefix(inside.lower(), o.lower()) > stem:
                            return o
                if r.lower() in mfree or freq.get(r.lower(), 0) >= 400:
                    return r
            return '^' + r
        if r not in lex and by_lower.get(r.lower()):
            return by_lower[r.lower()][0]
        return r

    def os_prefix(word, r):
        best = 0
        for n in range(len(r), 0, -1):
            if r[:n] in word:
                best = n
                break
        return best

    variants = collections.defaultdict(set)
    for w, e in lex.items():
        for t in e.alt_of:
            if t in lex:
                variants[t].add(w)
                variants[w].add(t)
        for t in e.linked:
            if t in lex and t != w and t.lower() != w.lower():
                variants[t].add(w)
                variants[w].add(t)

    def inflection(w):
        found = [(y, k, c) for y, k, c in forms_of.get(w, []) if y in lex and k in ('ing', 'ed', 'en', 'pl')]
        found.sort(key=lambda x: (-freq.get(x[0].lower(), 0), ('ing', 'ed', 'en', 'pl').index(x[1])))
        return found

    final = {}
    source = collections.Counter()

    def flat(w, seen=()):
        if w in seen or w not in lex:
            return [w]
        seg = choose(w, seen)
        if not seg:
            return [w]
        out = []
        for x in seg:
            out += [x] if x[0] in '+-^' or x.endswith('-') else flat(x, seen + (w,))
        return out

    def choose(w, seen=()):
        if w in final:
            return final[w][0]
        e = lex[w]
        wikt = [[resolve(x, w) for x in s] for s in e.segs]
        wikt = [s for s in wikt if not (set(s) & set(seen)) and w not in s]
        m = mlex.get(w)
        alts = []
        pick, origin = None, None
        if w in FIXED:
            pick, origin = FIXED[w], 'fixed'
        elif w in WHOLE:
            origin = 'fixed'
        elif m:
            canon = [resolve(x, w) for x in m[1]]
            items = [resolve(x, w) for x in surface(w, m[1], lex)]
            if w in items:
                items = [x for x in items if x == w]
            mono = len(items) == 1
            same = mono and items[0].lstrip('^').lower() == w.lower()
            infl = inflection(w) if not same else []
            if same:
                pick, origin = None, 'morpholex single'
                alts = wikt
            elif infl and len(items) == 2 and items[1] == '-en' and w.endswith('n') and any(k == 'en' for _, k, _ in infl):
                pick, origin = [next(y for y, k, _ in infl if k == 'en'), '+en'], 'inflected'
                alts = wikt
            elif infl and w != 'news' and (w.endswith(('ed', 'ing', 'en', 's')) or infl[0][1] == 'pl') and (mono or w.endswith(('ed', 'ing'))):
                y, k, _ = infl[0]
                pick, origin = [y, '+' + k], 'inflected'
                alts = wikt
            elif mono:
                best = wikt[0] if wikt else None
                pick, origin = best, 'wiktionary' if best else None
                alts = wikt[1:]
            else:
                items = [x for x in items]
                best = None
                for s in wikt:
                    n = sum(len(flat(x, seen + (w,))) if x[0] not in '+-^' and not x.endswith('-') else 1 for x in s)
                    inflected = any(x[0] == '+' for y in s if y in lex for x in flat(y, seen + (w,)))
                    if n == len(items) or inflected:
                        best = s
                        break
                if not best and w.endswith(('edly', 'ingly')):
                    best = adverb(w, seen)
                if not best and w.endswith(('ed', 'ing')) and items[0].endswith('-') and w.startswith(items[0][:-1]):
                    rest = w[len(items[0]) - 1:].lstrip('-')
                    if rest in lex and rest not in seen and any(x[0] == '+' for x in flat(rest, seen + (w,))):
                        best = [items[0], rest]
                pick, origin = (best, 'wiktionary') if best else (items, 'morpholex')
                alts = [s for s in wikt if s != best] + ([items] if best and plausible(items, w) else [])
                if canon != items and w not in canon and plausible(canon, w):
                    alts.append(canon)
        elif wikt:
            wikt.sort(key=lambda s: -sum(x in lex or x[0] in '+-' or x.endswith('-') for x in s) / len(s))
            pick, origin, alts = wikt[0], 'wiktionary', wikt[1:]
        else:
            infl = inflection(w)
            if infl and w.endswith(('ed', 'ing')):
                pick, origin = [infl[0][0], '+' + infl[0][1]], 'inflected'
            else:
                pick, origin = fallback(w, seen)
        if pick and pick[-1][0] != '+':
            mine = None
            for y, k, _ in inflection(w):
                if y == w or y in seen:
                    continue
                if pick[0] == y and len(pick) == 2 and k in ('ed', 'en') and pick[1] in ('-n', '-t', 't', '-d', '-en', 'n', 'd'):
                    pick = [y, '+' + k]
                    break
                mine = mine or [z for x in pick for z in ([x] if x[0] in '-+^' or x.endswith('-') else flat(x, seen + (w,)))]
                if mine == flat(y, seen + (w,)) and len(mine) > 1:
                    alts = [a for a in alts if a != choose(y, seen + (w,))]
                    pick = [y, '+' + k]
                    break
        pick = tidy(w, pick, seen)
        alts = [tidy(w, a, seen) for a in alts]
        final[w] = (pick, [a for i, a in enumerate(alts) if a and a != pick and a not in alts[:i]])
        source[origin] += 1
        return pick

    def tidy(w, items, seen):
        if items and items[-1] in lex and items[-1].endswith('fication'):
            return items
        for end in ('ification', 'fication'):
            if not w.endswith(end) or items and items[-1] not in MAKING | {'-ion', '-ation'} and w not in items:
                continue
            verb = w[:-len(end)] + end[:-7] + 'y'
            if verb in lex and verb not in seen:
                return [verb, '-at-', '-ion']
            base = list(items or [])
            while base and base[-1] in MAKING | {'-ion', '-ation', '-ify', '-fy', '-ic', '-ate'}:
                base.pop()
            return base + ['-ify' if end[0] == 'i' else '-fy', '-at-', '-ion'] if base and w not in base else items
        if not items:
            return items
        if items[-1] == '-ication':
            return items[:-1] + ['-ation']
        out = []
        for x in items:
            if out and out[-1] in ('-ify', '-fy') and x in ('-ion', '-ation'):
                out += ['-at-', '-ion']
            else:
                out.append(x)
        if len(out) == 2 and out[0] in lex and out[0] not in seen:
            base = flat(out[0], seen + (w,))
            keep, tail = DOUBLED.get((base[-1], out[1]), (1, None))
            if tail:
                return ([out[0]] if keep else base[:-1]) + tail
        return out

    def adverb(w, seen):
        base = w[:-2]
        return [base, '-ly'] if base in lex and base not in seen else None

    net = collections.defaultdict(list)
    for line in open(f'{SRC}/morphynet/derivational.tsv', encoding='utf-8'):
        a, b, _, _, m, kind = line.rstrip('\n').split('\t')
        a, b = norm(a), norm(b)
        if b in lex and a in lex and a != b and not lex[b].segs:
            items = [m + '-', a] if kind == 'prefix' else [a, '-' + m]
            net[b].append(grammatical(items))

    has = lambda x, c: x in lex and any(p == c for _, p in lex[x].pos)

    def fallback(w, seen):
        for items in sorted((s for s in net.get(w, []) if similar(s, w) >= 0.8), key=lambda s: -similar(s, w)):
            base = [x for x in items if x in lex]
            if base and not set(base) & set(seen):
                return items, 'morphynet'
        for t in list(dict.fromkeys(lex[w].alt_of + sorted(variants.get(w, ())))):
            if t not in lex or t in seen or t == w:
                continue
            seg = choose(t, seen + (w,))
            if not seg:
                continue
            best = None
            for i, x in enumerate(seg):
                options = sorted(variants.get(x, ())) if x in lex else spelling.get(x, ())
                for o in options:
                    if o == w or o in seen:
                        continue
                    s = seg[:i] + [o] + seg[i + 1:]
                    r = similar(s, w)
                    if r > similar(seg, w) and (not best or r > best[0]):
                        best = (r, s)
            s = best[1] if best else seg
            if plausible(s, w) and similar(s, w) >= 0.8:
                return s, 'variant'
        if w[:1].isupper():
            return None, None
        for suf, cls, own in (('ness', 'a', 'n'), ('ly', 'a', 'r'), ('less', 'n', 'a'), ('ful', 'n', 'a'),
                              ('like', 'n', 'a'), ('able', 'v', 'a'), ('er', 'v', 'n'), ('ish', 'n', 'a'),
                              ('ship', 'n', 'n'), ('ment', 'v', 'n')):
            if w.endswith(suf) and has(w, own):
                stem = w[:-len(suf)].rstrip('-')
                for base in (stem, stem + 'e' if suf in ('able', 'er', 'ish') else None,
                             stem[:-1] + 'y' if stem.endswith('i') else None,
                             stem[:-1] if len(stem) > 3 and stem[-1:] == stem[-2:-1] and suf in ('able', 'er', 'ish') else None,
                             stem + 'le' if suf == 'ly' else None):
                    if base and len(base) > 2 and base != w and has(base, cls) and base not in seen:
                        return [base, '-' + suf], 'rule'
        for pre in ('un', 'non', 're', 'over', 'under', 'mis', 'pre', 'anti', 'super', 'sub', 'inter', 'counter', 'semi', 'out'):
            if w.startswith(pre):
                base = w[len(pre):].lstrip('-')
                if len(base) > 3 and base in lex and base not in seen and not base[:1].isupper() \
                        and {p for _, p in lex[base].pos} & {p for _, p in lex[w].pos}:
                    return [pre + '-', base], 'rule'
        if '-' in w:
            bits = w.split('-')
            if all(b in lex for b in bits) and len(bits) > 1:
                return bits, 'rule'
        return None, None

    spelling = {'-ize': ['-ise'], '-ise': ['-ize'], '-ization': ['-isation'], '-isation': ['-ization'],
                '-izer': ['-iser'], '-iser': ['-izer'], '-or': ['-our'], '-our': ['-or'], '-er': ['-re'], '-re': ['-er'],
                '-ic': ['-ick'], '-able': ['-ible'], '-ible': ['-able']}

    sys.setrecursionlimit(5000)
    for w in list(lex):
        choose(w)

    order = 'nvarx'
    with open(OUT, 'w', encoding='utf-8') as out:
        for w in sorted(lex):
            e = lex[w]
            pos = []
            for _, c in sorted(e.pos, key=lambda x: x[0]):
                if c not in pos:
                    pos.append(c)
            m = mlex.get(w)
            form_first = False
            seg, alts = final[w]
            if m and not seg and w in forms_of and w not in WHOLE:
                first = {'NN': 'n', 'VB': 'v', 'JJ': 'a', 'RB': 'r'}.get(m[0][0])
                form_first = bool(first) and first not in pos
            if m and seg and any(x[0] == '+' for x in seg):
                first = {'NN': 'n', 'VB': 'v', 'JJ': 'a', 'RB': 'r'}.get(m[0][0])
                if first in pos:
                    pos.remove(first)
                    pos.insert(0, first)
                elif first:
                    form_first = True
            if m and not form_first:
                usual = [TAGS.get(t) for t in m[0]]
                pos.sort(key=lambda c: usual.index(c) if c in usual else len(usual))
            if w in FUNCTION:
                own = 'r' if FUNCTION[w] == 'adverb' else 'x'
                pos = [own] + [c for c in pos if c != own]
            forms = {c: {k: ordered(v) for k, v in t.items()} for c, t in e.forms.items() if t}
            for c, t in forms.items():
                for k, v in t.items():
                    plain = [f for f in v if f.isascii() or not w.isascii()]
                    if c == 'r' and w.endswith('ly') and '*' in v:
                        plain.sort(key=lambda f: f != '*')
                    t[k] = plain or v
            out.write(json.dumps([w, pos, forms, seg, alts, freq.get(w.lower(), 0), form_first], ensure_ascii=False) + '\n')
    print('words', len(lex), 'split', sum(1 for v in final.values() if v[0]), dict(source))


gc.disable()
main()
