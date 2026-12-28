# Morpholizer

A board for building English words out of their parts: https://artoftheblue.github.io/morph/

Type a word, a prefix or a suffix, drag it onto the board and drop chips on each other. Colours show the parts of a word: prefix, root, suffix, ending. Double click a seam to split a word there, double click anywhere else to split it fully, and right click a chip to see what it means. The pink chips add endings: plural, -s, -ing, -ed, -en, -er, -est and 's.

## Files

- `index.html`, `style.css`, `sketch.js`: the page and the p5.js board
- `engine.js`: looking words up, merging, splitting and endings
- `card.js`: the information card
- `words.txt`: the word list
- `info/`: definitions, pronunciation and word families, loaded when a card opens
- `tools/`: scripts that build and check the data

## Rebuilding the word list

Put the sources in one folder, `sources/`:

- `wiktionary/english.jsonl.gz` from https://kaikki.org/dictionary/English/
- `simple/simple.jsonl.gz` from https://kaikki.org/simplewiktionary/English/
- `morpholex/MorphoLEX_en.xlsx` from https://github.com/hugomailhot/MorphoLex-en
- `morphynet/derivational.tsv` (`eng.derivational.v1.tsv`) from https://github.com/kbatsuren/MorphyNet
- `freq/en_full.txt` from https://github.com/hermitdave/FrequencyWords

```
pip install --target sources/pylib openpyxl orjson rapidfuzz
python3 tools/wikt_filter.py sources 6
python3 tools/morpholex_tsv.py sources
python3 tools/build.py sources tools/irregular-verbs.txt lexemes.jsonl
node tools/pack.js lexemes.jsonl words.txt
python3 tools/wikt_info.py sources sources/wiktionary/english.jsonl.gz sources/wiktionary/info.jsonl
node tools/info.js sources lexemes.jsonl info
node tools/check.js
```

## Credits

The word list and definitions are adapted from these sources and are for non-commercial use:

- [Wiktionary](https://en.wiktionary.org/), CC BY-SA 4.0, extracted by [kaikki.org](https://kaikki.org/)
- [Simple English Wiktionary](https://simple.wiktionary.org/), CC BY-SA 4.0, extracted by [kaikki.org](https://kaikki.org/)
- [MorphoLEX-en](https://github.com/hugomailhot/MorphoLex-en), Sánchez-Gutiérrez, Mailhot, Deacon and Wilson (2018), CC BY-NC-SA 4.0
- [MorphyNet](https://github.com/kbatsuren/MorphyNet), Batsuren, Bella and Giunchiglia (2021), CC BY-SA 3.0
- [FrequencyWords](https://github.com/hermitdave/FrequencyWords), CC BY-SA 4.0

[p5.js](https://p5js.org/) is used under the LGPL 2.1.
