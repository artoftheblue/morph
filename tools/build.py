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
REGIONS = {'UK', 'US', 'British', 'American', 'Commonwealth', 'Canada', 'Australia', 'Ireland', 'New-Zealand', 'England', 'especially', 'usually', 'also', 'sometimes'}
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
WHOLE = set('''condition oxy Chronicles Emirates Potteries chad cham study student studio chicken unit union history punish testimony burger candidate legacy ambulance ben don
    peter pete tony clothes station testify espouse especial egad penthouse pentroof eutopia viscerate fabulous minister ministry corner caroline number summer winter master sister
    brother father mother daughter butter letter matter better river finger dinner paper power tower flower shower
    pepper bitter clever never ever over under after king shilling farthing cunning adeling atheling munting Meroving'''.split())
NOT_FROM = {'king': 'kin', 'shilling': 'skill', 'farthing': 'fourth', 'cunning': 'con', 'adeling': 'athel', 'atheling': 'athel', 'munting': 'munter', 'Meroving': 'Merovech', 'riding': 'third', 'loaning': 'lonnen'}
NOT_WORDS = {'wi'}
NO_FORM = {('better', 'er'), ('better', 'est')}
FIXED = {
    'cloxotestosterone': ['^clox', '-o-', 'testosterone'], 'bijection': ['bi-', '^ject', '-ion'], 'bijective': ['bi-', '^ject', '-ive'], 'surjection': ['sur-', '^ject', '-ion'], 'surjective': ['sur-', '^ject', '-ive'], 'fortieth': ['forty', '-eth'], 'ninetieth': ['ninety', '-eth'],
    'convenient': ['co-', '^ven', '-ient'], 'convenience': ['co-', '^ven', '-ence'], 'convention': ['co-', '^vent', '-ion'], 'commission': ['commit', '-ion'],
    'accessory': ['access', '-ory'], 'successor': ['success', '-or'], 'assumption': ['assume', '-tion'], 'efficiency': ['efficient', '-cy'], 'sufficiency': ['sufficient', '-cy'], 'proficiency': ['proficient', '-cy'], 'deficiency': ['deficient', '-cy'],
    'coion': ['co-', 'ion'], 'counterion': ['counter-', 'ion'], 'macroion': ['macro-', 'ion'], 'microion': ['micro-', 'ion'], 'polyion': ['poly-', 'ion'], 'autoion': ['auto-', 'ion'], 'superion': ['super-', 'ion'], 'byion': ['by-', 'ion'], 'anion': ['ana-', 'ion'], 'cation': ['cata-', 'ion'],
    'across': ['a-', 'cross'], 'along': ['a-', 'long'], 'aside': ['a-', 'side'], 'astray': ['a-', 'stray'], 'asleep': ['a-', 'sleep'], 'apart': ['a-', 'part'], 'around': ['a-', 'round'], 'apiece': ['a-', 'piece'], 'alone': ['all', 'one'], 'alright': ['all', 'right'],
    'expect': ['ex-', '^spect'], 'exist': ['ex-', '^sist'], 'execute': ['ex-', '^secute'],
    'company': ['co-', '^pan', '-y'], 'accompany': ['ad-', 'company'], 'knowledge': ['know', '^ledge'], 'acknowledge': ['ad-', 'knowledge'],
    'committee': ['commit', '-ee'], 'compartment': ['co-', 'part', '-ment'], 'compassion': ['co-', 'passion'], 'compensate': ['co-', '^pens', '-ate'],
    'component': ['co-', '^pon', '-ent'], 'opponent': ['ob-', '^pon', '-ent'], 'proponent': ['pro-', '^pon', '-ent'], 'exponent': ['ex-', '^pon', '-ent'],
    'conscience': ['co-', 'science'], 'conscious': ['co-', '^sci', '-ous'], 'consequence': ['co-', '^sequ', '-ence'], 'consequent': ['co-', '^sequ', '-ent'],
    'subsequent': ['sub-', '^sequ', '-ent'], 'correspond': ['co-', 'respond'], 'congratulate': ['co-', '^gratul', '-ate'], 'compromise': ['co-', 'promise'],
    'immediate': ['in-', 'mediate'], 'indicate': ['in-', '^dic', '-ate'], 'dedicate': ['de-', '^dic', '-ate'], 'incident': ['in-', '^cid', '-ent'], 'accident': ['ad-', '^cid', '-ent'],
    'ingredient': ['in-', '^gred', '-ient'], 'accommodate': ['ad-', 'co-', '^mod', '-ate'], 'appetite': ['ad-', '^pet', '-ite'], 'arrogant': ['ad-', '^rog', '-ant'], 'arrogance': ['ad-', '^rog', '-ance'],
    'sufficient': ['sub-', '^fic', '-ient'], 'efficient': ['ex-', '^fic', '-ient'], 'deficient': ['de-', '^fic', '-ient'], 'proficient': ['pro-', '^fic', '-ient'], 'suffocate': ['sub-', '^foc', '-ate'],
    'obstacle': ['ob-', '^sta', '-cle'], 'occasion': ['ob-', '^cas', '-ion'], 'obvious': ['ob-', '^vi', '-ous'], 'previous': ['pre-', '^vi', '-ous'], 'devious': ['de-', '^vi', '-ous'],
    'evident': ['ex-', '^vid', '-ent'], 'provident': ['pro-', '^vid', '-ent'], 'difficult': ['dis-', '^ficult'], 'distress': ['dis-', 'stress'],
    'teleportation': ['teleport', '-ation'], 'chemopallidectomy': ['^chemo', '^pallid', '-ectomy'], 'already': ['all', 'ready'], 'almost': ['all', 'most'], 'altogether': ['all', 'together'],
    'hit-or-miss': ['hit', 'or', 'miss'], 'four-on-the-floor': ['four', 'on', 'the', 'floor'],
    'nevertheless': ['never', 'the', 'less'], 'nonetheless': ['none', 'the', 'less'], 'website': ['web', 'site'],
    'neighborhood': ['neighbor', '-hood'], 'neighbourhood': ['neighbour', '-hood'], 'mankind': ['man', 'kind'],
    'grandson': ['grand', 'son'], 'handful': ['hand', '-ful'], 'thanksgiving': ['thanks', 'giving'],
    'drunken': ['drunk', '-en'], 'studious': ['study', '-ous'], 'unity': ['unite', '-ity'], 'nowadays': ['now', 'a', 'days'],
    'Northern': ['north', '-ern'], 'Southern': ['south', '-ern'], 'Eastern': ['east', '-ern'], 'Western': ['west', '-ern'],
    'analysis': ['ana-', '^lysis'], 'paralysis': ['para-', '^lysis'], 'dialysis': ['dia-', '^lysis'], 'catalysis': ['cata-', '^lysis'],
    'pupal': ['pupa', '-al'], 'psychiatry': ['^psych', '^iatr', '-y'], 'psychiatrist': ['^psych', '^iatr', '-ist'], 'psychiatric': ['^psych', '^iatr', '-ic'],
    'diversion': ['divert', '-ion'], 'metropolis': ['^metro', '^polis'], 'momentum': ['moment', '-um'], 'punishment': ['punish', '-ment'],
    'appendectomy': ['^append', '-ectomy'],
    'lenient': ['^leni', '-ent'], 'lenience': ['^leni', '-ence'], 'leniency': ['^leni', '-ency'],
    'pneumonoultramicroscopicsilicovolcanoconiosis': ['^pneumono', 'ultra-', 'micro-', '^scop', '-ic', '^silico', 'volcano', '^coni', '-osis'],
    'fulfillment': ['fulfill', '-ment'], 'fulfilment': ['fulfil', '-ment'],
    'chuggingly': ['chug', '+ing', '-ly'], 'buxomness': ['buxom', '-ness'], 'scarceness': ['scarce', '-ness'], 'sorrowfulness': ['sorrowful', '-ness'], 'wrathful': ['wrath', '-ful'], 'wrathfulness': ['wrathful', '-ness'],
    'Iranianize': ['Iranian', '-ize'], 'reflectible': ['reflect', '-ible'], 'losable': ['lose', '-able'], 'habitable': ['habit', '-able'], 'tallageable': ['tallage', '-able'], 'peasanthood': ['peasant', '-hood'],
    'puppyhood': ['puppy', '-hood'], 'tensionless': ['tension', '-less'], 'Wi-Fi': ['^wi', '^fi'], 'wi-fi': ['^wi', '^fi'], 'hi-fi': ['hi', '^fi'], 'lo-fi': ['lo', '^fi'],
    'sci-fi': ['sci', '^fi'], 'spy-fi': ['spy', '^fi'], 'bonusless': ['bonus', '-less'], 'cheeseless': ['cheese', '-less'], 'fatless': ['fat', '-less'], 'offenceless': ['offence', '-less'],
    'planless': ['plan', '-less'], 'rootless': ['root', '-less'], 'shellless': ['shell', '-less'], 'stoneless': ['stone', '-less'], 'winless': ['win', '-less'],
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

LEADS = set('''a an ab ad anti ante auto bi di tri tetra tetr penta pent hexa hex hepta hept octa octo oct nona deca dec dodeca
    dodec undec tridec trideca tetradec pentadec hexadec hexadeca heptadec octadec nonadec eicosa icosa mono mon poly multi uni hemi semi demi
    sesqui micro micr macro macr mega mini nano pico giga centi milli kilo hecto hyper hypo hyp super sub supra infra ultra inter intra intro
    extra extro exo endo ecto ento meso meta para per peri pre pro proto post re retro tele trans un under over non dis des mis in im il ir en em
    ec ex e eu dys cis syn sym syl sys con com co col cor contra counter de dia epi apo ana cata cat amphi ambi circum iso homo homeo hetero
    allo neo pseudo quasi quadri quadr quadra quadru quint quinque equi omni pan panta oligo pluri pauci tris bis nor prim opistho tachy brady
    pros for fore out up down be with mid vice arch step ob oc of op ad ac af ag al ap ar as at ab abs su suc suf sug sup sus sur dif ef
    tera peta exa zetta yotta femto atto deci hect juxta ur ker mal eka s ultra perma yester ter mer forth on by se du pur mc mac'''.split())
TAILS_ONLY = set('''ic al in ist ous ical ally yl oid ism ize ise ate ane ene ine ite ia ly on ium y ity ation ization isation er ase ion ose
    an ian ean n um ide ol one ode id etic otic atic tic ify fy ad ics ness like less able ible ble ary ery ry ory or ar th le ure ty ive ish
    ess ette et let ling ence ance ency ancy cy ent ant ule ulus eous ious uous aceous eal ial ual en ee ie o a s istic ability ibility icity
    ality osity ward wards wise hood ship dom itude tude tion sion ition ative ator atory ole ile ein yne ylene oic ino onium escent some_ ac ule
    ling e ity ile esque aire eer age eme et us ula ade ata ota ulose oside itan ese ness ingly most proof free ware'''.split())
AILMENTS = set('itis osis oma emia aemia æmia hæmia uria algia iasis esis sis ectomy omatosis omatous'.split())
ENDS = ('ically', 'istically', 'ical', 'istic', 'ics', 'ic', 'ism', 'ist', 'ian', 'ia', 'ous', 'al', 'ity', 'er', 'y')
LATIN = {x: tuple(p + '-' for p in fronts.split()) for x, fronts in (l.split(':') for l in '''port:re de im ex trans sup ap com pur dis
scribe:de in pre pro sub tran trans as circum
script:de in pre pro sub tran trans con manu re
pose:com de dis ex im op pro pur re sup trans inter inde pre
tract:con de dis ex sub re pro abs at
duct:con de in ab pro aque
sect:dis in bi inter tri tran
tend:con dis ex in pre at por sub
tort:con dis re ex
vent:in pre e ad con circum inter
vest:in di trans re
verse:a ad con di in ob per re tra trans uni
cede:con pre re se inter ac ante
fuse:con dif ef in pro re suf trans
cord:ac con dis re
miss:dis re
sent:as con dis re pre ab
spire:a con ex in per re tran trans
solve:ab dis re
tact:con in
pend:de ap ex im sus com
fer:con de dif in of pre re suf trans
cur:con in oc re
ply:ap com im re sup multi
sign:as con de re
quest:re con in
tribute:at con dis re
fine:con de re
test:con de at pro
tail:de re en
tent:con in ex por de
vise:ad de re super im
vice:ad de
hale:ex in
crease:in de
scent:a de
liver:de
light:de
bate:de a re
feat:de
rupt:ab cor dis e inter
gest:con di in sug
cute:ex per pro
cite:ex in re
cline:de in re
lapse:col e re pro
voice:in
plore:ex im de
prove:im
rogue:pro
mote:de pro re e
mend:a com re
late:re trans e col
cent:ac re de
close:dis en in fore
tense:in pre
tire:re en at
rest:ar
sort:as con re
suit:pur law
sure:in as en
claim:pro de dis ac ex re
tain:con de main per re sus ob
cess:ac con ex pro re suc
voke:con e in pro re
duce:re pro intro de se ad con in e tra trans
quire:in re ac en
serve:de con pre re ob'''.splitlines())}
PLAIN_ENDS = set('er or ence ance ent ant ism ist ish ous ly ic al ing ed ive ion ary ory ity'.split())
BOUND = set('flor prob tom path avi merl'.split())
UNLIKE = set('path gen pod ped mal mar cat pan bar col par tin mer meta moto hippo mega gas nit pal pan sal sin son van win'.split())
SAME = set('''graph phobia meter metre genesis morph like scope phone blast mania sphere metric type photo man cross chrome style form radio audio
    video stereo static proof step pause graphic stasis maniac logical free head version ship logic half grade speak all back side wide most
    work fold woman long angle wear punk burger grand great wise mind pretty taxi cast time mate cyber turbo nether sexual after off self worthy
    ware craft gate monger smith wright bound fest therapy centric legged robot synapse nuclear cell plasma gene protein virus acid metal carbon
    crystal magnet magnetic plastic toxic toxin tropic optic lens pole axis zone plane point line body tone tonic drama comedy opera port gen'''.split()) - {'gen'}
NOT_COMPOUND = set('''hyper ragout tramadol abseil saury macro nother lidocaine granola garbo coolio reptile wanton tattoo dogma office percent legend carpet season prostate mustang shanghai rendezvous bonjour cocktail pickle target massage mandate
    surface warden hamlet lollipop colocolo impact person parson reason ransom forage bigot garland sergeant pageant peasant bargain curtain
    ascent assent dissent consent compass surplus fortune portion ration cabin robin candid random tandem pardon beacon falcon button cotton
    kidney donkey jockey money honey rampage manage average cottage passage message'''.split())
CONTRARY = {'another': ['an', 'other'], 'maybe': ['may', 'be'], 'instead': ['in', 'stead'], 'cannot': ['can', 'not']}
TWO_WORDS = 1000
SPELLINGS = {x + '-': id + '-' for id, all in (l.split(':') for l in '''in:im il ir
co:con com col cor
ad:ac af ag al ap ar as at
sub:suc suf sug sup sus su
ob:oc of op o
ab:abs
trans:tran tra
ex:ec ef
dis:dif
en:em
syn:sym
a:an
epi:ep
hypo:hyp
mono:mon
iso:is
micro:micr
penta:pent
hexa:hex
hepta:hept
octo:octa oct
tetra:tetr
deca:dec
quadri:quadru quadr'''.splitlines()) for x in all.split()}
STRETCH = 'no io ro co ea ri ato ti ni is'.split()
TAILED = {'^olog': ['-o-', '^log'], '^ometer': ['-o-', 'meter'], '^otomy': ['-o-', '^tomy'], '^ocracy': ['-o-', '^cracy']}
SHORT = {(x, y): id for x, id, all in (l.split(':') for l in '''con-:con:man woman lang rod world
com-:^com:sat
col-:^col:ectomy
al-:all:though tho might way
al-:al-:chem
an-:ad-:nihil nul note
ap-:apo-:anthropy
at-:at:go gar hind
ac-:a-:curse
a-:ad-:scend scent spire spect scribe
a-:ab-:vert verse
sur-:sub-:rog rept
di-:dis-:vert sperse gress verge vest spirit vulgation vulge gest lute late rect stant stance stinct vide vorce
cat-:cat:flap food box'''.splitlines()) for y in all.split()}
WIRED = re.compile(r'e-|e[A-Z]|(?:email|ebook|esport|ezine|etext|ecash|ecard|epeen|esexual|eproct)')
def one_prefix(w, x, after):
    if x == 'e-':
        return x if WIRED.match(w) else 'ex-'
    return SHORT.get((x, after)) or SPELLINGS.get(x, x)
ROOTED = {}
for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'latin-roots.txt'), encoding='utf-8'):
    root, fronts = line.strip().split(':')
    for front in fronts.split():
        ROOTED[front + root.strip('=')] = [front + '-', root.strip('=') if root[0] == '=' else '^' + root]
