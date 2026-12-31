# Morpholizer

A board for building English words out of their parts: https://artoftheblue.github.io/morph/

Search for a word, a part or a meaning, or pick from the bookmarks, then click a chip or drag it onto the board and drop chips on each other. An empty board has a button that scatters ten words split into parts. Explore lists every piece that joins the word you touched last, Random deals out words and can put a few on the board, whole or in parts, and Recent keeps the pieces you used. Colours show the parts of a word: prefix, root, suffix, ending. The strip under a chip names its part of speech, and a small arrow there means the word has more than one: click the strip to change it. Double click a seam to split a word there, double click anywhere else to split it fully, and right click a chip to see what it means. Words in its word family can be dragged from the card onto the board.

The pink chips add endings: -s, -ing, -ed, -en, -er, -est and 's. When a word needs an ending before the next part, it is filled in: mean and -less make meaningless. Linking letters are filled in the same way: myth and -logy make mythology.

A prefix that changes its spelling is always the same chip: in- also covers im-, il- and ir-, co- covers con-, com-, col- and cor-, and ad-, sub-, ob-, ex-, dis-, syn- and others work the same way. Click the strip under such a chip, or right-click it, to switch between its spellings. Any spelling joins the same words, and the chosen one decides when several words are possible.

While you hold a chip, the ones it joins with light up and the rest fade. Close to one, sparks run between the two and letting go joins them. Pointing at a chip in the panel lights up its matches on the board. Drop a chip on the panel to delete it.

Drag the empty board to move around, and scroll or pinch to zoom. The toolbar zooms, fits every chip in the frame, selects several chips to move, copy or delete together, duplicates a chip, adds the last chip again, switches Join anything and Background, and clears the board after asking. Ctrl+C, Ctrl+X and Ctrl+V copy, cut and paste the selected chips. Drag it to any side of the board and it stays there. Join anything lets chips stick together even when the result is not a word.

The Menu tab lists all the controls. Its settings are:

- Joining: turn the lights and sparks off, and set how strongly chips pull and how close they have to be to join
- Words: keep to a learner level from A1 to C1 or to common words, allow words with spaces such as tooth fairy, and hide rude words with the child filter
- Sound: a Soft and an Electric set, and the volume

The Boards tab saves the board under a name, opens saved ones, brings back the previous one and holds the presets. It asks before replacing or deleting a saved board. Saved boards stay in the browser you saved them in.

## Files

- `index.html`, `style.css`, `sketch.js`: the page and the p5.js board
- `snap.js`: the glow, the pull and the sparks between chips that join
- `boards.js`: saved boards, presets and random words
- `guide.js`: the list of controls in the Menu tab and the pictures on an empty board
- `sounds/`: the Soft set, with the Electric set in `sounds/electric/`
- `sky.js`: the shapes behind the board
- `engine.js`: looking words up, merging, splitting and endings
- `card.js`: the information card
- `suggest.js`: search, suggestions and the word filters
- `words.txt`: the word list
- `index.gz`: which words each set of parts makes, worked out in advance so the page opens quickly
- `common.txt`: common words, learner levels, rude words, meanings of parts and the lists behind the tabs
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
- `cefr/`: the two CSV files from https://github.com/openlanguageprofiles/olp-en-cefrj

```
pip install --target sources/pylib openpyxl orjson rapidfuzz
python3 tools/wikt_filter.py sources 6
python3 tools/wikt_compounds.py sources 6
python3 tools/pos_counts.py sources
python3 tools/morpholex_tsv.py sources
python3 tools/build.py sources tools/irregular-verbs.txt lexemes.jsonl
node tools/pack.js lexemes.jsonl words.txt
node tools/index.js
python3 tools/wikt_info.py sources sources/wiktionary/english.jsonl.gz sources/wiktionary/info.jsonl lexemes.jsonl
node tools/info.js sources lexemes.jsonl info
node tools/common.js sources/freq/en_full.txt sources/cefr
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
- CEFR-J Wordlist 1.5 by Yukio Tono, Tokyo University of Foreign Studies, and Octanove Vocabulary Profile C1/C2 1.0 (CC BY-SA 4.0), both from [Open Language Profiles](https://github.com/openlanguageprofiles/olp-en-cefrj)

The Electric sounds are cut from these recordings, all CC0:

- [Electricity Sound Effects](https://opengameart.org/content/electricity-sound-effects-0) by BMacZero
- [Electricity Game Sound Pack](https://opengameart.org/content/electricity-game-sound-pack) by faxcorp
- [ELECTRIC_ZAP_001](https://freesound.org/people/JoelAudio/sounds/136542/) by JoelAudio
- [Electricity](https://freesound.org/people/FlashTrauma/sounds/398274/) by FlashTrauma

The pull in the Soft set is cut from [Soft Wind](https://freesound.org/people/florianreichelt/sounds/459977/) by florianreichelt, CC0.

[p5.js](https://p5js.org/) is used under the LGPL 2.1.
