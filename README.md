# Morpholizer

A board for building English words out of their parts: https://artoftheblue.github.io/morph/

Search for a word, a part or a meaning, or pick from the bookmarks, then click a chip or drag it onto the board and drop chips on each other. An empty board has a sun and moon switch for the theme and a button that scatters ten words split into parts. Explore lists every piece that joins the word you touched last, Random deals out words and can put a few on the board, whole or in parts, and Recent keeps the pieces you used. Colours show the parts of a word: prefix, root, suffix, ending. A darker patch marks letters that only appear when the parts join, doubled as in running or added as in panicking. The strip under a chip names its part of speech, and a small arrow there means the word has more than one: click the strip to change it. Double click a seam to split a word there, double click anywhere else to split it fully, and right click a chip to see what it means. Words in its word family can be dragged from the card onto the board. The card lists the two most common lines of the family. The violet button at the top of the card draws the whole family as a tree: what each word is built from, and which roots share an origin. Scroll, pinch or use the slider to zoom the tree, drag it to move around, and open it full screen.

The pink chips add endings: -s, -ing, -ed, -en, -er and -est. The possessive 's still works when typed but is left out of the lists for now (`HIDDEN` in `suggest.js`). -s turns into -es beside a word that wants it, as in boxes, and either spelling can be picked by hand. When a word needs an ending before the next part, it is filled in: mean and -less make meaningless. Linking letters are filled in the same way: myth and -logy make mythology.

A prefix that changes its spelling is always the same chip: in- also covers im-, il- and ir-, co- covers con-, com-, col- and cor-, and ad-, sub-, ob-, ex-, dis-, syn- and others work the same way. Click the strip under such a chip, or right-click it, to switch between its spellings. Any spelling joins the same words, and the chosen one decides when several words are possible. Alternate spellings of a word, such as colour and color or doughnut and donut, are options of the same word in its card, and each one joins whatever the other does. The same goes for a piece that can be several things: -ly is a suffix, but also the word ly, and over is a word and a prefix.

Hold a chip still for a moment and its other forms appear above and below it. Drag up or down to pick one.

While you hold a chip, the ones it joins with light up and the rest fade. An empty dashed slot in the colour of the held chip marks the side it joins on. Close to one, sparks run between the two, both show what they will be in the new word, and letting go joins them. An ending the new word has no room for flies out as a chip of its own. Pointing at a chip in the panel lights up its matches on the board. Drop a chip on the panel to delete it.

Drag the empty board to move around, and scroll or pinch to zoom. The toolbar zooms, fits every chip in the frame, selects several chips to move, copy or delete together, merges the selected ones into one word, splits the selected ones into their parts, duplicates a chip, adds the last chip again, switches the hints and Join anything, and clears the board after asking. Dragging with the right mouse button over the empty board also selects, and a right click leaves the selection tool. Without the tool any click drops the selection; with it, left clicks and boxes only add. Merging puts the parts in the order that makes a word, whatever order they lie in, and if they make none it joins them from left to right, but only while Join anything is on. Ctrl+C, Ctrl+X and Ctrl+V copy, cut and paste the selected chips. Drag the toolbar to any side of the board and it stays there. Join anything lets chips stick together even when the result is not a word.

The arrow under the tabs minimises the menu, and the one on the toolbar minimises the toolbar.

The Menu tab lists all the controls. The version number below them opens the update history when `SHOW_HISTORY` in `versions.js` is `true`; it is switched off for now. The Settings tab holds the settings, which end with a danger zone for deleting the history and all saved boards:

- Look: a light and a dark theme, or the one the system uses, tabs with icons, words or both, the moving background and the picture help behind the chips, each on its own switch, and compact words, which leave no gaps between their parts
- Joining: switch Join anything and the hints, which are the lights and sparks, the same switches as in the toolbar, and set how strongly chips pull and how close they have to be to join
- Words: keep to a learner level from A1 to C1 or to common words, with an explanation of how words get their level, allow words with spaces such as tooth fairy, hide rude words with the child filter, and turn off etymological splits such as re- + com- + mend or for- + ward
- Sound: a Soft, an Electric and a Board game set, and the volume

The Boards tab saves the board under a name, opens saved ones, brings back the previous one and holds the example boards in groups, with the test boards last. It asks before replacing or deleting a saved board, and offers to save an unsaved one before opening another. Saved boards stay in the browser you saved them in.

## Files

- `index.html`, `style.css`, `sketch.js`: the page and the p5.js board
- `snap.js`: the glow, the pull and the sparks between chips that join
- `boards.js`: saved boards, example boards and random words
- `versions.js`: the version history and the line under the controls
- `guide.js`: the list of controls in the Menu tab and the pictures on an empty board
- `sounds/`: the Soft set, with the Electric set in `sounds/electric/` and the Board game set in `sounds/board/`
- `sky.js`: the shapes behind the board
- `engine.js`: looking words up, merging, splitting and endings
- `card.js`: the information card
- `graph.js`: the word family drawn as a graph
- `suggest.js`: search, suggestions and the word filters
- `words.txt`: the word list
- `index.gz`: which words each set of parts makes, worked out in advance so the page opens quickly, and `index-plain.gz`, the same without etymological splits
- `alike.txt`: groups of alternate spellings such as colour and color
- `common.txt`: common words, learner levels, rude words, meanings of parts and the lists behind the tabs
- `info/`: definitions, pronunciation and word families, loaded when a card opens
- `tools/`: scripts that build and check the data, with `etymology.txt` for words split by their history and `prefixed-roots.txt` for roots that contained a prefix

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
node tools/alike.js sources/wiktionary/info.jsonl sources/freq/en_full.txt
node tools/common.js sources/freq/en_full.txt sources/cefr
node tools/check.js
node tools/check.js 0 1 lost.txt plain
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

The Board game sounds are cut from these recordings, all CC0:

- [Chess Pieces Move (Close)](https://freesound.org/people/JJTaynos/sounds/733927/) by JJTaynos
- [Chess_foley](https://freesound.org/people/Amatsuuu/sounds/629181/) by Amatsuuu
- [Board game taps and clatter](https://freesound.org/people/taure/sounds/569788/) by taure
- [A series of "Plopp" sounds](https://freesound.org/people/dermotte/sounds/610756/) by dermotte
- [Little Wooden Box Opening And Closing](https://freesound.org/people/arduenn/sounds/676420/) by arduenn
- [boardgame piece wobble 5](https://freesound.org/people/Aidan_walker/sounds/732124/) by Aidan_walker
- [Cardboard_Slide_01](https://freesound.org/people/BenDrain/sounds/487850/) and [Cardboard_Slide_02](https://freesound.org/people/BenDrain/sounds/487853/) by BenDrain
- [Page Turn 01](https://freesound.org/people/LilMati/sounds/397548/) by LilMati

The pull in the Soft set is cut from [Soft Wind](https://freesound.org/people/florianreichelt/sounds/459977/) by florianreichelt, CC0.

[p5.js](https://p5js.org/) is used under the LGPL 2.1.