HIDING = {}
for cell in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'prefixed-roots.txt'), encoding='utf-8').read().replace('\n', '|').strip('|').split('|'):
    root, *parts = cell.split()
    HIDING['^' + root] = parts
    if root in ('inclus', 'exclus', 'permiss', 'delect', 'surrect', 'conscient', 'epidemia') or not root.isascii():
        HIDING[root] = parts
def unhidden(w, items):
    out = []
    for x in items:
        out += HIDING[x] if x in HIDING and w not in HIDING[x] else [x]
    return out
MISLEADING = set('''yeah again always also closet kitty liver moron fond tender crawl copper hockey butler armor sole telly lobster meter poppy sewer pickle crater
    flatter hassle linen badger gavel spank ghastly peer linden mater plutonium sup nugget shilling fickle domino castor cater blunder mistletoe blatant chink tier billiard
    wanton bumpkin dimple trickle bower lurk morel ramble hovel shebang turpentine bridle dingle gantry mosey crockery luger burlap corduroy bangle halter treacle silt puffin
    copious caboodle settee toggle canna frump pith agee fogey piffle pommy lintel doomsday codswallop kitten mummy bunny nanny buddy baby darling buzzard monkey pocket bullet
    bucket surface sledge jolt slaughter cutlet nugget rascal barrel hamper bumper jabber collier barley cotter tabloid napkin gospel bulletin casket corset berth spindle mongrel
    decade sibling molar pipette barmy rickety sparkle shandy bollard concertina chunder feller mister ugly baggage luggage believe'''.split())
