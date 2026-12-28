import sys
sys.path.insert(0, sys.argv[1] + '/pylib')
import openpyxl
src = sys.argv[1] + '/morpholex/MorphoLEX_en.xlsx'
wb = openpyxl.load_workbook(src, read_only=True)
out = open(sys.argv[1] + '/morpholex/words.tsv', 'w', encoding='utf-8')
aff = open(sys.argv[1] + '/morpholex/morphemes.tsv', 'w', encoding='utf-8')
heads = {}
for ws in wb.worksheets:
    rows = ws.iter_rows(values_only=True)
    head = next(rows, None)
    heads[ws.title] = head
    if ws.title[0].isdigit():
        ix = [head.index(k) for k in ('Word', 'POS', 'MorphoLexSegm')]
        hf = next((i for i, h in enumerate(head) if h and 'HAL' in str(h)), None)
        for r in rows:
            if r[ix[0]] is None and r[ix[2]] is None: continue
            v = [str(r[i]) for i in ix] + [str(r[hf]) if hf is not None else '']
            if isinstance(r[ix[0]], bool): v[0] = v[0].lower()
            out.write('\t'.join(v) + '\n')
    elif ws.title.startswith('All'):
        i = head.index('morpheme')
        for r in rows:
            if r[i] is not None: aff.write(f"{ws.title[4:]}\t{r[i]}\n")
print(heads['0-1-1'])
