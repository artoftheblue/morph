# Morpholizer

A board for building English words out of their parts: https://artoftheblue.github.io/morph/

Search for a word, a part or a meaning, or pick from the bookmarks, then click a chip or drag it onto the board and drop chips on each other. Fits lists every piece that joins the word you touched last, Random deals out words, and Recent keeps the pieces you used. Colours show the parts of a word: prefix, root, suffix, ending. The strip under a chip names its part of speech, and a small arrow there means the word has more than one: click the strip to change it. Double click a seam to split a word there, double click anywhere else to split it fully, and right click a chip to see what it means. The pink chips add endings: -s, -ing, -ed, -en, -er, -est and 's.

Drag the empty board to move around, and scroll or pinch to zoom. The toolbar zooms, fits every chip in the frame, switches Join anything and Background, and clears the board after asking. Drag it to any side of the board and it stays there. The Menu tab lists all the controls. Join anything lets chips stick together even when the result is not a word. Background turns the faint shapes behind the board on and off. They grow and shift as you zoom.

The Boards tab saves the board under a name, opens saved ones, brings back the previous one and holds the presets. Saved boards stay in the browser you saved them in. Random parts, in the Menu tab, takes a few words apart and scatters the pieces on the board.

## Files

- `index.html`, `style.css`, `sketch.js`: the page and the p5.js board
- `boards.js`: saved boards, presets and random parts
- `guide.js`: the list of controls in the Menu tab
- `sky.js`: the shapes behind the board
- `engine.js`: looking words up, merging, splitting and endings
- `card.js`: the information card
- `suggest.js`: search and suggestions
- `words.txt`: the word list
- `common.txt`: common words, meanings of parts and the lists behind the tabs
- `info/`: definitions, pronunciation and word families, loaded when a card opens
- `tools/`: scripts that build and check the data

## Rebuilding the word list

Put the sources in one folder, `sources/`:

- `wiktionary/english.jsonl.gz` from https://kaikki.org/dictionary/English/
- `simple/simple.jsonl.gz` from https://kaikki.org/simplewiktionary/English/
- `morpholex/MorphoLEX_en.xlsx` from https://github.com/hugomailhot/MorphoLex-en
- `morphynet/derivational.tsv` (`eng.derivational.v1.tsv`) from https://github.com/kbatsuren/MorphyNet
- `freq/en_full.txt` from https://github.com/hermitdave/FrequencyWords
- `brown/brown/` from https://github.com/nltk/nltk_data (`packages/corpora/brown.zip`)

```
pip install --target sources/pylib openpyxl orjson rapidfuzz
python3 tools/wikt_filter.py sources 6
python3 tools/wikt_compounds.py sources 6
python3 tools/pos_counts.py sources
python3 tools/morpholex_tsv.py sources
python3 tools/build.py sources tools/irregular-verbs.txt lexemes.jsonl
node tools/pack.js lexemes.jsonl words.txt
python3 tools/wikt_info.py sources sources/wiktionary/english.jsonl.gz sources/wiktionary/info.jsonl lexemes.jsonl
node tools/info.js sources lexemes.jsonl info
node tools/common.js sources/freq/en_full.txt
node tools/check.js
```

## Credits

The word list and definitions are adapted from these sources and are for non-commercial use:

- [Wiktionary](https://en.wiktionary.org/), CC BY-SA 4.0, extracted by [kaikki.org](https://kaikki.org/)
- [Simple English Wiktionary](https://simple.wiktionary.org/), CC BY-SA 4.0, extracted by [kaikki.org](https://kaikki.org/)
- [MorphoLEX-en](https://github.com/hugomailhot/MorphoLex-en), Sánchez-Gutiérrez, Mailhot, Deacon and Wilson (2018), CC BY-NC-SA 4.0
- [MorphyNet](https://github.com/kbatsuren/MorphyNet), Batsuren, Bella and Giunchiglia (2021), CC BY-SA 3.0
- [FrequencyWords](https://github.com/hermitdave/FrequencyWords), CC BY-SA 4.0
- Brown Corpus, Francis and Kučera (1964, 1979), from [NLTK](https://www.nltk.org/nltk_data/), for non-commercial use

[p5.js](https://p5js.org/) is used under the LGPL 2.1.