def read_etymology():
    out = {}
    for token in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'etymology.txt'), encoding='utf-8').read().split():
        cells = [p.partition(':')[::2] for p in token.split('|')]
        word, items, leading = '', [], True
        last = max((i for i, (x, _) in enumerate(cells) if x[0] not in '-+'), default=0)
        for i, (shown, real) in enumerate(cells):
            mark = shown[0] if shown[0] in '^=-+' else ''
            shown, real = shown.lstrip('^=-+'), real or shown
            word += shown
            if real[0] in '-+^':
                items.append(real)
            elif real[0] == '=' or mark == '=':
                items.append(real.lstrip('='))
            elif leading and not mark and i < last and real in LEADS | {'male', 'bene', 'mal', 'subter', 'se', 'tra'}:
                items.append({'di-': 'dis-', 'con-': 'co-'}.get(real + '-') or one_prefix(word, real + '-', cells[i + 1][0].lstrip('^=')))
                continue
            else:
                items.append('^' + real)
            leading = False
        out[word] = items
    return out
STALE = {'rare', 'obsolete', 'archaic', 'dated', 'nonce-word', 'historical', 'dialectal', 'misspelling', 'nonstandard', 'alt-of', 'form-of',
         'slur', 'offensive', 'vulgar', 'derogatory'}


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
                if items not in e.segs and NOT_FROM.get(w) not in items and plausible(items, w):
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
            key, core = None, t - WEAK - REGIONS
            if c == 'n' and core == {'plural'}:
                key = 'pl'
            elif c == 'v':
                if core == {'present', 'singular', 'third-person'}:
                    key = 's3'
                elif core == {'participle', 'present'}:
                    key = 'ing'
                elif core == {'past'}:
                    key = 'ed'
                elif core == {'participle', 'past'}:
                    key = 'en'
            elif c in 'ar' and not no_compare:
                if core == {'comparative'}:
                    key = 'er'
                elif core == {'superlative'}:
                    key = 'est'
            if not key or (w, key) in NO_FORM:
                continue
            if key in ('er', 'est') and f in (f'more {w}', f'most {w}'):
                f = '*'
            if f != '*' and (not TOKEN.match(f) or f.endswith('-')):
                continue
            bucket = (bool(t & WEAK), f)
            if f not in [x[1] for x in table[key]]:
                table[key].insert(0 if 'UK' in t else len(table[key]), bucket)
    for w in [w for w, e in lex.items() if e.offensive or SLUR.search(w) or w.endswith('èd') or w in NOT_WORDS]:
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


