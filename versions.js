{
  const SHOW_HISTORY = false;
  const VERSIONS = [
    { n: '2.9.0', date: '2 January 2027', title: 'Bird\'s-eye view', parts: {
      'Word family': [
        'The word family tree can be zoomed, dragged around and opened full screen',
        'No more limit on the words in the tree, so birdwatching shows up under bird',
        'Split, Duplicate and Delete are not on the page with the family tree',
        'The word family list stays at the two most common lines, the rest is behind the word family button',
        'Both word family buttons have the same symbol',
      ],
      'Words': [
        'Alternate spellings are one word now: pick colour or color in the options, and either one fits where the other does',
        'Cancelled and canceled, travelled and traveled, and about 250 more verbs got their missing forms',
      ],
      'Toolbar': ['Split selection'],
      'Settings': ['An explanation of how words are filtered by level and by how common they are'],
      'Menu': ['He/she form is he/she/it form everywhere'],
      'Fixed': ['Turning on Join anything after selecting words that do not merge now lets you merge them'],
    } },
    { n: '2.8.4', date: '2 January 2027', title: 'Out of stockings', parts: {
      'Fixed': [
        'Stocks with -er makes stocker, not stockinger',
        '-a and part make apart',
        '-ing is not a root in chuggingly',
        'Wi is not a pronoun, just a root in wi-fi',
        'Read with -er makes reader, not Reader',
      ],
    } },
    { n: '2.8.3', date: '2 January 2027', title: 'Back in the box', parts: {
      'Settings': ['The delete sound in the Board game profile is a bit more satisfying: a soft plop and a piece landing in a wooden box'],
    } },
    { n: '2.8.2', date: '2 January 2027', title: 'Back in the forties', parts: {
      'Settings': ['New sounds for pulling, splitting and opening a menu in the Board game profile: cardboard sliding, a clean wooden knock and a page turn'],
      'Fixed': [
        'Forties was for with -ity, now it is forty with -s, and about 130 more words got their last ending back',
        'Inject and -ive make injective',
        'Occlusal, concomitant, applicator and delectable lost their hidden prefixes too',
        'New roots have their meanings in the word card',
      ],
      'Menu': ['Version history is inaccessible for now'],
    } },
    { n: '2.8.1', date: '2 January 2027', title: 'Tab styles', parts: {
      'Settings': ['Tabs can show just icons, just words, or both. Words by default'],
    } },
    { n: '2.8.0', date: '2 January 2027', title: 'Board game night', parts: {
      'Settings': ['Added a Board game sound profile: soft recordings of chess pieces, dice on felt, cards and wooden bits'],
      'Menu': ['Every tab has an icon now'],
      'Words': [
        'Roots no longer hide prefixes: occlusion is oc|clus|ion, accomplish is ac|com|plish and insurrection is in|sur|rect|ion',
        'About 2,200 words split further because of that',
      ],
    } },
    { n: '2.7.5', date: '2 January 2027', title: 'Version History', parts: {
      'Menu': [
        'Version History Update hehe, you can read this now, written post-factum',
      ],
    } },
    { n: '2.7.4', date: '2 January 2027', title: 'A question mark (?)', parts: {
      'Joining': ['While you hold -s beside a word that takes no letters, such as sheep, it shows a ?'],
    } },
    { n: '2.7.3', date: '2 January 2027', title: 'Quick Start', parts: {
      'Graphics': ['Scatter 10 words is now called Quick Start, with a dark/light mode switch beside it'],
      'Fixed': ['The help pictures no longer flash when the theme changes'],
    } },
    { n: '2.7.2', date: '2 January 2027', title: 'HYPE TRAIN — O V E R!', parts: {
      'Words': [
        'Rare words decided that their root -ing-s are -ing -ing-s',
        'Empty endings allowed to endlessly chain new ones on top',
      ],
      'Fixed': ["The suffix -'s, a second copy of the ending 's, is no longer offered in Explore and Suffixes either"],
    } },
    { n: '2.7.0', date: '2 January 2027', title: 'Settings & Hints', parts: {
      'Menu': [
        'Settings have their own tab below Boards',
        'The gear beside the search bar is gone',
      ],
      'Toolbar': [
        'Enable hints has a button in the toolbar now',
        'Join anything got a duplicate in the settings too because, well, it is a setting',
      ],
      'Graphics': ['Dark/Light theme follows the system until you pick one'],
      'Fixed': [
        'Zooming while you hold a chip resizes the box with its other forms, and the option you are on stays under the pointer',
      ],
    } },
    { n: '2.6.7', date: '2 January 2027', title: 'New example boards', parts: {
      'Boards': ['All example boards are new: 22 in four groups, where the chips are chosen to join each other, and 6 test boards, all placeholders'],
    } },
    { n: '2.6.6', date: '2 January 2027', title: 'sssss', parts: {
      'Words': ["The ending 's is no longer offered in the lists because it fits literally everything"],
    } },
    { n: '2.6.5', date: '2 January 2027', title: 'Doubled letters', parts: {
      'Words': ['Letters that are doubled or added when parts join sit on a darker patch, as in running and panicking'],
      'Fixed': ['A stray blob beside same origin under the family graph somehow ended up there'],
    } },
    { n: '2.6.4', date: '2 January 2027', title: 'Background switches and small fixes', parts: {
      'Graphics': [
        'The help behind the chips has its own switch',
        'The help is brighter in the dark theme',
        'The background switch moved from the toolbar to the settings',
      ],
      'Word card': [
        'The word family button has the same colour as the other buttons',
        'The small word family button is back beside the list',
      ],
      'Menu': ['Parts is now called Split words in Random to represent what it actually spawns'],
      'Boards': ['Delete and Cancel sit more snug + some stylistic fixes'],
    } },
    { n: '2.6.3', date: '2 January 2027', title: 'QoL for tools and settings', parts: {
      'Joining': ['A dashed slot marks the side a chip joins on, instead of a yellow battery-like bar. This makes it much more obvious what fits where'],
      'Selecting': [
        'Merge selection only works when the chips make a word, unless Join anything is on',
        'Any click on the board drops the selection when the tool is off',
        'With the tool on, left clicks keep the selection and new boxes add to it',
      ],
      'Graphics': [
        'The theme follows the system by default',
        'Sliders have the same colours as the selected options, and their handle a thin border',
      ],
      'Fixed': [
        'White corners around a held chip in the dark theme',
        'Numbers sat off centre in the sliders',
      ],
    } },
    { n: '2.6.2', date: '2 January 2027', title: 'I am an otter, with a dark theme', parts: {
      'Joining': [
        '-s turns into -es beside words such as box and try, and either spelling can be picked',
        'Sheep, fish and other plurals that add no letters show their ending as a small pink edge',
      ],
      'Selecting': [
        'Merge selection toolbar addition, which merges the words left-to-right',
        'Drag with the right mouse button to select without any tool equipped',
        'A right click leaves the select tool',
      ],
      'Word card': [
        'The word family list is two lines at most, with the most common and simplest words first',
        'Names stay out of word families',
        'UK and US pronunciations each have their own sound button',
      ],
      'Graphics': [
        'Light and dark themes',
        'Compact words settings, without gaps between their parts, on by default',
      ],
    } },
    { n: '2.6.1', date: '2 January 2027', title: 'Varier sounds and tidier cards', parts: {
      'Sound': ['Every sound plays a little higher or lower each time'],
      'Word card': [
        'Once the graph is on, other cards remember to open the same page',
        'Parts of speech become a dropdown when they do not fit on one line',
        'Unidentified prepositions now say preposition instead of just word',
      ],
      'Menu': ['The danger zone hidden into the settings (as it is dangerous, after all)'],
      'Boards': ['The prompt to save the board now always appears in the box at the top, which lights up when the program realizes the user is going to overwrite their unsaved board'],
    } },
    { n: '2.6.0', date: '2 January 2027', title: 'More Graphs for the Graph Goddess', parts: {
      'Joining': [
        'While you hold a chip, it and its match show what they will be in the new word instead of just adjusting on merge',
        'A yellow bar marks the side a chip joins on',
        'An ending the new word has no room for flies out as its own chip',
        'Hold a chip still and its other forms appear above and below it, drag up or down to pick one',
        'The strip under a chip also switches between suffix, prefix, root and word',
        'Explore only offers the types of morphemes/PoS-es that join with the actual word',
      ],
      'Words': [
        'Added 2,100+ historical word splits that did not pick up automatically',
        'Etymological splits can be switched off',
      ],
      'Word card': [
        'Word family as a graph: what each word is built from, and which roots share an origin',
      ],
      'Menu': [
        'Settings moved behind the gear beside the search bar',
        'Danger zone in the menu: delete the history or all saved boards',
        'The menu and the toolbar can be minimised',
        'Random has all its choices on one line, snuggled up',
      ],
      'Graphics': [
        'A setting that closes the gaps between the parts of a word',
        'Sliders carry their number in the handle, and it can be typed, making everything even more compact',
      ],
      'Boards': ['Opening another board offers to save an unsaved one first'],
    } },
    { n: '2.5.1', date: '31 December 2026', title: 'Help behind the chips', parts: {
      'Board': [
        'The help lies behind the chips and turns faint grey instead of disappearing',
        'The help no longer flashes up while a saved board loads',
        'Sparks and glow are a lighter yellow',
      ],
    } },
    { n: '2.5.0', date: '31 December 2026', title: 'One chip — one prefix', parts: {
      'Prefixes': [
        'ad-, sub-, ob-, ex-, dis-, en-, syn-, a- and other changing prefixes are one chip each',
        'Click the strip under a morpheme, or open its card, to switch its spelling',
        'Any spelling joins the same words, and the chosen one decides when two are possible',
        'Splitting always gives the plain form of the morpheme/word',
      ],
      'Words': [
        'Added support for more Latin roots and added short descriptions to them',
        '-es always takes precendence over roots when the latter has an e',
      ],
    } },
    { n: '2.4.3', date: '31 December 2026', title: 'Speed when running is key', parts: {
      'Joining': [
        'Interfixes are filled in automatically',
        'in- covers im-, il- and ir-, and co- covers con-, com-, col- and cor-',
      ],
      'Board': [
        'Copy, cut and paste, with Ctrl+C/V support',
        'The background pauses when the window is not in use to not make processor go brr',
        'Complexity meter was removed to not clutter everything',
      ],
      'Speed': [
        'Optimizations to load the database way faster',
        'The word list is no longer redrawn in every frame',
      ],
      'Fixed': [
        'Many roots kept their letters when an extra one was added in a different word with the same root',
        '-ed take precendence over root e-s',
        'Doubled letters take precedence to belong to the prefix: af|fright',
        'A family word dropped where its card had been was lost',
      ],
    } },
    { n: '2.4.2', date: '31 December 2026', title: 'Explore with me', parts: {
      'Panel': [
        'Fits -> Explore because this name fits better',
        'Removed the Ideas tab due to a lack of ideas',
      ],
      'Board': [
        'An empty board has a button that scatters 10 split words',
        'The toolbar starts centred',
        'The help pictures are softer on the eyes',
      ],
      'Settings': [
        'The settings sit together in the Menu tab, above the controls',
        'Added sliders for pull, join distance and volume to have more control over the UX',
      ],
      'Fixes': [
        "Bookmarks no longer jump around when the user changes from one to another"
      ],
    } },
    { n: '2.4.1', date: '31 December 2026', title: 'Filters and fillings', parts: {
      'Joining': [
        'Pointing at a chip in the panel lights up its matches on the board',
        'Missing endings are filled in automatically',
      ],
      'Board': [
        'Duplicate and add the last chip again, with keys for both',
        'Deleted chips burst into particles',
        'The background is denser towards the sides and livelier, inspired by neal.fun',
      ],
      'Panel': [
        'The search bar has an icon instead of text',
        'Words can be dragged out of a word family instead of just clicking on them',
        'Parts of speech are selectable in a way more compact way',
      ],
      'Settings': [
        'Switches for many of animations/sounds/new features',
        'Learner levels from A1 to C1, and common words only to limit the word suggestions to a certain subset of words',
        'Added an ability to treat compound words with spaces as findable words',
        'Added a child filter that is off by default, bringing the tool closer to a family-friendly educational one',
        'When two words really want to merge, a new sound is played',
      ],
      'Boards': [
        'Replacing or deleting a saved board asks first',
      ],
      'Fixed': [
        'Interfixes behaved very naughtily',
        'Text looked distorted on a chip picked up while zoomed out',
        'Moving the toolbar made the board jump all over the place',
        'The loading message was off centre',
      ],
    } },
    { n: '2.4.0', date: '31 December 2026', title: 'Electrifying inspiration', parts: {
      'Joining': [
        'Chips that fit the one you hold light up, the rest fade',
        'Sparks of electricity run between each two chips that fit, and letting go close by joins them in a snapping magnetic motion',
      ],
      'Board': [
        'New tool: Multiselect for several chips to move or delete them together',
        'Drop a chip on the panel to delete it',
        'Chips can lie beside the bookmarks wherever no label covers the spot',
        'An empty board shows four pictures instead of a text, similar to starting a run in TBoI',
        'Introduction of a Complexity meter, inspired by Spore',
      ],
      'Panel': [
        'Random can put a chosen number of words on the board in different arrangements, whole or in parts, scattered or in rows',
        'Shuffle button got a fancy new icon',
      ],
      'Settings': ['Added an electric sound profile'],
    } },
    { n: '2.3.3', date: '31 December 2026', title: 'Movable toolbar', parts: {
      'Board': ['The toolbar can be dragged to any side'],
    } },
    { n: '2.3.2', date: '30 December 2026', title: 'Morpholizer.NET', parts: {
      'Toolbar': [
        'Zoom, Fit in frame, Join anything, Background Toggle, Clear board',
      ],
      'Menu': ['The controls now have fancy icons representing them'],
      'Chips': ['Morphemes and Parts of Speech can now switch between each other'],
    } },
    { n: '2.3.1', date: '30 December 2026', title: 'Tabulation continues', parts: {
      'Menu': [
        'A Menu tab with all the controls, and a Boards tab',
        'Reformatted presets list',
        'The help text now fades after enough chips are added',
      ],
      'Chips': ['Hyphens and spaces function as a separator, sit on the seam and belong to neither part'],
      'Fixed': ['Double taps were missed due to latency on phones'],
    } },
    { n: '2.3.0', date: '30 December 2026', title: 'Save me, please', parts: {
      'Boards': [
        'Saving feature at last',
        'Added a board of edge cases and some other presents for testing',
        'Random parts takes a few words apart and scatters the pieces',
        'First iteration of a graph-like background'
      ],
      'Chips': [
        'Click the strip under a chip to change its part of speech',
        'Splitting picks the most likely part of speech',
      ],
      'Words': [
        'Added 45,000+ more words, mostly compounds, once again, from Wikitionary',
        'Every word is now forced to have a part identify as a root',
      ],
      'Fixed': ['Splitting words sometimes kept the same letter in both morphemes, leading to duplication'],
    } },
    { n: '2.2.1', date: '30 December 2026', title: 'I am cringe but I am free: I do not think and can escape', parts: {
      'Panel': [
        'A panel with bookmarks has made its way here, replacing the single menu in which the user had to manually type',
        'Current Tabs: Ideas, Fits, Random, Recent, Words, Prefixes, Roots, Suffixes, Endings',
        'Fits shows everything that can be merged with the last word, in morphological groups',
        'Random shows a random assortment of words to the user',
        'Recent saves the history of the the pieces that were used',
      ],
      'Board': [
        'Drag to move around, scroll or pinch to zoom',
        'Fit to view feature in case  the user loses a word or two',
        'Join anything mode lets chips stick even when the result is not a word — otherwise some words are impossible to create',
        'Parts that look the same can stand in for each other — it is unnecessary to select the exact parts of speech for the merge function to work',
      ],
      'Fixed': ['More wrongful splits'],
    } },
    { n: '2.2.0', date: '29 December 2026', title: 'The s-word meets the f-word, QoL', parts: {
      'Panel': [
        'A lenient search function (Levenstein distance ftw)',
        'Sh#tf#cks of different kinds have made it in',
      ],
      'Board': ['Words that can be merged with the word that is currently held are now highlighted'],
      'Chips': [
        'A snuggier fit around the words',
        'A strip under each chip now names its part of speech because color coding is overrated',
        'Joining pieces now slide together smoothly, and split pieces spawn from where their letters were',
      ],
      'Sound': ['Normalized the sound volume of SFX'],
      'Fixed': [
        'Chips on a full board could create an avalanche of terror and cacophony',
        'There was too little friction so that words constantly joined by accident (that was fun originally, bu then I got tired of it)',
        'Many words were miscategorized',
      ],
    } },
    { n: '2.1.0', date: '29 December 2026', title: 'The Grand Wikitionary Theft', parts: {
      'Chips': [
        'Each part of a word has its own colour, and the rim below shows the part of speech',
        'Pointing at a morpheme boundary allows to double click to split the word',
        'This allows the user to break words apart not entirely if they accidentally merged the wrong parts',
      ],
      'Word card': [
        'Replaces the crude menu',
        'Shows definitions & examples for 310,000+ words, from Wikitionary',
        'Supports pronunciation transcriptions',
        'Allows the user to listen to said transcriptions',
        'View similar words and word forms',
        '~700 morphemes (mostly) show their roles and meanings',
        'Word family suggestions allow to click on the words to add them to the board instantly',
      ],
      'Fixed': [
        'A dropped connection while loading left the page stuck in limbo forever',
        'Added many missing British spellings',
      ],
    } },
    { n: '2.0.0', date: '28 December 2026', title: 'The Binding of Morpholizer: Rebirth into Processing 5', parts: {
      'New': [
        'Finally. The return. Rewritten in p5.js, the tool shamelessly inspired by carykh videos',
        'The site no longer takes forever to load because of Unity shenanigans as everything is in native JS and is much faster',
        '300,000+ words are supported, and 180,000+ of them functional, seems like a much better start',
        "Added endings as separate chips: -s, -ing, -ed, -en, -er, -est, 's",
        'Endings are functional even for irregular forms of plurals/verbs',
        'User data is stored in cookies now. Chomp',
        'Alternative spellings/versions of the same word are not accessible in the menu',
        'Holding down a word simulates right click, so the menu is openable there as well',

      ],
      'Fixed': [
        'Absolute chaos with the database. Nothing used to be consistent and words returned completely random forms',
        'Morphemes that can be both suffixes or prefixes are now properly supported and are separated into different entities',
        'Words are no longer case-sensitive when trying to merge together',
        'If a pair of words was a recipe for multiple words, that caused an explosion',
      ],
    } },
    { n: '1.1.0', date: '29 September 2025', title: 'Attempts to return to the project', parts: {
      'Graphics': ['Made a new design for words and messed around with the particles system. Failed', 'Restyled the menu and the board'],
    } },
    { n: '1.0.1', date: '27 August 2025', title: 'Phone support', parts: {
      'Fixed': ['Add an on-screen keyboard for phones to actually cater to the largest audience'],
    } },
    { n: '1.0.0', date: '27 August 2025', title: 'New build', parts: {
      'Changed': ['Changes to dragging, adding and deleting chips'],
    } },
    { n: '0.1.2', date: '26 August 2025', title: 'Morpholizer is Morpholizer now', parts: {
      'Changed': ['Morpholizer is Morpholizer now'],
    } },
    { n: '0.1.1', date: '26 August 2025', title: 'Babysteps-2', parts: {
      'Fixed': ['Figured out how to actually make the Unity build get published through gh-pages'],
    } },
    { n: '0.1.0', date: '26 August 2025', title: 'Babysteps', parts: {
      'New': [
        'Type a word or a part of one and drag the chip onto the board',
        'Two chips that make a real word join when they touch',
        'A double click breaks a word into all its parts',
        'A right click opens a menu with Delete',
        'Colours for parts of speech, prefixes, roots and suffixes',
        'Sounds for picking up, putting down, bumping, joining, splitting and deleting words',
        '~70,000 words from MorphoLEX database',
      ],
    } },
  ];

  const node = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
  const back = node('button');
  back.type = 'button';
  back.id = 'back';
  back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6"/></svg>Back';
  back.addEventListener('click', () => openLog(false));
  el('log').append(back);
  VERSIONS.forEach(({ n, date, title, parts }, i) => {
    const box = node('details', '', n.endsWith('.0') ? '' : 'little'), head = node('summary');
    head.append(node('b', n), node('span', title), node('time', date));
    box.append(head);
    for (const name in parts) {
      const list = node('ul');
      for (const line of parts[name]) list.append(node('li', line));
      box.append(node('h4', name), list);
    }
    box.open = !i;
    el('log').append(box);
  });
  const year = new Date().getFullYear();
  el('version').textContent = `v${VERSIONS[0].n}` + (SHOW_HISTORY ? ', click here for the update history' : '');
  el('version').disabled = !SHOW_HISTORY;
  el('owner').textContent = `Artemis Feidenheimer © 2026${year > 2026 ? '–' + year : ''}`;
}
