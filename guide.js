{
  const draw = (w, body) => `<svg viewBox="0 0 ${w} 28" width="${Math.round(w * 0.93)}" height="26">${body}</svg>`;
  const LEFT = '<path class="hot" d="M11 2.5H10a7 7 0 0 0-7 7V12h8z"/>', RIGHT = '<path class="hot" d="M11 2.5h1a7 7 0 0 1 7 7V12h-8z"/>', WHEEL = '<rect class="hot" x="9" y="5" width="4" height="7.5" rx="2"/>';
  const mouse = (part) => draw(22, `<rect class="shell" x="3" y="2.5" width="16" height="23" rx="7"/>${part}${part === WHEEL ? '' : '<path d="M3 12h16M11 2.5V12"/>'}<rect x="3" y="2.5" width="16" height="23" rx="7"/>`);
  const finger = (rings, dash) => draw(28, `<circle class="hot" cx="14" cy="14" r="4.5"/>${rings.map((r) => `<circle cx="14" cy="14" r="${r}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`).join('')}`);
  const ways = draw(24, '<path d="M12 5v18M3 14h18M9.5 7.5 12 5l2.5 2.5M9.5 20.5 12 23l2.5-2.5M5.5 11.5 3 14l2.5 2.5M18.5 11.5 21 14l-2.5 2.5"/>');
  const updown = draw(12, '<path d="M6 4v20M3 7l3-3 3 3M3 21l3 3 3-3"/>');
  const slide = draw(34, '<circle class="hot" cx="17" cy="14" r="4.5"/><path d="M17 6V1.5M17 22v4.5M9 14H3.5M25 14h5.5M14.5 4 17 1.5 19.5 4M14.5 24l2.5 2.5 2.5-2.5M6 11.5 3.5 14 6 16.5M28 11.5l2.5 2.5-2.5 2.5"/>');
  const pinch = draw(34, '<circle class="hot" cx="12" cy="19" r="3.6"/><circle class="hot" cx="22" cy="9" r="3.6"/><path d="M7.5 23.5 4 27M4 22.5V27h4.5M26.5 4.5 30 1M25.5 1H30v4.5"/>');
  const seam = draw(38, '<path d="M17 6H7a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h10zM21 6h10a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H21z" class="shell"/><path d="M19 2v24" stroke-dasharray="2.5 3.5"/>');
  const key = (t) => `<kbd>${t}</kbd>`, twice = '<b>×2</b>', strip = '<em>noun ▾</em>';
  const press = TOUCH ? finger([9.5]) : mouse(LEFT), pull = TOUCH ? slide : mouse(LEFT) + ways;
  const tool = (...ids) => ids.map((id) => el(id).querySelector('svg').outerHTML).join('');
  const groups = {
    Chips: [
      [press, 'Add a chip from the panel'],
      [key('A–Z') + key('Enter'), 'Add the word you typed'],
      [tool('repeat') + (TOUCH ? '' : key('Enter')), 'Add the last chip again'],
      [tool('double') + (TOUCH ? '' : key('Ctrl') + key('D')), 'Duplicate'],
      ...(TOUCH ? [] : [[key('Ctrl') + key('C') + key('Ctrl') + key('V'), 'Copy and paste']]),
      ...(TOUCH ? [] : [[key('Alt') + ways, 'Drag out a copy']]),
      [pull, 'Combine chips'],
      [press + twice + seam, 'Split at a seam'],
      [press + twice, 'Split into all parts'],
      [TOUCH ? finger([9.5, 12.5], '3 3') : mouse(RIGHT), TOUCH ? 'Hold to see what it means or delete it' : 'See what it means'],
      [press + strip, 'Change part of speech or spelling'],
      [(TOUCH ? finger([9.5, 12.5], '3 3') : mouse(LEFT)) + updown, 'Hold, then drag up or down to pick another form'],
      [pull + tool('clear'), 'Drop on the panel to delete'],
      ...(TOUCH ? [] : [[key('Delete'), 'Delete the chip under the pointer']]),
      [tool('select') + (TOUCH ? slide : mouse(RIGHT) + ways), 'Select several'],
      [tool('merge') + (TOUCH ? '' : key('Enter')), 'Merge the selection'],
      [tool('part'), 'Split the selection'],
      ...(TOUCH ? [] : [[key('Esc'), 'Close a card or drop the selection']]),
    ],
    Board: [
      [pull, 'Move around'],
      [(TOUCH ? pinch : mouse(WHEEL) + updown) + tool('nearer', 'farther'), 'Zoom'],
      [tool('all'), 'Fit in frame'],
      [tool('hint'), 'Enable hints'],
      [tool('join'), 'Join anything'],
      [tool('clear'), 'Clear board'],
      [tool('grip'), 'Drag to move the toolbar'],
      [tool('tuck'), 'Minimise the toolbar'],
      [tool('fold'), 'Minimise the menu'],
    ],
  };
  for (const title in groups) {
    const head = document.createElement('th');
    head.colSpan = 2;
    head.textContent = title;
    el('guide').insertRow().append(head);
    for (const [glyph, does] of groups[title]) {
      const row = el('guide').insertRow();
      row.insertCell().innerHTML = `<span class="glyph">${glyph}</span>`;
      row.insertCell().textContent = does;
    }
  }
  const pic = (w, body) => `<svg viewBox="0 0 ${w} 40">${body}</svg>`, chip = (x, w, y = 11) => `<rect class="shell" x="${x}" y="${y}" width="${w}" height="18" rx="4"/>`;
  const floor = [
    ['Join', pull, pic(66, chip(2, 18) + chip(46, 18) + '<path d="M25 20h6M28.500 17l3 3-3 3M41 20h-6M37.500 17l-3 3 3 3"/>'.replace(/500/g, '5'))],
    ['Split', press + twice, pic(66, chip(6, 20) + chip(40, 20) + '<path d="M33 6v28" stroke-dasharray="3 4"/>')],
    ['Meaning', TOUCH ? finger([9.5, 12.5], '3 3') : mouse(RIGHT), pic(48, '<path class="shell" d="M8 4h32a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H22l-7 6v-6H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z"/><path d="M12 12h24M12 17.500h24M12 23h14"/>'.replace(/500/g, '5'))],
    ['Zoom', TOUCH ? pinch : mouse(WHEEL), pic(44, '<circle class="shell" cx="19" cy="17" r="12"/><path d="M28 26l10 10M19 12v10M14 17h10"/>')],
  ];
  el('floor').innerHTML = floor.map(([name, how, what]) => `<div><span class="how">${how}${what}</span>${name}</div>`).join('');
}