def read_compounds():
    apart, sums, sorts, pairs = set(), collections.defaultdict(list), collections.defaultdict(set), {}
    bare = lambda x: norm(re.sub(r'<[^>]*>', '', x))
    for line in open(f'{SRC}/wiktionary/compounds.jsonl', encoding='utf-8'):
        w, p, trees, plain, kinds, _, senses = json.loads(line)
        w = norm(w)
        if ' ' in w or '-' in w:
            apart.add(w.replace('-', ' ').lower())
        if p == 'noun' and re.fullmatch(r'[a-z]{2,} [a-z]{2,}', w):
            pairs.setdefault(w, []).extend(senses)
        for t in trees:
            if t and t[0] in (':af', ':affix', ':com', ':compound', ':surf', ':univ') and not any(':' in x for x in t[1:]):
                sums[w].append([bare(x) for x in t[1:]])
        sums[w] += plain
        for k in kinds:
            m = re.match(r'English terms (prefixed|suffixed) with ([^ ]+)', k)
            if m:
                sorts[w].add((m[1], norm(m[2])))
    for line in open(f'{SRC}/wiktionary/filtered.jsonl', encoding='utf-8'):
        w, _, _, _, forms, senses = json.loads(line)
        for t in [t for s in senses for t in s[2] if t] + [f for f, tags in forms if 'comparative' not in tags and 'superlative' not in tags]:
            if ' ' in t or '-' in t:
                apart.add(norm(t).replace('-', ' ').lower())
    return apart, sums, sorts, pairs


def read_usage():
    out = {}
    for line in open(f'{SRC}/brown/pos.tsv', encoding='utf-8'):
        w, cells = line.rstrip('\n').split('\t')
        out[w] = {c[0]: int(c[1:]) for c in cells.split()}
    return out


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


def trim_roots(final):
    need, shown = collections.defaultdict(collections.Counter), collections.defaultdict(set)
    for w, (seg, alts) in final.items():
        low = w.lower().replace('-', '')
        for items in [seg] if seg else []:
            for x, y in zip(items, items[1:] + ['']):
                if x[0] != '^':
                    continue
                r, after = x[1:].lower(), y.strip('^+-').lower()
                if r not in low:
                    shown[x].add(os.path.commonprefix([r, low[max(low.find(r[:2]), 0):]]))
                    continue
                if r + after in low or not after or y[0] == '+':
                    shown[x].add(r)
                    continue
                n = next((n for n in range(min(len(r) - 2, len(after)), 0, -1) if r.endswith(after[:n]) and r[:-n] + after in low), 0)
                shown[x].add(r[:-n] if n else r)
                if n:
                    need[x][r[:-n]] += 1
    trims = {}
    for x in need:
        best = os.path.commonprefix(sorted(shown[x]))
        if len(best) >= 3 and x[1:].lower() not in shown[x] and x[-1] in 'aeiouy' and '^' + best != x:
            trims[x] = '^' + best
    print('trimmed roots', len(trims), ' '.join(f'{a}>{b[1:]}' for a, b in list(trims.items())[:120]))
    for w, (seg, alts) in final.items():
        fix = lambda items: items and [trims.get(x, x) for x in items]
        final[w] = (fix(seg), [fix(a) for a in alts])
    return trims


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
    apart, sums, sorts, pairs = read_compounds()
    usage = read_usage()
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
        if r == '_here':
            return '^here'
        if x[0] == '^' and r in BOUND and inside != r and not inside.startswith('tom') and 'foot' not in inside:
            return x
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
        if w in FIXED or w in CONTRARY:
            pick, origin = FIXED.get(w) or CONTRARY[w], 'fixed'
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
                pick = compound(w, True)
                origin = 'compound' if pick else 'morpholex single'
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
                pick, origin = evidence(w, seen)
                if not pick:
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
        if not pick and origin != 'fixed' and w not in NOT_COMPOUND and w[:1].islower():
            pick = grown(w, seen)
            origin = 'rule' if pick else origin
        if pick and '^tom' in pick:
            pick = next((a for a in alts if a[-1] in ('-ectomy', '-otomy')), pick)
        pick = tidy(w, pick, seen)
        alts = [tidy(w, a, seen) for a in alts]
        final[w] = (pick, [a for i, a in enumerate(alts) if a and a != pick and a not in alts[:i]])
        source[origin] += 1
        return pick

    def grown(w, seen):
        for lead in ('', 'un', 'non', 're', 'over', 'under', 'mis', 'pre', 'out'):
            for end in ('ly', ''):
                if not lead and not end or not w.startswith(lead) or not w.endswith(end):
                    continue
                core = w[len(lead):len(w) - len(end)].lstrip('-')
                found = [(y, k) for y, k, c in inflection(core) if c == 'v' and k in ('ing', 'ed', 'en') and y not in seen and core.endswith(('ing', 'ed', 'en'))]
                if found and len(core) > 4:
                    y, k = found[0]
                    return ([lead + '-'] if lead else []) + [y, '+' + k] + (['-ly'] if end else [])
                if end and len(core) > 5 and core.endswith('al') and core[:-2] in lex and core[:-2].endswith('ic') and core[:-2] not in seen:
                    return ([lead + '-'] if lead else []) + [core[:-2], '-ly']
        return None

    def compound(w, strict):
        if not w.isalpha() or not w.islower() or w in NOT_COMPOUND:
            return None
        best = None
        for i in range(3, len(w) - 2):
            a, b = w[:i], w[i:]
            if f'{a} {b}' not in apart or a not in lex or b not in lex:
                continue
            if a in LEADS:
                if strict or freq.get(b, 0) < 20:
                    continue
                items = [a + '-', b]
            else:
                items = [a, b]
            least = min(freq.get(a, 0), freq.get(b, 0))
            if least >= (300 if strict else 5) and (not best or least > best[0]):
                best = (least, items)
        return best and best[1]

    def spells(items, w):
        ways = {''}
        for i, x in enumerate(items):
            x = {'+ing': 'ing', '+ed': 'ed', '+est': 'est'}.get(x, x.strip('-')).lower()
            forms = {x}
            if i < len(items) - 1 and len(x) > 2:
                forms |= {x[:-1], x + x[-1]} if x[-1] in 'eaoy' else {x + x[-1]}
                if x[-1] == 'y':
                    forms.add(x[:-1] + 'i')
            ways = {a + f for a in ways for f in forms}
        return w.lower().replace('-', '') in {a.replace('-', '') for a in ways}

    def evidence(w, seen):
        pick = compound(w, False)
        if pick and not set(pick) & set(seen):
            return pick, 'compound'
        if w.islower() and w.capitalize() in lex or w in NOT_COMPOUND:
            return None, None
        for items in sums.get(w, []):
            items = grammatical([norm(x) for x in items])
            known = all(x in affixes or x[0] == '+' if x[0] in '-+' or x.endswith('-') else x in lex for x in items)
            if known and len(items) > 1 and not set(items) & set(seen) and spells(items, w) and items[-1] not in ('-s', '-o') \
                    and not (w[:1].isupper() and items[-1] in ('-y', '-ie', '-s', '-i', '-ey', '-o', '-e', '-a')):
                return items, 'etymology'
        return None, None

    finals = {x[1:] for x in affixes if x[0] == '-' and x[-1] != '-'}
    stems = collections.Counter(x[:-len(t)] for x in finals for t in ENDS if x.endswith(t) and len(x) > len(t) + 2)
    stems = {x for x, n in stems.items() if n > 1 or x in finals}

    def root(x):
        return x if x in lex and x in SAME else '^' + x

    def final_root(x):
        if root(x)[0] != '^':
            return [x]
        for t in ENDS:
            if x.endswith(t) and x[:-len(t)] in stems and len(x) > len(t) + 2:
                return [root(x[:-len(t)]), '-' + t]
        return ['^' + x]

    def order(w, deep=0):
        pos = []
        for _, c in sorted(lex[w].pos, key=lambda x: x[0]):
            if c not in pos:
                pos.append(c)
        told = usage.get(w, {})
        if sum(told.values()) >= 6 and len(pos) > 1:
            ranks = sorted(pos, key=lambda c: -told.get(c, 0))
            if told.get(ranks[0], 0) >= 1.25 * told.get(pos[0], 0):
                return ranks
        elif len(pos) > 1 and w not in mlex and deep < 3:
            seg = final.get(w, (None,))[0]
            if seg and len(seg) > 1 and seg[-1] in lex and seg[-1] != w:
                head = order(seg[-1], deep + 1)[:1]
                pos.sort(key=lambda c: c not in head)
        return pos

    def front(low, x, after):
        core = x[:-1]
        if x[0] == '-' or x[-1] != '-' or core in LEADS or len(core) < 3 or core[0].isupper() or not core.isalpha():
            return x
        if core in lex and core[-1] != 'o' and core not in UNLIKE and freq.get(core, 0) >= 3000:
            return core
        return root(shortened(low, core, after))

    def tail(x):
        core = x.strip('-')
        return [x] if core in TAILS_ONLY or core in AILMENTS or x[-1] == '-' else final_root(core)

    def rooted(w, items):
        low = w.lower()
        if not items:
            return items
        if items[0] == '^tele' and any(x[0] not in '+-' and not x.endswith('-') for x in items[1:]):
            items = ['tele-'] + items[1:]
        if any(x[0] != '+' and x[0] != '-' and not x.endswith('-') for x in items):
            return [front(low, x, items[i + 1] if i + 1 < len(items) else '') for i, x in enumerate(items)]
        out, found = [], False
        for i, x in enumerate(items):
            core = x.strip('-')
            if x[0] == '+' or (x[0] == '-' and x[-1] == '-') or not core:
                out.append(x)
            elif x[0] != '-':
                out.append(front(low, x, items[i + 1] if i + 1 < len(items) else ''))
                found = found or out[-1] != x
            elif core in TAILS_ONLY or core in AILMENTS:
                out.append(x)
            else:
                found = True
                out += final_root(core)
        if found:
            return out
        for i in range(len(items) - 1, -1, -1):
            if items[i][0] == '-' and items[i].strip('-') in AILMENTS and not any(x[0] != '-' and x[0] != '+' and i > n for n, x in enumerate(items) if x.strip('-') not in ('a', 'an')):
                return items[:i] + ['^' + items[i].strip('-')] + items[i + 1:]
        fronts = [i for i, x in enumerate(items) if x.endswith('-') and x[0] != '-']
        i = fronts[-1] if fronts else next((i for i, x in enumerate(items) if x[0] == '-' and x[-1] != '-'), None)
        if i is None:
            return items
        core = items[i].strip('-')
        return items[:i] + [root(shortened(low, core, items[i + 1] if i + 1 < len(items) else ''))] + items[i + 1:]

    def shortened(low, core, after):
        tail = after.strip('-+')
        if len(core) > 3 and core[-1] in 'aeiouy' and tail and (core not in low or tail[0] == core[-1] and core + tail not in low):
            return core[:-1]
        return core

    def merged(w, items):
        out = []
        for x in items:
            if out and x[0] == '-' and x[-1] != '-' and out[-1][0] == '-' and out[-1][-1] != '-':
                a, b = out[-1][1:], x[1:]
                n = next((k for k in range(min(len(a), len(b)), 0, -1) if a.endswith(b[:k])), 0)
                if n and not (n == 1 and a[-1] == 'e') and '-' + a + b[n:] in affixes and a + b not in w.lower():
                    out[-1] = '-' + a + b[n:]
                    continue
            out.append(x)
        if len(out) > 1 and out[-2] in lex and out[-1][0] == '-' and out[-1][-1] != '-':
            a, b = out[-2].lower(), out[-1][1:]
            n = next((k for k in range(min(len(a), len(b)) - 1, 0, -1) if a.endswith(b[:k]) and w.lower().endswith(a + b[k:])), 0)
            if n > 1 and '-' + b[n:] in affixes:
                out[-1] = '-' + b[n:]
        return out

    def tidy(w, items, seen):
        items = reshaped(w, items, seen)
        if not items:
            return items
        items = [items[0]] + ['-' + x if x in PLAIN_ENDS and w.endswith(x) and not (x == 'ion' and w in FIXED) else x for x in items[1:]]
        items = [x for i, x in enumerate(items) if not (x == '-ic' and i and items[i - 1][0] == '^' and items[i - 1].endswith(('ic', 'ico')) and 'icic' not in w.lower())]
        items = [fitting(w, x, items[i - 1] if i else '', i == len(items) - 1) for i, x in enumerate(items)]
        items = ended(w, merged(w, rooted(w, items)), seen)
        return [items[0]] + ['^' + x if items[i] in LATIN.get(x, ()) else x for i, x in enumerate(items[1:])]

    def fitting(w, x, before, final_one):
        if x == '-sis' and before[:1] == '^' and before[-1] == 's':
            return '-is'
        if x == '-otic' and before.strip('^-').endswith('o') and before[0] != '-' and w.endswith(before.strip('^-') + 'tic'):
            return '-tic'
        if x == '-iac' and before in lex and before.endswith('ia'):
            return '-ac'
        if final_one and x == '-ward' and w.endswith('wards'):
            return '-wards'
        if final_one and x == '-y' and w.endswith('ie'):
            return '-ie'
        return x

    def ended(w, items, seen):
        last = items[-1]
        if len(items) < 2 or last not in lex or last in seen or w.endswith(last) or not w.endswith(('s', 'd', 'g', 'n', 't')):
            return items
        for key, c in (('pl', 'n'), ('ed', 'v'), ('ing', 'v')):
            if any(f != last and len(f) > 2 and w.endswith(f) for _, f in lex[last].forms.get(c, {}).get(key, [])):
                return items + ['+' + key]
        return items

    def reshaped(w, items, seen):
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
        if w in NOT_COMPOUND:
            return None, None
        for items in sorted((s for s in net.get(w, []) if similar(s, w) >= 0.8), key=lambda s: -similar(s, w)):
            base = [x for x in items if x in lex]
            if base and not set(base) & set(seen):
                return items, 'morphynet'
        for kind, x in [] if w[:1].isupper() else sorted(sorts.get(w, ()), key=lambda k: -len(k[1])):
            core = x.strip('-')
            if kind == 'prefixed' and w.startswith(core):
                rest = w[len(core):].lstrip('-')
                if len(rest) > 2 and rest in lex and rest not in seen:
                    return [core + '-', rest], 'category'
            if kind == 'suffixed' and w.endswith(core) and len(w) > len(core) + 2:
                stem = w[:-len(core)].rstrip('-')
                for base in [stem] if stem in lex or core[0] not in 'aeiouy' else (stem + 'e', stem[:-1] + 'y' if stem.endswith('i') else None, stem[:-1] if stem[-1:] == stem[-2:-1] else None, stem + 'y', stem + 'a'):
                    if base and len(base) > 3 and base != w and base in lex and base not in seen and freq.get(base.lower(), 0) >= (5 if base == stem else 300):
                        return grammatical([base, '-' + core]), 'category'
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
            end = s[-1][1:] if s[-1][0] == '-' else ''
            if not w.endswith(end) and end not in w[-len(end) - 1:]:
                swap = next((x for x in SUFFIX_FORMS.get(end, '').split() if w.endswith(x)), None)
                if not swap:
                    continue
                s = s[:-1] + ['-' + swap]
            if plausible(s, w) and similar(s, w) >= 0.8 and len(w) > 4 and sum(len(x.strip('-+^')) for x in s) <= len(w) + 2:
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

    def headed(w, items):
        if not items or items[0][0] != '-':
            return items
        core, low = items[0].strip('-'), w.lower()
        after = items[1].strip('^-')[:3].lower() if len(items) > 1 else ''
        at = next((n for n in range(3, len(low)) if low.startswith(core + after, n)), 0)
        return ['^' + low[:at], *items] if at and items[0] in ('-o-', '-i-') and after else []

    for w, (seg, alts) in list(final.items()):
        if any(x and x[0][0] == '-' for x in [seg, *alts]):
            final[w] = (headed(w, seg), [x for x in (headed(w, y) for y in alts) if x])

    def linked(w, items):
        low, out = re.sub(r"[-' ]", '', w.lower()), []
        free = lambda x: x[0] not in '-+' and not x.endswith('-')
        items = list(items)
        for i, x in enumerate(items):
            after = items[i + 1].strip('^-').lower() if i + 1 < len(items) else ''
            items[i] = one_prefix(w, x, after)
            if x == '^nym' and 'onym' in low:
                items[i] = '^onym'
        for i, x in enumerate(items):
            if x == '^olog' and out and free(out[-1]):
                out.append('-o-')
                x = '^log'
            nxt = items[i + 1] if i + 1 < len(items) else '+'
            a, b, link = x.strip('^').lower(), nxt.strip('^-').lower(), None
            if free(x) and nxt[0] != '+' and not nxt.endswith('-') and len(a) > 1 and len(b) > 2 and a + b not in low:
                m = re.search(re.escape(a) + '([a-z]{1,3})' + re.escape(b), low)
                between = m and m[1]
                if between == 's' and a[-1] != 's' and x in lex:
                    link = '-s-'
                elif not free(nxt):
                    pass
                elif between in ('o', 'i') or between == a[-1] + 'o':
                    link = f'-{between[-1]}-'
                elif between == 'a' and x in lex and nxt in lex:
                    link = '-a-'
                elif between in STRETCH:
                    x = '^' + x.strip('^') + between
                elif not m and a[-1] not in 'aeiouy':
                    at, start = low.find(b), low.find(a[:3])
                    if 0 <= start < at - 3 and low[at - 1] in 'oi' and abs(at - 1 - start - len(a)) < 2:
                        link = f'-{low[at - 1]}-'
            out.append(x)
            if link:
                out.append(link)
        for i in range(1, len(out) - 1):
            if out[i] == '-s-' and out[i - 1] in lex and any(f == out[i - 1] + 's' for _, f in lex[out[i - 1]].forms.get('n', {}).get('pl', [])):
                out[i] = '+pl'
        return out

    old = {}
    for w, (seg, alts) in final.items():
        if not seg and alts and w not in MISLEADING and w not in NOT_COMPOUND and not any(x == '+pl' for x in alts[0]) and '-h' not in alts[0]:
            old[w] = alts[0]
    for w, items in ROOTED.items():
        if w not in lex:
            print('not a word', w)
        elif w in FIXED or items == final[w][0]:
            continue
        elif not final[w][0] and items[1] == '^clude':
            final[w] = (items, final[w][1])
        else:
            old[w] = items

    for w, items in read_etymology().items():
        unknown = [x for x in items if x[0] not in '-+^' and not x.endswith('-') and x not in lex]
        if w not in lex or unknown:
            print('etymology not usable', w, unknown)
        elif not final[w][0] or len(flat(w)) < len(items):
            old[w] = items
    count = 0
    for w, (seg, alts) in list(final.items()):
        fixed = [linked(w, x) if x else x for x in [seg, *alts]]
        count += fixed[0] != seg
        final[w] = (fixed[0], [x for i, x in enumerate(fixed[1:]) if x and x != fixed[0] and x not in fixed[1:i + 1]])
    print('linked', count)

    old = {w: linked(w, x) for w, x in old.items()}
    trims = trim_roots(final)
    old = {w: [trims.get(x, x) for x in items] for w, items in old.items()}
    def finished(w, items):
        if not items or len(items) < 2 or items[-1][0] != '-' or w in FIXED:
            return items
        low, end, base = w.lower(), items[-1][1:], items[0]
        if len(items) == 2 and base.endswith('ion') and base in lex and low.startswith(base[:-3].lower()) and not low.startswith(base[:-1].lower()) and end in ('ive', 'or', 'ory'):
            own = final[base][0]
            if own and len(own) > 1 and own[-1] == '-ion' and low.endswith('at' + end) and not own[-2].endswith(('ate', '-at-')) and '-at' + end in affixes:
                return own[:-1] + ['-at' + end]
            if own and own[-1] in ('-ion', '-tion', '-sion'):
                return own[:-1] + ['-' + end]
            if own and own[-1] == '-ation' and '-at' + end in affixes:
                return own[:-1] + ['-at' + end]
            return items
        if re.search("[^s']s$", low) and not end.endswith('s'):
            keys = ('pl', 's3')
        elif low.endswith('ed') and not end.endswith('d'):
            keys = ('ed', 'en')
        elif low.endswith('ing') and not end.endswith('g'):
            keys = ('ing',)
        else:
            return items
        told = [(b, k) for b, k, _ in forms_of.get(w, []) if b in lex and b != w and k in keys]
        if told:
            b, k = max(told, key=lambda t: (freq.get(t[0].lower(), 0), t[1] == 'pl'))
            return [b, '+' + k]
        if keys[0] == 'pl':
            stems = [low[:-3] + 'y' if low.endswith('ies') else '', w[:-1], low[:-1]]
            k = 's3' if end in ('ize', 'ise', 'ify', 'fy') else 'pl'
            b = next((x for x in stems if x in lex and (x == stems[0] or has(x, 'v' if k == 's3' else 'n'))), None)
        else:
            k, stem = keys[0], low[:-len(keys[0])]
            b = next((x for x in (stem, stem + 'e', stem[:-1] if stem[-1:] == stem[-2:-1] else '') if x in lex and has(x, 'v')), None)
        return [b, '+' + k] if b else items + ['+' + k]
    tidied = {w: (finished(w, seg), [finished(w, a) for a in alts]) for w, (seg, alts) in final.items()}
    print('finished', ' | '.join(f"{w}: {' '.join(final[w][0])} > {' '.join(t[0])}" for w, t in tidied.items() if t[0] != final[w][0]))
    final.update({w: (seg, [a for i, a in enumerate(alts) if a != seg and a not in alts[:i]]) for w, (seg, alts) in tidied.items()})
    final.update({w: (seg and unhidden(w, seg), [unhidden(w, a) for a in alts]) for w, (seg, alts) in final.items()})
    old = {w: unhidden(w, items) for w, items in old.items()}
    print('etymological', len(old))
    with open(OUT + '.alias', 'w', encoding='utf-8') as out:
        for x in sorted(finals):
            parts = tail('-' + x)
            parts = TAILED.get(parts[0], parts[:1]) + parts[1:]
            if parts != ['-' + x] and all(len(p.strip('^-')) > 0 for p in parts):
                out.write('-' + x + '\t' + ' '.join(trims.get(p, p) for p in parts) + '\n')

    phrases = {}
    for w, senses in pairs.items():
        a, b = w.split()
        if w in lex or min(freq.get(a, 0), freq.get(b, 0)) < TWO_WORDS or a not in lex or b not in lex or freq.get(a + b, 0) >= 50 and a + b in lex:
            continue
        live = [set(t) for t, _ in senses if not set(t) & STALE]
        if not live or SLUR.search(w):
            continue
        many = [f for _, f in sorted(lex[b].forms.get('n', {}).get('pl', []), key=lambda x: x[0])][:1]
        phrases[w] = [w, ['n'], {'n': {'pl': [f'{a} {f}' for f in many]} if many and not all('uncountable' in t for t in live) else {}}, [a, b], [], 12, False]
    with open(OUT, 'w', encoding='utf-8') as out:
        for w in sorted([*lex, *phrases]):
            if w in phrases:
                out.write(json.dumps(phrases[w], ensure_ascii=False) + '\n')
                continue
            e = lex[w]
            pos = order(w)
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
            told = usage.get(w, {})
            if not form_first and seg and w in forms_of and sum(told.values()) >= 4:
                c = max(told, key=told.get)
                form_first = c not in pos and any(k == c for _, _, k in forms_of[w])
            if m and not form_first:
                usual = [TAGS.get(t) for t in m[0]]
                pos.sort(key=lambda c: usual.index(c) if c in usual else len(usual))
            told = usage.get(w, {})
            if sum(told.values()) >= 6 and len(pos) > 1:
                ranks = sorted(pos, key=lambda c: -told.get(c, 0))
                if told.get(ranks[0], 0) >= 1.25 * told.get(pos[0], 0):
                    pos = ranks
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
            faint = {c for _, c in e.pos} - {c for weak, c in e.pos if not weak}
            if sum(told.values()) >= 8:
                faint |= {c for c in pos if c not in told and c != 'x'}
            if m:
                faint |= {c for c in pos if c != 'x' and not told.get(c) and c not in [TAGS.get(t) for t in m[0]]}
            faint = ''.join(c for c in pos[1:] if c in faint) if len(pos) > 1 and freq.get(w.lower(), 0) >= 30 else ''
            out.write(json.dumps([w, pos, forms, seg, alts, freq.get(w.lower(), 0), form_first, faint, old.get(w)], ensure_ascii=False) + '\n')
    print('phrases', len(phrases), 'words', len(lex), 'split', sum(1 for v in final.values() if v[0]), dict(source))


gc.disable()
main()
